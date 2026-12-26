/**
 * Address checks for the subscription form. Deliberately simple: one "@", a
 * dot in the domain, no spaces or angle brackets, at most 254 characters. The
 * confirmation email is the real proof that an address works.
 */

const SHAPE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 6 || email.length > 254) return null;
  if (!SHAPE.test(email)) return null;
  const [local] = email.split("@");
  if (local.length > 64 || email.includes("..")) return null;
  return email;
}
