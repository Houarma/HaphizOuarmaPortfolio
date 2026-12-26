import assert from "node:assert/strict";
import { test } from "node:test";
import { clientIp, fromOurOrigin, isJson, parseObject, readBody } from "../../lib/newsletter/http.ts";

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request("https://haphizouarma.com/api/newsletter/subscribe", { method: "POST", body, headers });

test("the client address comes from x-real-ip, then the first x-forwarded-for", () => {
  assert.equal(clientIp(new Headers({ "x-real-ip": "203.0.113.5", "x-forwarded-for": "198.51.100.1" })), "203.0.113.5");
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" })), "198.51.100.1");
  assert.equal(clientIp(new Headers()), "unknown");
});

test("only our own origins may post, and a missing Origin is refused", () => {
  const allowed = ["https://haphizouarma.com"];
  assert.equal(fromOurOrigin(post("{}", { origin: "https://haphizouarma.com" }), allowed), true);
  assert.equal(fromOurOrigin(post("{}", { origin: "https://evil.example" }), allowed), false);
  assert.equal(fromOurOrigin(post("{}"), allowed), false);
});

test("a JSON content type is required", () => {
  assert.equal(isJson(post("{}", { "content-type": "application/json; charset=utf-8" })), true);
  assert.equal(isJson(post("a=b", { "content-type": "application/x-www-form-urlencoded" })), false);
});

test("a body over the limit is refused, declared or not", async () => {
  assert.deepEqual(await readBody(post('{"email":"a@b.co"}')), { ok: true, text: '{"email":"a@b.co"}' });
  assert.deepEqual(await readBody(post("x".repeat(3000))), { ok: false });
  assert.deepEqual(await readBody(post("x", { "content-length": "999999" })), { ok: false });
});

test("only a JSON object is read; anything else is an empty object", () => {
  assert.deepEqual(parseObject('{"token":"t"}'), { token: "t" });
  for (const text of ["", "null", "[1]", '"s"', "{bad"]) assert.deepEqual(parseObject(text), {});
});
