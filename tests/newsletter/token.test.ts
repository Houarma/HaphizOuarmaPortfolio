import assert from "node:assert/strict";
import { test } from "node:test";
import { createToken, verifyToken } from "../../lib/newsletter/token.ts";

const SECRET = "s".repeat(40);
const NOW = Date.UTC(2026, 11, 26, 12);

test("a confirmation link carries its address and is accepted within its lifetime", () => {
  const token = createToken(SECRET, "confirm", "reader@example.com", NOW, 3600);
  assert.deepEqual(verifyToken(SECRET, "confirm", token, NOW + 3599_000), {
    ok: true,
    email: "reader@example.com",
  });
});

test("a confirmation link expires", () => {
  const token = createToken(SECRET, "confirm", "reader@example.com", NOW, 3600);
  assert.deepEqual(verifyToken(SECRET, "confirm", token, NOW + 3601_000), {
    ok: false,
    reason: "expired",
  });
});

test("an unsubscribe link never expires", () => {
  const token = createToken(SECRET, "unsubscribe", "reader@example.com", NOW);
  const tenYears = 10 * 365 * 24 * 3600 * 1000;
  assert.equal(verifyToken(SECRET, "unsubscribe", token, NOW + tenYears).ok, true);
});

test("a link signed for one purpose is refused for the other", () => {
  const confirm = createToken(SECRET, "confirm", "reader@example.com", NOW, 3600);
  const unsubscribe = createToken(SECRET, "unsubscribe", "reader@example.com", NOW);
  assert.deepEqual(verifyToken(SECRET, "unsubscribe", confirm, NOW), { ok: false, reason: "invalid" });
  assert.deepEqual(verifyToken(SECRET, "confirm", unsubscribe, NOW), { ok: false, reason: "invalid" });
});

test("a link signed with another secret is refused", () => {
  const token = createToken("o".repeat(40), "confirm", "reader@example.com", NOW, 3600);
  assert.deepEqual(verifyToken(SECRET, "confirm", token, NOW), { ok: false, reason: "invalid" });
});

test("changing the address inside a link breaks its signature", () => {
  const token = createToken(SECRET, "unsubscribe", "reader@example.com", NOW);
  const [, mac] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ p: "u", e: "victim@example.com" })).toString("base64url");
  assert.deepEqual(verifyToken(SECRET, "unsubscribe", `${forged}.${mac}`, NOW), {
    ok: false,
    reason: "invalid",
  });
});

test("malformed links are refused without throwing", () => {
  for (const value of [undefined, null, 42, "", "abc", "a.b.c", "x".repeat(2000), ".", "e30."]) {
    assert.deepEqual(verifyToken(SECRET, "confirm", value, NOW), { ok: false, reason: "invalid" });
  }
});
