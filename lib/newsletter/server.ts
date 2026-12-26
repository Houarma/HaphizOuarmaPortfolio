import "server-only";

import { research, site } from "@/content/site";
import { adminDb } from "@/lib/firebase-admin";
import { getPublishedPosts } from "@/lib/posts";
import { BrevoClient } from "./brevo.ts";
import { readConfig, resolveBaseUrl } from "./config.ts";
import { FirestoreRateLimiter, MemoryRateLimiter, type RateLimiter } from "./rate-limit.ts";
import { NewsletterService, renderWelcomeForBrowser } from "./service.ts";
import { selectPieces } from "./templates.ts";

/**
 * Wires the newsletter from the environment. Missing or unsafe settings leave
 * the newsletter off (the routes answer 503) rather than half on, and the log
 * names each one: "newsletter: not configured: BREVO_LIST_ID is missing".
 *
 *   BREVO_API_KEY         secret, Brevo → SMTP & API → API keys
 *   BREVO_LIST_ID         the list's number in Brevo (Contacts → Lists)
 *   BREVO_SENDER_EMAIL    a sender verified in Brevo, on the authenticated domain
 *   BREVO_SENDER_NAME     optional, defaults to the site's name
 *   NEWSLETTER_SECRET     secret, at least 32 characters, signs every link
 *   NEWSLETTER_REPLY_TO   optional, where replies go; defaults to the site's email
 *   NEWSLETTER_BASE_URL   optional, where links point; the site in production
 *   NEWSLETTER_ASSETS_URL optional, where the email's images are served
 */

const SITE = { url: site.url, name: site.name, email: site.links.email };

const baseUrl = () => resolveBaseUrl(process.env, site.url) ?? site.url;

const pieces = async () => selectPieces(await getPublishedPosts(), research, baseUrl());

let memoryLimiter: MemoryRateLimiter | undefined;
let service: NewsletterService | null | undefined;

export function newsletterService(): NewsletterService | null {
  if (service !== undefined) return service;

  const read = readConfig(process.env, SITE);
  if (!read.ok) {
    console.error(`newsletter: not configured: ${read.problems.join("; ")}`);
    service = null;
    return service;
  }
  const config = read.config;

  memoryLimiter ??= new MemoryRateLimiter();
  const db = adminDb();
  const limiter: RateLimiter = db ? new FirestoreRateLimiter(db, config.secret, memoryLimiter) : memoryLimiter;

  service = new NewsletterService({
    provider: new BrevoClient({
      apiKey: config.apiKey,
      listId: config.listId,
      sender: { name: config.senderName, email: config.senderEmail },
      replyTo: { name: site.name, email: config.replyTo },
    }),
    limiter,
    secret: config.secret,
    baseUrl: config.baseUrl,
    assetsUrl: config.assetsUrl,
    replyTo: config.replyTo,
    pieces,
  });
  return service;
}

/** Our own pages, plus this deployment's address on Vercel (previews). */
export function allowedOrigins(): string[] {
  const origins = new Set<string>([new URL(site.url).origin, new URL(baseUrl()).origin]);
  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
    if (host) origins.add(`https://${host}`);
  }
  return [...origins];
}

export function welcomeForBrowser() {
  const read = readConfig(process.env, SITE);
  const base = baseUrl();
  return renderWelcomeForBrowser({
    baseUrl: base,
    assetsUrl: read.ok ? read.config.assetsUrl : `${base}/email`,
    replyTo: read.ok ? read.config.replyTo : SITE.email,
    pieces,
  });
}
