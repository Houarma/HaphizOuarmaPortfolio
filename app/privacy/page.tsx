import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What this site collects, why, where it is kept, and how to have it removed.",
  alternates: { canonical: "/privacy" },
};

const UPDATED = "26 December 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-[20px] font-bold tracking-[-0.02em]">{title}</h2>
      <div className="mt-4 space-y-4 text-[15.5px] leading-[1.7] text-ink-soft">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[760px] px-5 pb-32 pt-[42px] sm:px-8">
      <nav aria-label="Breadcrumb" className="text-[12.5px] text-grey">
        <Link href="/" className="transition-colors hover:text-ink">
          Home
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-ink-soft">Privacy</span>
      </nav>

      <header className="pt-12 sm:pt-16">
        <h1 className="text-[clamp(2.2rem,5.4vw,3.4rem)] font-bold leading-[1.06] tracking-[-0.045em]">
          Privacy
        </h1>
        <p className="mt-5 max-w-[58ch] text-[16.5px] leading-[1.6] text-grey">
          What this site collects, why, where it is kept, and how to have it removed. Last
          updated {UPDATED}.
        </p>
      </header>

      <Section title="The newsletter">
        <p>
          When you subscribe, the site sends a confirmation link to the address you entered.
          Your address is added to the list only when you click that link; if you do not, it is
          not kept.
        </p>
        <p>
          The list holds your email address and the date you confirmed. It is kept by Brevo
          (Sendinblue SAS, France), the service that sends the emails, and is used for one thing
          only: sending you this newsletter. It is never sold or shared.
        </p>
        <p>
          Every email has a link to unsubscribe in one click, which removes your address from the
          list. You can also reply to any email and ask.
        </p>
      </Section>

      <Section title="Protection against abuse">
        <p>
          To stop the form from being used to flood someone&apos;s inbox, the site counts how
          many requests come from a network address and for an email address, for at most a
          day. These counters are stored as keyed fingerprints, never as the address itself, in
          Google Firebase, and expire on their own.
        </p>
      </Section>

      <Section title="Comments">
        <p>
          Commenting on an article requires signing in with Google. The comment is stored with
          your name and profile picture as Google provides them, so they can be shown next to it.
          You can delete your own comments.
        </p>
      </Section>

      <Section title="Measurement">
        <p>
          The site uses no advertising and no audience-measurement tools, and sets no tracking
          cookies.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can ask to see, correct or delete what concerns you at any time, by writing to{" "}
          <a href={`mailto:${site.links.email}`} className="text-accent underline underline-offset-2">
            {site.links.email}
          </a>
          . You will receive an answer within a month.
        </p>
      </Section>
    </main>
  );
}
