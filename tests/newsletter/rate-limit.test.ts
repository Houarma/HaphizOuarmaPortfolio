import assert from "node:assert/strict";
import { test } from "node:test";
import type { Firestore } from "firebase-admin/firestore";
import { FirestoreRateLimiter, MemoryRateLimiter, hashKey } from "../../lib/newsletter/rate-limit.ts";

test("the memory limiter allows the limit, refuses beyond, and opens a new window", async () => {
  let now = 0;
  const limiter = new MemoryRateLimiter(() => now);
  for (let i = 0; i < 3; i += 1) assert.equal(await limiter.hit("k", 3, 1000), true);
  assert.equal(await limiter.hit("k", 3, 1000), false);
  assert.equal(await limiter.hit("other", 3, 1000), true);
  now = 1000;
  assert.equal(await limiter.hit("k", 3, 1000), true);
});

test("stored keys are keyed hashes, never the address itself", () => {
  const hashed = hashKey("s".repeat(40), "subscribe-email:reader@example.com");
  assert.match(hashed, /^[0-9a-f]{64}$/);
  assert.notEqual(hashed, hashKey("o".repeat(40), "subscribe-email:reader@example.com"));
});

/** A Firestore with one collection, transactions run in place. */
function fakeFirestore(fail = false) {
  const docs = new Map<string, Record<string, unknown>>();
  const db = {
    docs,
    collection: (name: string) => ({
      doc: (id: string) => ({ path: `${name}/${id}` }),
    }),
    runTransaction: async (fn: (tx: unknown) => Promise<boolean>) => {
      if (fail) throw new Error("unavailable");
      return fn({
        get: async (ref: { path: string }) => ({ data: () => docs.get(ref.path) }),
        set: (ref: { path: string }, value: Record<string, unknown>) => docs.set(ref.path, value),
      });
    },
  };
  return db;
}

test("the Firestore limiter counts in one document per hashed key", async () => {
  let now = 10_000;
  const db = fakeFirestore();
  const limiter = new FirestoreRateLimiter(db as unknown as Firestore, "s".repeat(40), new MemoryRateLimiter(), () => now);
  assert.equal(await limiter.hit("subscribe-ip:203.0.113.9", 2, 1000), true);
  assert.equal(await limiter.hit("subscribe-ip:203.0.113.9", 2, 1000), true);
  assert.equal(await limiter.hit("subscribe-ip:203.0.113.9", 2, 1000), false);
  assert.equal(db.docs.size, 1);
  const [[path, value]] = [...db.docs];
  assert.ok(!path.includes("203.0.113.9"));
  assert.ok(value.expiresAt instanceof Date);
  now += 1000;
  assert.equal(await limiter.hit("subscribe-ip:203.0.113.9", 2, 1000), true);
});

test("when Firestore fails, the limiter falls back instead of failing the form", async () => {
  const errors: unknown[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => errors.push(args);
  try {
    const limiter = new FirestoreRateLimiter(fakeFirestore(true) as unknown as Firestore, "s".repeat(40), new MemoryRateLimiter());
    assert.equal(await limiter.hit("k", 1, 1000), true);
    assert.equal(await limiter.hit("k", 1, 1000), false);
    assert.equal(errors.length, 2);
  } finally {
    console.error = original;
  }
});
