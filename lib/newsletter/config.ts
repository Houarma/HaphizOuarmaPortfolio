/**
 * Reads the newsletter's settings from the environment. Pure, so the tests
 * reach it: values pasted with quotes or spaces are cleaned, and a missing or
 * unsafe setting is named (never shown) so the logs say what to fix.
 */

export type NewsletterConfig = {
  apiKey: string;
  listId: number;
  senderEmail: string;
  senderName: string;
  secret: string;
  baseUrl: string;
  assetsUrl: string;
  replyTo: string;
};

export type Env = Record<string, string | undefined>;
export type SiteDefaults = { url: string; name: string; email: string };

/** "  "7"  " → 7: dashboards and .env files are often pasted with quotes. */
export const clean = (value: string | undefined) => {
  const trimmed = value?.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim();
  return trimmed ? trimmed : undefined;
};

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** Where the links point: the site in production, this machine in development. */
export function resolveBaseUrl(env: Env, siteUrl: string): string | null {
  const fallback = env.NODE_ENV === "production" ? siteUrl : `http://localhost:${clean(env.PORT) ?? 3000}`;
  const value = (clean(env.NEWSLETTER_BASE_URL) ?? fallback).replace(/\/$/, "");
  // In clear only on this machine: a confirmation link must not travel unencrypted.
  return value.startsWith("https://") || LOCALHOST.test(value) ? value : null;
}

export function readConfig(
  env: Env,
  site: SiteDefaults,
): { ok: true; config: NewsletterConfig } | { ok: false; problems: string[] } {
  const apiKey = clean(env.BREVO_API_KEY);
  const listText = clean(env.BREVO_LIST_ID);
  const listId = Number(listText);
  const senderEmail = clean(env.BREVO_SENDER_EMAIL);
  const secret = clean(env.NEWSLETTER_SECRET);
  const baseUrl = resolveBaseUrl(env, site.url);

  const problems: string[] = [];
  if (!apiKey) problems.push("BREVO_API_KEY is missing");
  if (!listText) problems.push("BREVO_LIST_ID is missing");
  else if (!Number.isInteger(listId) || listId <= 0) problems.push("BREVO_LIST_ID is not a whole number");
  if (!senderEmail) problems.push("BREVO_SENDER_EMAIL is missing");
  else if (!senderEmail.includes("@")) problems.push("BREVO_SENDER_EMAIL is not an address");
  if (!secret) problems.push("NEWSLETTER_SECRET is missing");
  else if (secret.length < 32) problems.push("NEWSLETTER_SECRET is shorter than 32 characters");
  if (!baseUrl) problems.push("NEWSLETTER_BASE_URL is not https");

  if (problems.length || !apiKey || !senderEmail || !secret || !baseUrl) return { ok: false, problems };
  return {
    ok: true,
    config: {
      apiKey,
      listId,
      senderEmail,
      senderName: clean(env.BREVO_SENDER_NAME) ?? site.name,
      secret,
      baseUrl,
      assetsUrl: (clean(env.NEWSLETTER_ASSETS_URL) ?? `${baseUrl}/email`).replace(/\/$/, ""),
      replyTo: clean(env.NEWSLETTER_REPLY_TO) ?? site.email,
    },
  };
}
