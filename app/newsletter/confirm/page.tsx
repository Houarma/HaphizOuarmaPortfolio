import type { Metadata } from "next";
import LinkAction from "@/components/newsletter/LinkAction";

// The token stays out of search engines and out of Referer headers.
export const metadata: Metadata = {
  title: "Confirm your subscription",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <main className="mx-auto w-full max-w-[640px] px-5 pb-32 pt-24 sm:px-8 sm:pt-32">
      <LinkAction kind="confirm" token={typeof token === "string" ? token : ""} />
    </main>
  );
}
