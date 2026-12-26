import { createHmac } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";

/**
 * Fixed-window counters that stop the form from being used to flood an inbox
 * or the email provider. Keys are hashed with the server's secret before they
 * are stored: an IP address or an email never reaches the database in clear.
 */
export interface RateLimiter {
  /** Counts one hit; false once `limit` hits were counted in the window. */
  hit(key: string, limit: number, windowMs: number): Promise<boolean>;
}

export const hashKey = (secret: string, key: string) =>
  createHmac("sha256", secret).update(`limit.${key}`).digest("hex");

/** One process only: the fallback when Firestore is not configured. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>();
  private readonly now: () => number;

  // No parameter properties in lib/newsletter: the tests run these files
  // through Node's type stripping, which only removes erasable syntax.
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  async hit(key: string, limit: number, windowMs: number): Promise<boolean> {
    const now = this.now();
    const current = this.windows.get(key);
    if (!current || now - current.start >= windowMs) {
      this.windows.set(key, { start: now, count: 1 });
      if (this.windows.size > 10_000) this.prune(now, windowMs);
      return true;
    }
    if (current.count >= limit) return false;
    current.count += 1;
    return true;
  }

  private prune(now: number, windowMs: number) {
    for (const [key, value] of this.windows) {
      if (now - value.start >= windowMs) this.windows.delete(key);
    }
  }
}

/**
 * Shared by every server instance. Each key is one document, updated in a
 * transaction; `expiresAt` lets a Firestore TTL policy delete old windows.
 */
export class FirestoreRateLimiter implements RateLimiter {
  private readonly db: Firestore;
  private readonly secret: string;
  private readonly fallback: RateLimiter;
  private readonly now: () => number;

  constructor(db: Firestore, secret: string, fallback: RateLimiter, now: () => number = Date.now) {
    this.db = db;
    this.secret = secret;
    this.fallback = fallback;
    this.now = now;
  }

  async hit(key: string, limit: number, windowMs: number): Promise<boolean> {
    const ref = this.db.collection("newsletter_limits").doc(hashKey(this.secret, key));
    try {
      return await this.db.runTransaction(async (tx) => {
        const now = this.now();
        const snap = await tx.get(ref);
        const data = snap.data() as { start?: number; count?: number } | undefined;
        const fresh = !data?.start || now - data.start >= windowMs;
        const count = fresh ? 0 : (data?.count ?? 0);
        if (count >= limit) return false;
        tx.set(ref, {
          start: fresh ? now : data?.start,
          count: count + 1,
          expiresAt: new Date((fresh ? now : (data?.start ?? now)) + windowMs),
        });
        return true;
      });
    } catch (error) {
      // The limiter must not take the form down with it.
      console.error("newsletter: rate limit store unavailable", (error as Error).name);
      return this.fallback.hit(key, limit, windowMs);
    }
  }
}
