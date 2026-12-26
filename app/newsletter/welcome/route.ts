import { welcomeForBrowser } from "@/lib/newsletter/server";

// The "View in browser" version: the latest pieces, at most an hour old.
export const revalidate = 3600;

export async function GET() {
  const mail = await welcomeForBrowser();
  return new Response(mail.html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600",
      "x-robots-tag": "noindex",
    },
  });
}
