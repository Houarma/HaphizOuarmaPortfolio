/**
 * The HTTP edge of the newsletter routes: who is calling, from where, and
 * with how much. Kept apart from the routes so the tests can reach it.
 */

export const MAX_BODY_BYTES = 2048;

/** Vercel sets x-real-ip and x-forwarded-for from the connection itself. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

/**
 * A browser sends Origin with every POST made by fetch. Requiring one of our
 * own, plus a JSON body (which forces a preflight across origins), keeps other
 * sites from posting to these routes on a visitor's behalf.
 */
export function fromOurOrigin(request: Request, allowed: string[]): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && allowed.includes(origin);
}

export function isJson(request: Request): boolean {
  return (request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json");
}

export async function readBody(
  request: Request,
  max = MAX_BODY_BYTES,
): Promise<{ ok: true; text: string } | { ok: false }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > max) return { ok: false };
  if (!request.body) return { ok: true, text: "" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return { ok: false };
    }
    chunks.push(value);
  }
  return { ok: true, text: Buffer.concat(chunks).toString("utf8") };
}

export function parseObject(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function json(data: unknown, status: number): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store" },
  });
}
