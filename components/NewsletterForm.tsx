"use client";

import { useState, type FormEvent } from "react";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent" }
  | { kind: "error"; message: string };

const MESSAGES: Record<number, string> = {
  400: "That address does not look right. Check it and try again.",
  429: "Too many attempts. Please try again in an hour.",
};
const FALLBACK = "Something went wrong on our side. Please try again in a moment.";

/**
 * Subscribing sends a confirmation link: nobody is on the list before they
 * click it. The hidden "company" field is a trap for robots; people never
 * see it, and the server ignores a request that fills it.
 */
export default function NewsletterForm({ placeholder, cta }: { placeholder: string; cta: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState({ kind: "sending" });
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), company: form.get("company") }),
      });
      if (response.status === 202) {
        setState({ kind: "sent" });
        return;
      }
      setState({ kind: "error", message: MESSAGES[response.status] ?? FALLBACK });
    } catch {
      setState({ kind: "error", message: FALLBACK });
    }
  }

  if (state.kind === "sent") {
    return (
      <p role="status" className="mt-8 max-w-[46ch] rounded-[12px] bg-white/[0.12] px-5 py-4 text-[14px] leading-[1.55] text-white ring-1 ring-white/20">
        Almost there: check your inbox and confirm with the link I just sent you. It works for 7 days.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder={placeholder}
          aria-describedby={state.kind === "error" ? "newsletter-error" : undefined}
          className="h-[46px] w-full rounded-[10px] bg-white/[0.14] px-4 text-[16px] sm:text-[14px] text-white ring-1 ring-white/20 outline-none placeholder:text-white/50 focus:ring-white/50 sm:max-w-[320px]"
        />
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="newsletter-company">Company</label>
          <input id="newsletter-company" name="company" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <button
          type="submit"
          disabled={state.kind === "sending"}
          className="h-[46px] shrink-0 rounded-[10px] bg-white px-6 text-[14px] font-semibold text-accent transition-transform hover:-translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
        >
          {state.kind === "sending" ? "Sending…" : cta}
        </button>
      </div>
      <p id="newsletter-error" role="alert" className="mt-3 min-h-[1.25em] text-[13px] text-white">
        {state.kind === "error" ? state.message : ""}
      </p>
    </form>
  );
}
