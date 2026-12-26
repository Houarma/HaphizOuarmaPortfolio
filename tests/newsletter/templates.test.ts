import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attrUrl,
  renderConfirmEmail,
  renderWelcomeEmail,
  selectPieces,
  type Piece,
  type PostLike,
  type ResearchLike,
} from "../../lib/newsletter/templates.ts";

const SITE = "https://haphizouarma.com";

const post = (slug: string, publishedAt: string, extra: Partial<PostLike> = {}): PostLike => ({
  slug,
  title: `Title ${slug}`,
  excerpt: `Excerpt ${slug}`,
  tags: ["Econometrics"],
  publishedAt,
  readingMinutes: 9,
  ...extra,
});

const survey: ResearchLike = {
  title: "From Statistical Foundations to Trustworthy Online Experimentation",
  chip: "Survey",
  date: "Aug 2026",
  blurb: "Six months of the practitioner literature.",
  href: "https://medium.com/@ouarmahaphiz02/survey",
  emailCover: "/email/cover-survey.jpg",
};

const welcome = (pieces: Piece[], unsubscribeUrl: string | null = "https://haphizouarma.com/newsletter/unsubscribe?token=abc") =>
  renderWelcomeEmail({
    assetsUrl: `${SITE}/email`,
    siteUrl: SITE,
    browserUrl: `${SITE}/newsletter/welcome`,
    unsubscribeUrl,
    replyTo: "reply@example.com",
    pieces,
    year: 2026,
  });

test("with no article on the site, the published survey is the only piece", () => {
  const pieces = selectPieces([], [survey], SITE);
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].kicker, "Survey · Aug 2026");
  assert.equal(pieces[0].linkLabel, "Read on Medium");
  assert.equal(pieces[0].image?.src, `${SITE}/email/cover-survey.jpg`);
});

test("the site's articles come first, newest first, three at most", () => {
  const pieces = selectPieces(
    [post("old", "2027-01-05T00:00:00Z"), post("new", "2027-03-01T00:00:00Z"), post("mid", "2027-02-01T00:00:00Z")],
    [survey],
    SITE,
  );
  assert.deepEqual(pieces.map((p) => p.url), [
    `${SITE}/writing/new`,
    `${SITE}/writing/mid`,
    `${SITE}/writing/old`,
  ]);
  assert.equal(pieces[0].kicker, "Econometrics · Mar 2027 · 9 min read");
});

test("a research piece with no address is not published, so it is left out", () => {
  assert.deepEqual(selectPieces([], [{ ...survey, href: undefined }], SITE), []);
});

test("covers an email client cannot show are left out", () => {
  const pieces = selectPieces(
    [
      post("jpg", "2027-01-03T00:00:00Z", { cover: "https://storage.example.com/o/covers%2Fa.jpg?alt=media" }),
      post("webp", "2027-01-02T00:00:00Z", { cover: "https://storage.example.com/o/covers%2Fb.webp?alt=media" }),
      post("relative", "2027-01-01T00:00:00Z", { cover: "/media/c.png", coverAlt: "A chart" }),
    ],
    [],
    SITE,
  );
  assert.ok(pieces[0].image);
  assert.equal(pieces[1].image, undefined);
  assert.deepEqual(pieces[2].image, { src: `${SITE}/media/c.png`, alt: "A chart" });
});

test("text from data is escaped and a non-web link is dropped", () => {
  const mail = welcome([
    {
      title: '<script>alert("x")</script>',
      excerpt: "a & b",
      url: "javascript:alert(1)",
      kicker: "K",
      linkLabel: "Read",
    },
  ]);
  assert.ok(!mail.html.includes("<script>alert"));
  assert.ok(mail.html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"));
  assert.ok(mail.html.includes("a &amp; b"));
  assert.ok(!mail.html.includes("javascript:"));
  assert.equal(attrUrl("data:text/html,x"), "#");
});

test("the welcome email has absolute images, the pieces, and the unsubscribe link", () => {
  const mail = welcome(selectPieces([], [survey], SITE));
  assert.equal(mail.subject, "You're in — here is where to start");
  assert.ok(!/src="assets\//.test(mail.html), "no relative image left");
  for (const match of mail.html.matchAll(/<img src="([^"]+)"/g)) {
    assert.ok(match[1].startsWith("https://"), match[1]);
  }
  assert.ok(mail.html.includes("From Statistical Foundations to Trustworthy Online Experimentation"));
  assert.ok(mail.html.includes("https://haphizouarma.com/newsletter/unsubscribe?token=abc"));
  assert.ok(mail.text.includes("Unsubscribe in one click: https://haphizouarma.com/newsletter/unsubscribe?token=abc"));
});

test("the welcome email links each thing once and carries no indentation", () => {
  const mail = welcome(selectPieces([], [survey], SITE));
  const links = [...mail.html.matchAll(/<a href="([^"]+)"/g)].map((match) => match[1]);
  // View in browser, 4 rows, the piece, the topic mailto, the site, 4 footer links, unsubscribe.
  assert.equal(links.length, 13);
  assert.equal(links.filter((href) => href === survey.href).length, 1, "the piece is linked once");
  assert.ok(!/\n[ \t]+</.test(mail.html), "no indentation left");
});

test("with no piece at all, the latest-writing section is not shown", () => {
  const mail = welcome([]);
  assert.ok(!mail.html.includes("Latest writing"));
});

test("the web version belongs to no one: it has no unsubscribe link", () => {
  const mail = welcome([], null);
  assert.ok(!mail.html.includes("/newsletter/unsubscribe"));
  assert.ok(mail.html.includes("web version"));
});

test("the confirmation email shows the address and the link", () => {
  const mail = renderConfirmEmail({
    assetsUrl: `${SITE}/email`,
    confirmUrl: `${SITE}/newsletter/confirm?token=t0k3n`,
    email: "reader@example.com",
    year: 2026,
  });
  assert.equal(mail.subject, "Confirm your subscription to my notes");
  assert.ok(mail.html.includes("reader@example.com"));
  assert.ok(mail.html.includes(`href="${SITE}/newsletter/confirm?token=t0k3n"`));
  assert.ok(mail.text.includes(`${SITE}/newsletter/confirm?token=t0k3n`));
});
