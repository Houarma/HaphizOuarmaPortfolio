import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed links for the newsletter. A link carries who it is for and what it
 * may do, signed with the server's secret: nothing is stored before a reader
 * confirms, and nobody can forge a link for someone else's address.
 *
 * Format: base64url(JSON payload) "." base64url(HMAC-SHA256). The purpose is
 * inside the signed payload, so a confirmation link can never unsubscribe and
 * an unsubscribe link can never confirm.
 */

export type TokenPurpose = "confirm" | "unsubscribe";

type Payload = { p: "c" | "u"; e: string; x?: number };

export type TokenCheck =
  | { ok: true; email: string }
  | { ok: false; reason: "invalid" | "expired" };

const PURPOSE_CODE: Record<TokenPurpose, Payload["p"]> = {
  confirm: "c",
  unsubscribe: "u",
};

const sign = (secret: string, body: string) =>
  createHmac("sha256", secret).update(`v1.${body}`).digest("base64url");

/** `ttlSeconds` absent: the link never expires (unsubscribe links must not). */
export function createToken(
  secret: string,
  purpose: TokenPurpose,
  email: string,
  nowMs: number,
  ttlSeconds?: number,
): string {
  const payload: Payload = { p: PURPOSE_CODE[purpose], e: email };
  if (ttlSeconds !== undefined) payload.x = Math.floor(nowMs / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(secret, body)}`;
}

export function verifyToken(
  secret: string,
  purpose: TokenPurpose,
  token: unknown,
  nowMs: number,
): TokenCheck {
  if (typeof token !== "string" || token.length > 1024) return { ok: false, reason: "invalid" };
  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, reason: "invalid" };
  const [body, mac] = parts;

  const expected = Buffer.from(sign(secret, body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { ok: false, reason: "invalid" };
  }

  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (payload.p !== PURPOSE_CODE[purpose] || typeof payload.e !== "string") {
    return { ok: false, reason: "invalid" };
  }
  if (payload.x !== undefined && (typeof payload.x !== "number" || payload.x * 1000 < nowMs)) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, email: payload.e };
}
