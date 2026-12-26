import type { NewsletterProvider } from "./brevo.ts";
import { normalizeEmail } from "./email-address.ts";
import type { RateLimiter } from "./rate-limit.ts";
import { renderConfirmEmail, renderWelcomeEmail, type Piece } from "./templates.ts";
import { createToken, verifyToken } from "./token.ts";

/**
 * The newsletter's rules, free of Next.js and of Brevo: every dependency is
 * passed in, so the tests run the real rules against fakes.
 *
 * 1. Subscribing only sends a confirmation link; nothing is stored.
 * 2. The link, signed and valid 7 days, adds the address to the list and sends
 *    the welcome email, once.
 * 3. Every welcome email carries a signed one-click unsubscribe link.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
export const CONFIRM_TTL_SECONDS = 7 * 24 * 60 * 60;

export const LIMITS = {
  subscribePerAddress: { limit: 5, windowMs: HOUR },
  subscribePerEmail: { limit: 3, windowMs: DAY },
  linksPerAddress: { limit: 60, windowMs: HOUR },
  welcomeAgainPerEmail: { limit: 1, windowMs: DAY },
} as const;

export type NewsletterDeps = {
  provider: NewsletterProvider;
  limiter: RateLimiter;
  secret: string;
  /** Where the links point, without a trailing slash. */
  baseUrl: string;
  assetsUrl: string;
  replyTo: string;
  pieces: () => Promise<Piece[]>;
  now?: () => number;
  log?: (message: string) => void;
};

export type SubscribeResult =
  | { status: "check_inbox" }
  | { error: "invalid_email" | "rate_limited" | "send_failed" };

export type ConfirmResult =
  | { status: "subscribed" }
  | { status: "already_subscribed"; welcomeResent: boolean }
  | { error: "invalid_link" | "expired_link" | "rate_limited" | "provider_failed" };

export type UnsubscribeResult =
  | { status: "unsubscribed" }
  | { error: "invalid_link" | "rate_limited" | "provider_failed" };

const describe = (error: unknown) =>
  error instanceof Error ? error.message || error.name : "unknown error";

export class NewsletterService {
  private readonly deps: NewsletterDeps;
  private readonly now: () => number;
  private readonly log: (message: string) => void;

  constructor(deps: NewsletterDeps) {
    this.deps = deps;
    this.now = deps.now ?? Date.now;
    this.log = deps.log ?? ((message) => console.error(message));
  }

  private allowed(key: string, rule: { limit: number; windowMs: number }) {
    return this.deps.limiter.hit(key, rule.limit, rule.windowMs);
  }

  private year() {
    return new Date(this.now()).getUTCFullYear();
  }

  private unsubscribeLinks(email: string) {
    const token = encodeURIComponent(
      createToken(this.deps.secret, "unsubscribe", email, this.now()),
    );
    return {
      page: `${this.deps.baseUrl}/newsletter/unsubscribe?token=${token}`,
      oneClick: `${this.deps.baseUrl}/api/newsletter/unsubscribe?token=${token}`,
    };
  }

  async subscribe(input: { email: unknown; honeypot?: unknown; ip: string }): Promise<SubscribeResult> {
    // A filled hidden field is a robot: it is told what a person would be told.
    if (typeof input.honeypot === "string" && input.honeypot.trim() !== "") {
      return { status: "check_inbox" };
    }
    const email = normalizeEmail(input.email);
    if (!email) return { error: "invalid_email" };

    if (!(await this.allowed(`subscribe-ip:${input.ip}`, LIMITS.subscribePerAddress))) {
      return { error: "rate_limited" };
    }
    // Stops the form from being used to fill a stranger's inbox.
    if (!(await this.allowed(`subscribe-email:${email}`, LIMITS.subscribePerEmail))) {
      return { error: "rate_limited" };
    }

    const token = createToken(this.deps.secret, "confirm", email, this.now(), CONFIRM_TTL_SECONDS);
    const mail = renderConfirmEmail({
      assetsUrl: this.deps.assetsUrl,
      confirmUrl: `${this.deps.baseUrl}/newsletter/confirm?token=${encodeURIComponent(token)}`,
      email,
      year: this.year(),
    });

    try {
      await this.deps.provider.send({
        to: email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        tags: ["newsletter-confirm"],
      });
    } catch (error) {
      this.log(`newsletter: confirmation not sent: ${describe(error)}`);
      return { error: "send_failed" };
    }
    // Same answer whether or not the address is already on the list.
    return { status: "check_inbox" };
  }

  async confirm(input: { token: unknown; ip: string }): Promise<ConfirmResult> {
    if (!(await this.allowed(`links-ip:${input.ip}`, LIMITS.linksPerAddress))) {
      return { error: "rate_limited" };
    }
    const check = verifyToken(this.deps.secret, "confirm", input.token, this.now());
    if (!check.ok) return { error: check.reason === "expired" ? "expired_link" : "invalid_link" };

    let already: boolean;
    try {
      already = await this.deps.provider.isSubscribed(check.email);
      if (!already) await this.deps.provider.subscribe(check.email);
    } catch (error) {
      this.log(`newsletter: subscription not recorded: ${describe(error)}`);
      return { error: "provider_failed" };
    }

    if (already) {
      // Confirming again almost always means the welcome went unseen (spam,
      // Promotions): it is sent again, once a day at most. The link proves the
      // mailbox, so this can only ever reach its own owner.
      const again = await this.allowed(`welcome-again:${check.email}`, LIMITS.welcomeAgainPerEmail);
      return {
        status: "already_subscribed",
        welcomeResent: again && (await this.sendWelcome(check.email)),
      };
    }

    // The reader is on the list from here; a failed welcome does not undo it.
    await this.sendWelcome(check.email);
    return { status: "subscribed" };
  }

  /** True once the provider accepted the welcome; a failure is logged, never thrown. */
  private async sendWelcome(email: string): Promise<boolean> {
    try {
      const links = this.unsubscribeLinks(email);
      const mail = renderWelcomeEmail({
        assetsUrl: this.deps.assetsUrl,
        siteUrl: this.deps.baseUrl,
        browserUrl: `${this.deps.baseUrl}/newsletter/welcome`,
        unsubscribeUrl: links.page,
        replyTo: this.deps.replyTo,
        pieces: await this.deps.pieces(),
        year: this.year(),
      });
      await this.deps.provider.send({
        to: email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        headers: {
          "List-Unsubscribe": `<${links.oneClick}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: ["newsletter-welcome"],
      });
      return true;
    } catch (error) {
      this.log(`newsletter: welcome not sent: ${describe(error)}`);
      return false;
    }
  }

  async unsubscribe(input: { token: unknown; ip: string }): Promise<UnsubscribeResult> {
    if (!(await this.allowed(`links-ip:${input.ip}`, LIMITS.linksPerAddress))) {
      return { error: "rate_limited" };
    }
    const check = verifyToken(this.deps.secret, "unsubscribe", input.token, this.now());
    if (!check.ok) return { error: "invalid_link" };
    try {
      await this.deps.provider.unsubscribe(check.email);
    } catch (error) {
      this.log(`newsletter: unsubscription not recorded: ${describe(error)}`);
      return { error: "provider_failed" };
    }
    return { status: "unsubscribed" };
  }
}

/** The web version behind "View in browser": the same email, belonging to no one. */
export async function renderWelcomeForBrowser(deps: {
  baseUrl: string;
  assetsUrl: string;
  replyTo: string;
  pieces: () => Promise<Piece[]>;
  now?: () => number;
}) {
  return renderWelcomeEmail({
    assetsUrl: deps.assetsUrl,
    siteUrl: deps.baseUrl,
    browserUrl: `${deps.baseUrl}/newsletter/welcome`,
    unsubscribeUrl: null,
    replyTo: deps.replyTo,
    pieces: await deps.pieces(),
    year: new Date((deps.now ?? Date.now)()).getUTCFullYear(),
  });
}
