import assert from "node:assert/strict";
import { test } from "node:test";
import { clean, readConfig, resolveBaseUrl } from "../../lib/newsletter/config.ts";

const SITE = { url: "https://haphizouarma.com", name: "Haphiz Ouarma", email: "reply@example.com" };
const GOOD = {
  NODE_ENV: "production",
  BREVO_API_KEY: "key-0123456789",
  BREVO_LIST_ID: "7",
  BREVO_SENDER_EMAIL: "newsletter@haphizouarma.com",
  NEWSLETTER_SECRET: "s".repeat(43),
};

test("a complete production environment gives the site's links and defaults", () => {
  const read = readConfig(GOOD, SITE);
  assert.equal(read.ok, true);
  if (!read.ok) return;
  assert.equal(read.config.listId, 7);
  assert.equal(read.config.baseUrl, "https://haphizouarma.com");
  assert.equal(read.config.assetsUrl, "https://haphizouarma.com/email");
  assert.equal(read.config.senderName, "Haphiz Ouarma");
  assert.equal(read.config.replyTo, "reply@example.com");
});

test("values pasted with quotes or spaces are read as meant", () => {
  assert.equal(clean(' "7" '), "7");
  assert.equal(clean("'abc'"), "abc");
  assert.equal(clean('  "  "  '), undefined);
  const read = readConfig(
    { ...GOOD, BREVO_LIST_ID: ' "7"\n', BREVO_SENDER_EMAIL: "'newsletter@haphizouarma.com'" },
    SITE,
  );
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.equal(read.config.listId, 7);
    assert.equal(read.config.senderEmail, "newsletter@haphizouarma.com");
  }
});

test("each missing or unsafe setting is named, and no value is shown", () => {
  const read = readConfig(
    { NODE_ENV: "production", BREVO_LIST_ID: "ID 7", NEWSLETTER_SECRET: "short-secret-value", NEWSLETTER_BASE_URL: "http://haphizouarma.com" },
    SITE,
  );
  assert.equal(read.ok, false);
  if (read.ok) return;
  assert.deepEqual(read.problems, [
    "BREVO_API_KEY is missing",
    "BREVO_LIST_ID is not a whole number",
    "BREVO_SENDER_EMAIL is missing",
    "NEWSLETTER_SECRET is shorter than 32 characters",
    "NEWSLETTER_BASE_URL is not https",
  ]);
  assert.ok(!read.problems.join(" ").includes("short-secret-value"));
});

test("an empty optional variable means its default", () => {
  const read = readConfig({ ...GOOD, NEWSLETTER_BASE_URL: "", NEWSLETTER_ASSETS_URL: " ", NEWSLETTER_REPLY_TO: "" }, SITE);
  assert.equal(read.ok, true);
  if (read.ok) assert.equal(read.config.baseUrl, "https://haphizouarma.com");
});

test("links point to this machine in development, never in clear elsewhere", () => {
  assert.equal(resolveBaseUrl({ NODE_ENV: "development", PORT: "3100" }, SITE.url), "http://localhost:3100");
  assert.equal(resolveBaseUrl({ NODE_ENV: "production" }, SITE.url), "https://haphizouarma.com");
  assert.equal(resolveBaseUrl({ NODE_ENV: "production", NEWSLETTER_BASE_URL: "http://example.com" }, SITE.url), null);
});
