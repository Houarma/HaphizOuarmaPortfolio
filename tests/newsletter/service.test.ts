import assert from "node:assert/strict";
import { test } from "node:test";
import type { NewsletterProvider, OutgoingEmail } from "../../lib/newsletter/brevo.ts";
import { MemoryRateLimiter } from "../../lib/newsletter/rate-limit.ts";
import { CONFIRM_TTL_SECONDS, NewsletterService } from "../../lib/newsletter/service.ts";
import { createToken } from "../../lib/newsletter/token.ts";

const SECRET = "s".repeat(40);
const BASE = "https://haphizouarma.com";

class FakeProvider implements NewsletterProvider {
  list = new Set<string>();
  sent: OutgoingEmail[] = [];
  failSend = false;
  failList = false;

  async isSubscribed(email: string) {
    if (this.failList) throw new Error("down");
    return this.list.has(email);
  }
  async subscribe(email: string) {
    if (this.failList) throw new Error("down");
    this.list.add(email);
  }
  async unsubscribe(email: string) {
    if (this.failList) throw new Error("down");
    this.list.delete(email);
  }
  async send(mail: OutgoingEmail) {
    if (this.failSend) throw new Error("down");
    this.sent.push(mail);
  }
}

function setup() {
  let now = Date.UTC(2026, 11, 26, 12);
  const provider = new FakeProvider();
  const logs: string[] = [];
  const service = new NewsletterService({
    provider,
    limiter: new MemoryRateLimiter(() => now),
    secret: SECRET,
    baseUrl: BASE,
    assetsUrl: `${BASE}/email`,
    replyTo: "reply@example.com",
    pieces: async () => [],
    now: () => now,
    log: (message) => logs.push(message),
  });
  return { service, provider, logs, advance: (ms: number) => (now += ms), at: () => now };
}

const linkToken = (mail: OutgoingEmail, path: string) => {
  const match = mail.html.match(new RegExp(`${path}\\?token=([^"&]+)`));
  assert.ok(match, `no ${path} link`);
  return decodeURIComponent(match[1]);
};

test("subscribing sends a confirmation link and adds nobody to the list", async () => {
  const { service, provider } = setup();
  const result = await service.subscribe({ email: " Reader@Example.com ", ip: "203.0.113.1" });
  assert.deepEqual(result, { status: "check_inbox" });
  assert.equal(provider.list.size, 0);
  assert.equal(provider.sent.length, 1);
  assert.equal(provider.sent[0].to, "reader@example.com");
  assert.deepEqual(provider.sent[0].tags, ["newsletter-confirm"]);
  linkToken(provider.sent[0], "/newsletter/confirm");
});

test("a robot that fills the hidden field is told the same thing, and nothing is sent", async () => {
  const { service, provider } = setup();
  const result = await service.subscribe({ email: "bot@example.com", honeypot: "ACME", ip: "203.0.113.1" });
  assert.deepEqual(result, { status: "check_inbox" });
  assert.equal(provider.sent.length, 0);
});

test("a malformed address is refused before anything is counted or sent", async () => {
  const { service, provider } = setup();
  assert.deepEqual(await service.subscribe({ email: "nope", ip: "203.0.113.1" }), { error: "invalid_email" });
  assert.equal(provider.sent.length, 0);
});

test("one address cannot be sent more than three confirmations a day", async () => {
  const { service, provider, advance } = setup();
  for (let i = 0; i < 3; i += 1) {
    const ip = `203.0.113.${i + 1}`;
    assert.deepEqual(await service.subscribe({ email: "victim@example.com", ip }), { status: "check_inbox" });
  }
  assert.deepEqual(await service.subscribe({ email: "victim@example.com", ip: "203.0.113.9" }), {
    error: "rate_limited",
  });
  assert.equal(provider.sent.length, 3);
  advance(24 * 3600 * 1000);
  assert.deepEqual(await service.subscribe({ email: "victim@example.com", ip: "203.0.113.9" }), {
    status: "check_inbox",
  });
});

test("one network address cannot submit more than five times an hour", async () => {
  const { service } = setup();
  for (let i = 0; i < 5; i += 1) {
    assert.deepEqual(await service.subscribe({ email: `r${i}@example.com`, ip: "203.0.113.1" }), {
      status: "check_inbox",
    });
  }
  assert.deepEqual(await service.subscribe({ email: "r9@example.com", ip: "203.0.113.1" }), {
    error: "rate_limited",
  });
});

test("a provider failure while sending is reported, without the address in the log", async () => {
  const { service, provider, logs } = setup();
  provider.failSend = true;
  assert.deepEqual(await service.subscribe({ email: "reader@example.com", ip: "203.0.113.1" }), {
    error: "send_failed",
  });
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].includes("reader@example.com"));
});

test("confirming adds the address and sends the welcome once, with one-click unsubscribe", async () => {
  const { service, provider } = setup();
  await service.subscribe({ email: "reader@example.com", ip: "203.0.113.1" });
  const token = linkToken(provider.sent[0], "/newsletter/confirm");

  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), { status: "subscribed" });
  assert.ok(provider.list.has("reader@example.com"));
  const welcome = provider.sent[1];
  assert.deepEqual(welcome.tags, ["newsletter-welcome"]);
  assert.equal(welcome.headers?.["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.match(welcome.headers?.["List-Unsubscribe"] ?? "", /^<https:\/\/haphizouarma\.com\/api\/newsletter\/unsubscribe\?token=.+>$/);

  // Confirming again usually means the welcome went unseen: it goes out once
  // more, then not again the same day.
  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), {
    status: "already_subscribed",
    welcomeResent: true,
  });
  assert.equal(provider.sent.length, 3);
  assert.deepEqual(provider.sent[2].tags, ["newsletter-welcome"]);
  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), {
    status: "already_subscribed",
    welcomeResent: false,
  });
  assert.equal(provider.sent.length, 3, "no third welcome the same day");
});

test("a repeat confirmation may send the welcome again the next day", async () => {
  const { service, provider, advance, at } = setup();
  const token = createToken(SECRET, "confirm", "reader@example.com", at(), CONFIRM_TTL_SECONDS);
  await service.confirm({ token, ip: "203.0.113.1" });
  await service.confirm({ token, ip: "203.0.113.1" });
  advance(24 * 3600 * 1000);
  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), {
    status: "already_subscribed",
    welcomeResent: true,
  });
  assert.equal(provider.sent.length, 3);
});

test("a confirmation link older than 7 days is refused", async () => {
  const { service, provider, advance } = setup();
  await service.subscribe({ email: "reader@example.com", ip: "203.0.113.1" });
  const token = linkToken(provider.sent[0], "/newsletter/confirm");
  advance((CONFIRM_TTL_SECONDS + 1) * 1000);
  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), { error: "expired_link" });
  assert.equal(provider.list.size, 0);
});

test("an unsubscribe link cannot confirm, and a forged link does nothing", async () => {
  const { service, provider, at } = setup();
  const unsubscribe = createToken(SECRET, "unsubscribe", "reader@example.com", at());
  assert.deepEqual(await service.confirm({ token: unsubscribe, ip: "203.0.113.1" }), { error: "invalid_link" });
  const forged = createToken("o".repeat(40), "confirm", "reader@example.com", at(), 3600);
  assert.deepEqual(await service.confirm({ token: forged, ip: "203.0.113.1" }), { error: "invalid_link" });
  assert.equal(provider.list.size, 0);
});

test("if the list cannot be reached, the confirmation says so and sends nothing", async () => {
  const { service, provider, at } = setup();
  provider.failList = true;
  const token = createToken(SECRET, "confirm", "reader@example.com", at(), 3600);
  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), { error: "provider_failed" });
  assert.equal(provider.sent.length, 0);
});

test("a failed welcome does not undo the subscription", async () => {
  const { service, provider, logs, at } = setup();
  provider.failSend = true;
  const token = createToken(SECRET, "confirm", "reader@example.com", at(), 3600);
  assert.deepEqual(await service.confirm({ token, ip: "203.0.113.1" }), { status: "subscribed" });
  assert.ok(provider.list.has("reader@example.com"));
  assert.equal(logs.length, 1);
});

test("the unsubscribe link in the welcome removes the address", async () => {
  const { service, provider, at } = setup();
  const token = createToken(SECRET, "confirm", "reader@example.com", at(), 3600);
  await service.confirm({ token, ip: "203.0.113.1" });
  const unsubscribe = linkToken(provider.sent[0], "/newsletter/unsubscribe");
  assert.deepEqual(await service.unsubscribe({ token: unsubscribe, ip: "198.51.100.7" }), { status: "unsubscribed" });
  assert.equal(provider.list.size, 0);
  assert.deepEqual(await service.unsubscribe({ token: "garbage", ip: "198.51.100.7" }), { error: "invalid_link" });
});

test("links from one network address are limited to sixty an hour", async () => {
  const { service } = setup();
  for (let i = 0; i < 60; i += 1) await service.unsubscribe({ token: "x", ip: "198.51.100.7" });
  assert.deepEqual(await service.unsubscribe({ token: "x", ip: "198.51.100.7" }), { error: "rate_limited" });
});
