import assert from "node:assert/strict";
import { test } from "node:test";
import { BrevoClient, ProviderError } from "../../lib/newsletter/brevo.ts";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeFetch(responses: Array<{ status: number; body?: unknown }>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method ?? "GET",
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const next = responses.shift() ?? { status: 500 };
    return new Response(next.body === undefined ? null : JSON.stringify(next.body), { status: next.status });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

const client = (fetcher: typeof fetch) =>
  new BrevoClient({
    apiKey: "test-key",
    listId: 7,
    sender: { name: "Haphiz Ouarma", email: "newsletter@example.com" },
    replyTo: { name: "Haphiz Ouarma", email: "reply@example.com" },
    fetch: fetcher,
  });

test("every call is authenticated with the API key header", async () => {
  const { calls, fetcher } = fakeFetch([{ status: 404 }]);
  await client(fetcher).isSubscribed("reader@example.com");
  assert.equal(calls[0].headers["api-key"], "test-key");
  assert.equal(calls[0].url, "https://api.brevo.com/v3/contacts/reader%40example.com");
});

test("a contact is subscribed only when on list 7 and not blacklisted", async () => {
  const { fetcher } = fakeFetch([
    { status: 200, body: { listIds: [3, 7], emailBlacklisted: false } },
    { status: 200, body: { listIds: [3] } },
    { status: 200, body: { listIds: [7], emailBlacklisted: true } },
    { status: 404 },
  ]);
  const brevo = client(fetcher);
  assert.equal(await brevo.isSubscribed("a@example.com"), true);
  assert.equal(await brevo.isSubscribed("a@example.com"), false);
  assert.equal(await brevo.isSubscribed("a@example.com"), false);
  assert.equal(await brevo.isSubscribed("a@example.com"), false);
});

test("subscribing adds the contact to the list and lifts an earlier unsubscription", async () => {
  const { calls, fetcher } = fakeFetch([{ status: 201 }]);
  await client(fetcher).subscribe("reader@example.com");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url, "https://api.brevo.com/v3/contacts");
  assert.deepEqual(calls[0].body, {
    email: "reader@example.com",
    listIds: [7],
    updateEnabled: true,
    emailBlacklisted: false,
  });
});

test("unsubscribing removes from list 7, and an address already gone is not an error", async () => {
  const { calls, fetcher } = fakeFetch([{ status: 201 }, { status: 400 }]);
  const brevo = client(fetcher);
  await brevo.unsubscribe("reader@example.com");
  await brevo.unsubscribe("reader@example.com");
  assert.equal(calls[0].url, "https://api.brevo.com/v3/contacts/lists/7/contacts/remove");
  assert.deepEqual(calls[0].body, { emails: ["reader@example.com"] });
});

test("an email is sent from the sender, with reply-to, text and headers", async () => {
  const { calls, fetcher } = fakeFetch([{ status: 201, body: { messageId: "<id>" } }]);
  await client(fetcher).send({
    to: "reader@example.com",
    subject: "Subject",
    html: "<p>Hi</p>",
    text: "Hi",
    headers: { "List-Unsubscribe": "<https://example.com/u>" },
    tags: ["newsletter-welcome"],
  });
  assert.equal(calls[0].url, "https://api.brevo.com/v3/smtp/email");
  assert.deepEqual(calls[0].body, {
    sender: { name: "Haphiz Ouarma", email: "newsletter@example.com" },
    to: [{ email: "reader@example.com" }],
    replyTo: { name: "Haphiz Ouarma", email: "reply@example.com" },
    subject: "Subject",
    htmlContent: "<p>Hi</p>",
    textContent: "Hi",
    headers: { "List-Unsubscribe": "<https://example.com/u>" },
    tags: ["newsletter-welcome"],
  });
});

test("a failure names the call and its status, never the key or the address", async () => {
  const { fetcher } = fakeFetch([{ status: 401 }]);
  await assert.rejects(client(fetcher).send({ to: "reader@example.com", subject: "s", html: "h", text: "t" }), (error) => {
    assert.ok(error instanceof ProviderError);
    assert.equal(error.status, 401);
    assert.ok(!error.message.includes("test-key"));
    assert.ok(!error.message.includes("reader@example.com"));
    return true;
  });
});
