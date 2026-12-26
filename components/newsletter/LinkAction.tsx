"use client";

import { useState } from "react";

type Kind = "confirm" | "unsubscribe";
type State = "ready" | "working" | "done" | "already" | "resent" | "expired" | "invalid" | "failed";

const COPY: Record<Kind, Record<State, { title: string; body: string }>> = {
  confirm: {
    ready: {
      title: "Confirm your subscription",
      body: "One click and you are on the list. The welcome email follows right away.",
    },
    working: { title: "Confirming…", body: "One moment." },
    done: {
      title: "You're in.",
      body: "Thank you for subscribing. The welcome email is on its way. Add newsletter@haphizouarma.com to your contacts so the next ones reach your inbox, not your spam.",
    },
    already: {
      title: "You're already subscribed.",
      body: "This address is on the list. The welcome email went out earlier: if you cannot find it, look in Promotions or Spam.",
    },
    resent: {
      title: "You're already subscribed.",
      body: "I've sent the welcome email again. If it is not in your inbox, look in Promotions or Spam, and add newsletter@haphizouarma.com to your contacts.",
    },
    expired: {
      title: "This link has expired.",
      body: "Confirmation links work for 7 days. Subscribe again from the site and a new one will follow.",
    },
    invalid: {
      title: "This link does not work.",
      body: "It may be incomplete. Open it again from the email, or subscribe again from the site.",
    },
    failed: {
      title: "Something went wrong.",
      body: "Your subscription was not recorded. Please try again in a moment.",
    },
  },
  unsubscribe: {
    ready: {
      title: "Unsubscribe from the newsletter",
      body: "Your address will be removed from the list. You can subscribe again at any time.",
    },
    working: { title: "Unsubscribing…", body: "One moment." },
    done: {
      title: "You're unsubscribed.",
      body: "Your address has left the list. Thank you for reading along.",
    },
    already: { title: "You're unsubscribed.", body: "Your address is not on the list." },
    resent: { title: "You're unsubscribed.", body: "Your address is not on the list." },
    expired: { title: "This link does not work.", body: "Use the link from your latest email." },
    invalid: {
      title: "This link does not work.",
      body: "It may be incomplete. Open it again from the email, or reply to any email and I will remove you.",
    },
    failed: {
      title: "Something went wrong.",
      body: "Your address was not removed yet. Please try again in a moment.",
    },
  },
};

const BUTTON: Record<Kind, string> = {
  confirm: "Confirm my subscription",
  unsubscribe: "Unsubscribe",
};

/**
 * The link in the email opens this page; the button does the work. Mail
 * scanners open links on their own, but they do not press buttons.
 */
export default function LinkAction({ kind, token }: { kind: Kind; token: string }) {
  const [state, setState] = useState<State>(token ? "ready" : "invalid");

  async function act() {
    setState("working");
    try {
      const response = await fetch(`/api/newsletter/${kind}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        status?: string;
        error?: string;
        welcomeResent?: boolean;
      };
      if (data.status === "already_subscribed") setState(data.welcomeResent ? "resent" : "already");
      else if (response.ok) setState("done");
      else if (data.error === "expired_link") setState("expired");
      else if (data.error === "invalid_link") setState("invalid");
      else setState("failed");
    } catch {
      setState("failed");
    }
  }

  const copy = COPY[kind][state];
  const canAct = state === "ready" || state === "working" || state === "failed";

  return (
    <div className="rounded-[22px] bg-card p-7 shadow-card ring-1 ring-line sm:p-10">
      <h1 className="text-[clamp(1.6rem,4vw,2.2rem)] font-bold leading-[1.15] tracking-[-0.035em]">
        {copy.title}
      </h1>
      <p role="status" className="mt-4 max-w-[52ch] text-[15.5px] leading-[1.6] text-grey">
        {copy.body}
      </p>
      {kind === "confirm" && (state === "done" || state === "already" || state === "resent") ? (
        // The welcome does not depend on the inbox: it can be read here at once.
        <a
          href="/newsletter/welcome"
          className="mt-4 inline-block text-[14.5px] font-semibold text-accent underline underline-offset-2"
        >
          Read the welcome email right here
        </a>
      ) : null}
      {canAct ? (
        <button
          type="button"
          onClick={act}
          disabled={state === "working"}
          className="mt-8 h-[46px] rounded-[10px] bg-accent px-6 text-[14px] font-semibold text-white transition-transform hover:-translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
        >
          {state === "failed" ? "Try again" : BUTTON[kind]}
        </button>
      ) : (
        <a
          href="/"
          className="mt-8 inline-flex h-[46px] items-center rounded-[10px] bg-ink px-6 text-[14px] font-semibold text-white"
        >
          Back to the site
        </a>
      )}
    </div>
  );
}
