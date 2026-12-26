import "server-only";

import { research, site } from "@/content/site";
import { adminDb } from "@/lib/firebase-admin";
import { getPublishedPosts } from "@/lib/posts";
import { BrevoClient } from "./brevo.ts";
import { FirestoreRateLimiter, MemoryRateLimiter, type RateLimiter } from "./rate-limit.ts";
import { NewsletterService, renderWelcomeForBrowser } from "./service.ts";
import { selectPieces } from "./templates.ts";

/**
 * Wires the newsletter from the environment. Missing or unsafe settings leave
 * the newsletter off (the routes answer 503) rather than half on.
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

const localhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function baseUrl(): string | null {
  const fallback =
    process.env.NODE_ENV === "production" ? site.url : `http://localhost:${process.env.PORT ?? 3000}`;
  // `||`, not `??`: a variable copied empty from .env.example means "default".
  const value = (process.env.NEWSLETTER_BASE_URL || fallback).replace(/\/$/, "");
  // In clear only on this machine: a confirmation link must not travel unencrypted.
  return value.startsWith("https://") || localhost.test(value) ? value : null;
}

const pieces = async () => selectPieces(await getPublishedPosts(), research, baseUrl() ?? site.url);

const assetsUrl = (base: string) =>
  (process.env.NEWSLETTER_ASSETS_URL || `${base}/email`).replace(/\/$/, "");

const replyTo = () => process.env.NEWSLETTER_REPLY_TO || site.links.email;

let memoryLimiter: MemoryRateLimiter | undefined;
let service: NewsletterService | null | undefined;

export function newsletterService(): NewsletterService | null {
  if (service !== undefined) return service;

  const apiKey = process.env.BREVO_API_KEY;
  const listId = Number(process.env.BREVO_LIST_ID);
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const secret = process.env.NEWSLETTER_SECRET;
  const base = baseUrl();

  if (!apiKey || !Number.isInteger(listId) || listId <= 0 || !senderEmail || !secret || secret.length < 32 || !base) {
    console.error("newsletter: not configured (see lib/newsletter/server.ts)");
    service = null;
    return service;
  }

  memoryLimiter ??= new MemoryRateLimiter();
  const db = adminDb();
  const limiter: RateLimiter = db ? new FirestoreRateLimiter(db, secret, memoryLimiter) : memoryLimiter;

  service = new NewsletterService({
    provider: new BrevoClient({
      apiKey,
      listId,
      sender: { name: process.env.BREVO_SENDER_NAME || site.name, email: senderEmail },
      replyTo: { name: site.name, email: replyTo() },
    }),
    limiter,
    secret,
    baseUrl: base,
    assetsUrl: assetsUrl(base),
    replyTo: replyTo(),
    pieces,
  });
  return service;
}

/** Our own pages, plus this deployment's address on Vercel (previews). */
export function allowedOrigins(): string[] {
  const origins = new Set<string>([new URL(site.url).origin]);
  const base = baseUrl();
  if (base) origins.add(new URL(base).origin);
  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
    if (host) origins.add(`https://${host}`);
  }
  return [...origins];
}

export function welcomeForBrowser() {
  const base = baseUrl() ?? site.url;
  return renderWelcomeForBrowser({ baseUrl: base, assetsUrl: assetsUrl(base), replyTo: replyTo(), pieces });
}
