import { clientIp, fromOurOrigin, isJson, json, parseObject, readBody } from "@/lib/newsletter/http";
import { allowedOrigins, newsletterService } from "@/lib/newsletter/server";

export const dynamic = "force-dynamic";

const STATUS = { invalid_link: 400, rate_limited: 429, provider_failed: 502 } as const;

/**
 * Two callers:
 * - the unsubscribe page's button, from our own origin, with a JSON body;
 * - a mail client's one-click unsubscribe (RFC 8058): a form body
 *   "List-Unsubscribe=One-Click" and the token in the address, with no Origin.
 * Either way, only the signed token decides whose address leaves the list.
 */
export async function POST(request: Request) {
  const service = newsletterService();
  if (!service) return json({ error: "unavailable" }, 503);

  const body = await readBody(request);
  if (!body.ok) return json({ error: "too_large" }, 413);
  const ip = clientIp(request.headers);

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.startsWith("application/x-www-form-urlencoded")) {
    if (new URLSearchParams(body.text).get("List-Unsubscribe") !== "One-Click") {
      return json({ error: "unsupported" }, 415);
    }
    const token = new URL(request.url).searchParams.get("token");
    const result = await service.unsubscribe({ token, ip });
    return "status" in result ? json(result, 200) : json(result, STATUS[result.error]);
  }

  if (!fromOurOrigin(request, allowedOrigins())) return json({ error: "forbidden" }, 403);
  if (!isJson(request)) return json({ error: "unsupported" }, 415);
  const { token } = parseObject(body.text);
  const result = await service.unsubscribe({ token, ip });
  return "status" in result ? json(result, 200) : json(result, STATUS[result.error]);
}
