import { clientIp, fromOurOrigin, isJson, json, parseObject, readBody } from "@/lib/newsletter/http";
import { allowedOrigins, newsletterService } from "@/lib/newsletter/server";

export const dynamic = "force-dynamic";

const STATUS = { invalid_link: 400, expired_link: 400, rate_limited: 429, provider_failed: 502 } as const;

/**
 * Called by the confirmation page's button, never by the link itself: mail
 * scanners open links on their own, and a subscription needs a person's click.
 */
export async function POST(request: Request) {
  const service = newsletterService();
  if (!service) return json({ error: "unavailable" }, 503);
  if (!fromOurOrigin(request, allowedOrigins())) return json({ error: "forbidden" }, 403);
  if (!isJson(request)) return json({ error: "unsupported" }, 415);

  const body = await readBody(request);
  if (!body.ok) return json({ error: "too_large" }, 413);
  const { token } = parseObject(body.text);

  const result = await service.confirm({ token, ip: clientIp(request.headers) });
  return "status" in result ? json(result, 200) : json(result, STATUS[result.error]);
}
