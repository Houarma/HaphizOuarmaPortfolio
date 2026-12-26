import { clientIp, fromOurOrigin, isJson, json, parseObject, readBody } from "@/lib/newsletter/http";
import { allowedOrigins, newsletterService } from "@/lib/newsletter/server";

export const dynamic = "force-dynamic";

const STATUS = { invalid_email: 400, rate_limited: 429, send_failed: 502 } as const;

/** The form's endpoint: sends a confirmation link, stores nothing. */
export async function POST(request: Request) {
  const service = newsletterService();
  if (!service) return json({ error: "unavailable" }, 503);
  if (!fromOurOrigin(request, allowedOrigins())) return json({ error: "forbidden" }, 403);
  if (!isJson(request)) return json({ error: "unsupported" }, 415);

  const body = await readBody(request);
  if (!body.ok) return json({ error: "too_large" }, 413);
  const { email, company } = parseObject(body.text);

  const result = await service.subscribe({ email, honeypot: company, ip: clientIp(request.headers) });
  return "status" in result ? json(result, 202) : json(result, STATUS[result.error]);
}
