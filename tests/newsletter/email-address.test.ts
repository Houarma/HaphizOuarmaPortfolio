import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeEmail } from "../../lib/newsletter/email-address.ts";

test("an address is trimmed and lowercased", () => {
  assert.equal(normalizeEmail("  Reader.Name+notes@Example.COM "), "reader.name+notes@example.com");
});

test("ordinary addresses are accepted", () => {
  for (const email of ["a.b@example.co", "first-last@sub.example.org", "x_y@example.africa"]) {
    assert.equal(normalizeEmail(email), email);
  }
});

test("malformed addresses are refused", () => {
  const refused = [
    undefined,
    null,
    42,
    "",
    "no-at-sign",
    "two@@example.com",
    "space in@example.com",
    "reader@example",
    "reader@example.c",
    "reader@.com",
    "<script>@example.com",
    "reader@exa..mple.com",
    "a@b.c",
    `${"l".repeat(65)}@example.com`,
    `reader@${"d".repeat(250)}.com`,
  ];
  for (const value of refused) assert.equal(normalizeEmail(value), null, String(value));
});
