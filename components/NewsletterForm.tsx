"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { newsletter as Copy } from "@/content/site";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "leaving"; email: string }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string };

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Subscribing sends a confirmation link: nobody is on the list before they
 * click it. Once the address is accepted, the form steps aside for a panel
 * that says so, and says what is left: confirming from the inbox.
 *
 * The hidden "company" field is a trap for robots; people never see it, and
 * the server ignores a request that fills it.
 */
export default function NewsletterForm({ copy }: { copy: typeof Copy }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [refocus, setRefocus] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.kind === "sent") panel.current?.focus();
    if (state.kind === "idle" && refocus) input.current?.focus();
  }, [state.kind, refocus]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    setState({ kind: "sending" });
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, company: form.get("company") }),
      });
      if (response.status === 202) {
        if (reducedMotion()) {
          setState({ kind: "sent", email });
        } else {
          // The form fades out first, then the panel comes in.
          setState({ kind: "leaving", email });
          window.setTimeout(() => setState({ kind: "sent", email }), 220);
        }
        return;
      }
      const message =
        response.status === 400
          ? copy.errors.invalid
          : response.status === 429
            ? copy.errors.limited
            : copy.errors.fallback;
      setState({ kind: "error", message });
    } catch {
      setState({ kind: "error", message: copy.errors.fallback });
    }
  }

  if (state.kind === "sent") {
    const [done, current, next] = copy.sent.steps;
    return (
      <div
        ref={panel}
        tabIndex={-1}
        role="status"
        className="nl-enter mt-8 max-w-[30rem] outline-none"
      >
        <div className="flex items-start gap-4">
          <div className="relative h-[52px] w-[52px] shrink-0">
            <span aria-hidden="true" className="nl-ring absolute inset-0 rounded-full ring-2 ring-white/60" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-white/[0.14] ring-1 ring-white/25">
              <svg viewBox="0 0 24 24" className="h-[24px] w-[24px]" fill="none" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path className="nl-draw" pathLength={1} d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5Z" />
                <path className="nl-draw" pathLength={1} d="m3.5 6.5 8.5 6 8.5-6" />
              </svg>
            </span>
            <span aria-hidden="true" className="nl-check absolute -bottom-1 -right-1 grid h-[22px] w-[22px] place-items-center rounded-full bg-live ring-2 ring-accent">
              <svg viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path className="nl-check-draw" pathLength={1} d="m6 12.5 4 4 8-9" />
              </svg>
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[17px] font-semibold leading-[1.3] text-white">{copy.sent.title}</p>
            <p className="mt-1.5 text-[13.5px] leading-[1.6] text-white/75">
              {copy.sent.lead} <strong className="break-all font-semibold text-white">{state.email}</strong>.{" "}
              {copy.sent.action}
            </p>
          </div>
        </div>

        <ol className="mt-6 grid grid-cols-3 gap-2.5" aria-label="Progress">
          <li className="nl-rise nl-d1">
            <span className="relative block h-[4px] overflow-hidden rounded-full bg-white/20">
              <span className="nl-bar-fill absolute inset-0 rounded-full bg-white" />
            </span>
            <span className="mt-2 block text-[11.5px] leading-[1.35] text-white/80">{done}</span>
          </li>
          <li className="nl-rise nl-d2" aria-current="step">
            <span className="relative block h-[4px] overflow-hidden rounded-full bg-white/20">
              <span className="nl-bar-flow absolute inset-y-0 left-0 w-2/5 rounded-full bg-white/80" />
            </span>
            <span className="mt-2 block text-[11.5px] font-semibold leading-[1.35] text-white">{current}</span>
          </li>
          <li className="nl-rise nl-d3">
            <span className="block h-[4px] rounded-full bg-white/20" />
            <span className="mt-2 block text-[11.5px] leading-[1.35] text-white/50">{next}</span>
          </li>
        </ol>

        <p className="nl-rise nl-d3 mt-5 text-[12px] leading-[1.55] text-white/55">
          {copy.sent.hint}{" "}
          <button
            type="button"
            onClick={() => {
              setRefocus(true);
              setState({ kind: "idle" });
            }}
            className="font-semibold text-white/80 underline underline-offset-2 hover:text-white"
          >
            {copy.sent.retry}
          </button>
        </p>
      </div>
    );
  }

  const busy = state.kind === "sending" || state.kind === "leaving";
  return (
    <form onSubmit={onSubmit} className={`mt-8 ${state.kind === "leaving" ? "nl-leave" : ""}`}>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <input
          ref={input}
          id="newsletter-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder={copy.placeholder}
          aria-describedby={state.kind === "error" ? "newsletter-error" : undefined}
          className="h-[46px] w-full rounded-[10px] bg-white/[0.14] px-4 text-[16px] sm:text-[14px] text-white ring-1 ring-white/20 outline-none placeholder:text-white/50 focus:ring-white/50 sm:max-w-[320px]"
        />
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="newsletter-company">Company</label>
          <input id="newsletter-company" name="company" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="h-[46px] shrink-0 rounded-[10px] bg-white px-6 text-[14px] font-semibold text-accent transition-transform hover:-translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? copy.sending : copy.cta}
        </button>
      </div>
      <p id="newsletter-error" role="alert" className="mt-3 min-h-[1.25em] text-[13px] text-white">
        {state.kind === "error" ? state.message : ""}
      </p>
    </form>
  );
}
