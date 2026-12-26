/**
 * The newsletter's two emails, rendered at send time. Built as email clients
 * need them: tables, inline styles, 600 px, absolute image URLs with alt text.
 * The design is the validated mockup (Desktop\Horizons-project\portfolio-email).
 *
 * Every value that comes from data goes through `esc` or `attrUrl`: a title
 * holding "<script>" is text, and a link that is not http(s) is dropped.
 */

export type Piece = {
  title: string;
  excerpt: string;
  url: string;
  kicker: string;
  linkLabel: string;
  image?: { src: string; alt: string };
};

export type RenderedEmail = { subject: string; html: string; text: string };

/**
 * Drops the indentation of the markup. A newline still separates what it
 * separated, so the email renders exactly as before, only lighter: every byte
 * counts once a provider has rewritten the links for tracking.
 */
export const compact = (html: string) => html.replace(/\n[ \t]+/g, "\n");

export const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** An http(s) URL, escaped for an attribute; anything else becomes "#". */
export const attrUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? esc(url.href) : "#";
  } catch {
    return "#";
  }
};

// --- Choosing the pieces -----------------------------------------------------

export type PostLike = {
  slug: string;
  title: string;
  excerpt: string;
  cover?: string;
  coverAlt?: string;
  tags: string[];
  publishedAt: string | null;
  readingMinutes: number;
};

export type ResearchLike = {
  title: string;
  chip: string;
  date: string;
  blurb: string;
  /** Without an address, the piece is not published anywhere yet: it is left out. */
  href?: string;
  emailCover?: string;
};

const EMAIL_IMAGE = /\.(jpe?g|png|gif)$/i;

const absolute = (value: string | undefined, siteUrl: string) => {
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return `${siteUrl}${value}`;
  return /^https?:\/\//i.test(value) ? value : null;
};

/** WebP, AVIF and SVG do not show everywhere (Outlook): such covers are left out. */
const emailImage = (value: string | undefined, siteUrl: string) => {
  const src = absolute(value, siteUrl);
  if (!src) return null;
  try {
    return EMAIL_IMAGE.test(decodeURIComponent(new URL(src).pathname)) ? src : null;
  } catch {
    return null;
  }
};

const monthYear = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
};

/**
 * Published pieces only, newest first, three at most: the site's articles,
 * then the research published elsewhere (the Medium survey) to fill in.
 */
export function selectPieces(
  posts: PostLike[],
  research: ResearchLike[],
  siteUrl: string,
  max = 3,
): Piece[] {
  const fromPosts = [...posts]
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .map((post): Piece => {
      const image = emailImage(post.cover, siteUrl);
      return {
        title: post.title,
        excerpt: post.excerpt,
        url: `${siteUrl}/writing/${encodeURIComponent(post.slug)}`,
        kicker: [post.tags[0], monthYear(post.publishedAt), `${post.readingMinutes} min read`]
          .filter(Boolean)
          .join(" · "),
        linkLabel: "Read the article",
        ...(image ? { image: { src: image, alt: post.coverAlt || post.title } } : {}),
      };
    });

  const fromResearch = research.flatMap((item): Piece[] => {
    if (!item.href) return [];
    const image = emailImage(item.emailCover, siteUrl);
    let host = "";
    try {
      host = new URL(item.href).hostname;
    } catch {
      return [];
    }
    return [{
      title: item.title,
      excerpt: item.blurb,
      url: item.href,
      kicker: [item.chip, item.date].filter(Boolean).join(" · "),
      linkLabel: host.endsWith("medium.com") ? "Read on Medium" : "Read the piece",
      ...(image ? { image: { src: image, alt: item.title } } : {}),
    }];
  });

  return [...fromPosts, ...fromResearch].slice(0, max);
}

// --- Shared pieces of markup -------------------------------------------------

const F = "font-family:'Plus Jakarta Sans','Segoe UI',Helvetica,Arial,sans-serif";
const M = "font-family:'JetBrains Mono',Consolas,'Courier New',monospace";
const SITE_NAME = "Haphiz Ouarma";
const ROLE = "AI &amp; Data Engineer · Founder of Horizon's";

const head = (title: string, assets: string, darkBandStop: number) => `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<style>
  @font-face { font-family: 'Plus Jakarta Sans'; font-style: normal; font-weight: 200 800;
    src: url('${assets}/plus-jakarta-sans-latin.woff2') format('woff2'); }
  @font-face { font-family: 'JetBrains Mono'; font-style: normal; font-weight: 100 800;
    src: url('${assets}/jetbrains-mono-latin.woff2') format('woff2'); }
  body { margin: 0; padding: 0; width: 100% !important; -webkit-text-size-adjust: 100%; }
  table { border-collapse: collapse; }
  img { border: 0; outline: none; text-decoration: none; display: block; }
  a { text-decoration: none; }
  @media (max-width: 620px) {
    .wrap { width: 100% !important; border-radius: 0 !important; }
    .outer { padding: 0 !important; }
    .px { padding-left: 16px !important; padding-right: 16px !important; }
    .stack { display: block !important; width: 100% !important; box-sizing: border-box; }
    .hero-title { font-size: 29px !important; line-height: 34px !important; }
    .h1 { font-size: 21px !important; line-height: 28px !important; }
    .h2 { font-size: 20px !important; line-height: 26px !important; }
    .nb-note { display: block !important; padding: 0 !important; }
    .founder-text { padding: 22px 20px 6px 20px !important; }
    .founder-photo { text-align: center !important; }
    .founder-photo img { margin: 0 auto !important; width: 200px !important; height: auto !important; }
    .contact { display: block !important; padding: 0 0 8px 0 !important; }
  }
  @media (prefers-color-scheme: dark) {
    .bg-page { background: #0b0b0b !important; }
    .bg-card { background: #141414 !important; }
    .bg-panel { background: #1c1c1e !important; }
    .bg-row { background: #141414 !important; border-color: #2a2a2c !important; }
    .t-ink { color: #f2f3f5 !important; }
    .t-soft { color: #b3b8c2 !important; }
    .t-link { color: #8fb0ff !important; }
    .bd { border-color: #2a2a2c !important; }
    .band { background-image: linear-gradient(180deg,#2a4fd6 0,#2a4fd6 ${darkBandStop}px,#141414 ${darkBandStop}px,#141414 100%) !important; }
  }
</style>
</head>`;

const preheader = (text: string) => `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#eef0f3;opacity:0">
  ${esc(text)}
  ${"&#847;&zwnj;&nbsp;".repeat(12)}
</div>`;

const band = (assets: string, bandStop: number, right: string) => `<tr><td class="px band" style="padding:20px 20px 0 20px;background-color:#2a4fd6;background-image:linear-gradient(180deg,rgba(42,79,214,0) 0,rgba(42,79,214,0) ${bandStop}px,#ffffff ${bandStop}px,#ffffff 100%),linear-gradient(115deg,#2a4fd6 0%,#2a4fd6 58%,#3359de 58%,#3359de 70%,#2a4fd6 70%,#2a4fd6 78%,#3359de 78%,#3359de 90%,#2a4fd6 90%)">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td valign="middle" style="padding:0 4px">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td valign="middle"><img src="${assets}/mark.png" width="34" height="34" alt="" style="width:34px;height:34px;border-radius:9px"></td>
            <td valign="middle" style="padding-left:10px;${F};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;letter-spacing:-0.2px">${SITE_NAME}</td>
          </tr></table>
        </td>
        <td align="right" valign="middle" style="padding:0 4px;${F};font-size:12.5px;font-weight:500">${right}</td>
      </tr>
    </table>`;

const pill = (dot: string, label: string) =>
  `<span style="display:inline-block;background:#18203a;border:1px solid #2a3557;border-radius:999px;padding:6px 12px 6px 10px;${F};font-size:12px;line-height:14px;font-weight:600;color:#ffffff"><span style="color:${dot};font-size:10px">&#9679;</span>&nbsp; ${label}</span>`;

const kicker = (label: string) =>
  `<span style="color:#2a4fd6;font-size:11px">&#9632;</span>&nbsp; ${label}`;

const chip = (label: string, dark = false) =>
  dark
    ? `<span style="display:inline-block;margin:0 6px 6px 0;background:#18203a;border:1px solid #2a3557;border-radius:999px;padding:5px 11px;font-size:11.5px;line-height:14px;font-weight:500;color:#ffffff">${label}</span>`
    : `<span class="bg-row t-ink" style="display:inline-block;margin:0 6px 6px 0;background:#ffffff;border:1px solid #e3e6ee;border-radius:999px;padding:5px 11px;font-size:12px;line-height:14px;font-weight:500;color:#2c2c2c">${label}</span>`;

const wrapOpen = (pageBg = "#eef0f3") => `<table role="presentation" class="bg-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${pageBg}">
<tr><td class="outer" align="center" style="padding:28px 12px">
<table role="presentation" class="wrap bg-card" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden">`;

const wrapClose = `</table>
</td></tr>
</table>`;

// --- Welcome -------------------------------------------------------------------

export type WelcomeParams = {
  assetsUrl: string;
  siteUrl: string;
  browserUrl: string;
  /** Null in the web version, which belongs to no one. */
  unsubscribeUrl: string | null;
  replyTo: string;
  pieces: Piece[];
  year: number;
};

const WELCOME_SUBJECT = "You're in — here is where to start";
const WELCOME_PREHEADER =
  "AI, inference, econometrics and machine learning — the method, not just the result.";
const FOUNDER_NOTE =
  "Every model I train and every analysis I build starts with the same question: what can the data really tell us? Here I share how I answer it — statistical inference, econometrics, machine learning and deep learning, step by step. Thank you for reading along.";

const RECEIVE = [
  ["article", "/writing", "In-depth articles", "One question, worked through with data, code and maths"],
  ["model", "/writing", "Model breakdowns", "Machine learning and deep learning, from the equation to the code"],
  ["analysis", "/writing", "Analysis walkthroughs", "How an analysis is built: data, method, inference, decision"],
  ["book", "/", "A short reading list", "The papers and books behind each piece"],
] as const;

const TOPICS = [
  ["ai", "Artificial intelligence", "Models that learn from data, and the systems built around them.", ["Machine learning", "Deep learning", "AI systems"]],
  ["inference", "Statistics and causal inference", "What the data can prove, and how sure we can be.", ["Statistical inference", "Econometrics", "A/B testing"]],
  ["build", "Building analyses", "From raw data to a decision you can defend.", ["Data analysis", "Optimisation", "Computer science"]],
] as const;

const STEPS = [
  ["01", "The question", "A problem worth measuring, stated precisely"],
  ["02", "The data", "Collected, cleaned and understood before any model"],
  ["03", "The method", "Inference, econometrics or a model, chosen and justified"],
  ["04", "The verdict", "What the result shows, and what it does not"],
] as const;

const CTA_TOPICS = ["AI", "Inference", "Econometrics", "Machine learning", "Deep learning"];

const nb = (label: string, value: string, valueStyle = "color:#ffffff") => `<tr>
                <td width="88" valign="top" style="width:88px;${M};font-size:12.5px;line-height:21px;color:#7d8bab">${label}</td>
                <td valign="top" style="${M};font-size:12.5px;line-height:21px;${valueStyle}">${value}</td>
              </tr>`;

const receiveRow = (assets: string, siteUrl: string, [icon, path, title, text]: (typeof RECEIVE)[number]) => {
  const href = attrUrl(`${siteUrl}${path}`);
  return `<table role="presentation" class="bg-row" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#ffffff;border:1px solid #eceef2;border-radius:14px;margin-bottom:8px">
          <tr>
            <td width="36" valign="middle" style="padding:12px 0 12px 12px;width:36px"><img src="${assets}/icons/${icon}.png" width="24" height="24" alt="" style="width:24px;height:24px;margin:0 6px"></td>
            <td valign="middle" style="padding:12px 10px">
              <div class="t-ink" style="font-size:14px;line-height:19px;font-weight:600;color:#0b0b0b">${title}</div>
              <div class="t-soft" style="font-size:12.5px;line-height:18px;color:#6b6f76">${text}</div>
            </td>
            <td width="30" align="right" valign="middle" style="padding:12px 12px 12px 0;width:30px"><a href="${href}" class="bd" style="display:block;width:28px;height:28px;border:1px solid #e3e5ea;border-radius:14px"><img src="${assets}/icons/arrow-up-right.png" width="16" height="16" alt="Open" style="width:16px;height:16px;margin:6px"></a></td>
          </tr>
        </table>`;
};

const topicCard = (assets: string, [icon, title, text, chips]: (typeof TOPICS)[number], last: boolean) => `<table role="presentation" class="bg-row" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background-color:#ffffff;background-image:linear-gradient(180deg,#ffffff 0%,#f7f8fa 100%);border:1px solid #eceef2;border-radius:16px${last ? "" : ";margin-bottom:10px"}">
      <tr>
        <td width="48" valign="top" style="padding:16px 0 16px 16px;width:48px">
          <div class="bd" style="width:44px;height:44px;border-radius:12px;background:#ffffff;border:1px solid #e6e9f2;box-shadow:0 2px 6px rgba(16,24,40,.06)"><img src="${assets}/icons/${icon}.png" width="24" height="24" alt="" style="width:24px;height:24px;margin:10px"></div>
        </td>
        <td valign="top" style="padding:16px 16px 14px 14px;${F}">
          <div class="t-ink" style="font-size:15px;line-height:20px;font-weight:600;color:#0b0b0b">${title}</div>
          <div class="t-soft" style="margin-top:2px;font-size:13px;line-height:19px;color:#6b6f76">${text}</div>
          <div style="margin-top:10px;font-size:0;line-height:0">${chips.map((c) => chip(c)).join("")}</div>
        </td>
      </tr>
    </table>`;

const step = ([n, title, text]: (typeof STEPS)[number]) => `<td class="bg-row" width="50%" valign="top" style="background:#ffffff;border:1px solid #eceef2;border-radius:14px;padding:16px;${F}">
              <div class="t-link" style="${M};font-size:12px;line-height:14px;font-weight:600;color:#2a4fd6">${n}</div>
              <div class="t-ink" style="margin-top:14px;font-size:14.5px;line-height:19px;font-weight:600;color:#0b0b0b">${title}</div>
              <div class="t-soft" style="margin-top:3px;font-size:12.5px;line-height:18px;color:#6b6f76">${text}</div>
            </td>`;

const pieceCard = (assets: string, piece: Piece, first: boolean) => {
  const href = attrUrl(piece.url);
  const image = piece.image
    ? `<tr><td style="padding:0"><img src="${attrUrl(piece.image.src)}" width="558" alt="${esc(piece.image.alt)}" style="width:100%;max-width:558px;height:auto;border-radius:18px 18px 0 0"></td></tr>`
    : "";
  return `<table role="presentation" class="bd" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:1px solid #eceef2;border-radius:18px;overflow:hidden${first ? "" : ";margin-top:12px"}">
      ${image}
      <tr><td style="padding:18px 20px 20px 20px;${F}">
        <div class="t-link" style="${M};font-size:11px;line-height:14px;font-weight:500;color:#2a4fd6;letter-spacing:0.5px;text-transform:uppercase">${esc(piece.kicker)}</div>
        <div class="t-ink" style="margin-top:8px;font-size:18px;line-height:24px;font-weight:600;color:#0b0b0b;letter-spacing:-0.3px">${esc(piece.title)}</div>
        <div class="t-soft" style="margin-top:8px;font-size:13.5px;line-height:21px;color:#6b6f76">${esc(piece.excerpt)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px"><tr>
          <td valign="middle" style="${F};font-size:13.5px;line-height:20px;font-weight:600"><a href="${href}" class="t-link" style="color:#2a4fd6">${esc(piece.linkLabel)}</a></td>
          <td valign="middle" style="padding-left:6px"><img src="${assets}/icons/arrow-right.png" width="20" height="20" alt="" style="width:20px;height:20px"></td>
        </tr></table>
      </td></tr>
    </table>`;
};

export function renderWelcomeEmail(params: WelcomeParams): RenderedEmail {
  const assets = attrUrl(params.assetsUrl).replace(/\/$/, "");
  const site = params.siteUrl.replace(/\/$/, "");
  const topicMail = `mailto:${params.replyTo}?subject=${encodeURIComponent("A topic for your notes")}`;
  const unsubscribe = params.unsubscribeUrl
    ? `You are receiving this email because you subscribed at haphizouarma.com. <a href="${attrUrl(params.unsubscribeUrl)}" class="t-soft" style="color:#5b6068;text-decoration:underline">Unsubscribe in one click</a>.`
    : "You are reading the web version of the welcome email. To unsubscribe, use the link in the email you received.";

  const latest = params.pieces.length
    ? `<tr><td class="px" style="padding:36px 32px 0 32px;${F}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td class="t-ink" style="${F};font-size:13px;line-height:16px;font-weight:500;color:#0b0b0b">${kicker("Latest writing")}</td>
      <td class="t-ink" align="right" style="${F};font-size:13px;line-height:16px;font-weight:600;color:#0b0b0b">${params.year}</td>
    </tr></table>
  </td></tr>
  <tr><td class="px" style="padding:14px 20px 0 20px">
    ${params.pieces.map((piece, i) => pieceCard(assets, piece, i === 0)).join("\n    ")}
  </td></tr>`
    : "";

  const html = `${head(WELCOME_SUBJECT, assets, 150)}
<body class="bg-page" style="margin:0;padding:0;background:#eef0f3">
${preheader(WELCOME_PREHEADER)}
${wrapOpen()}

  ${band(assets, 150, `<a href="${attrUrl(params.browserUrl)}" style="color:#e4e9fb;text-decoration:underline">View in browser</a>`)}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;background-color:#0b0f1f;background-image:linear-gradient(150deg,#0b0f1f 0%,#0e1838 60%,#16307a 100%);border-radius:20px">
      <tr><td style="padding:20px 22px 26px 22px">
        ${pill("#22c55e", "You're subscribed")}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;background:#0e1530;border:1px solid #243056;border-radius:14px">
          <tr><td style="padding:10px 14px;border-bottom:1px solid #243056;${M};font-size:11px;line-height:14px;color:#7d8bab">
            <span style="color:#34416a">&#9679; &#9679; &#9679;</span>&nbsp;&nbsp; analysis.py
          </td></tr>
          <tr><td style="padding:12px 14px 14px 14px;${M};font-size:12.5px;line-height:21px;color:#e8ecf6">
            <div><span style="color:#6f8fff">&gt;&gt;&gt;</span> fit(<span style="color:#9fd4a8">"conversion ~ treatment + controls"</span>)</div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:4px">
              ${nb("estimate", `+4.1 pts <span class="nb-note" style="color:#7d8bab;padding-left:10px">CI95 [0.6, 7.6]</span>`)}
              ${nb("p-value", "0.021")}
              ${nb("method", "OLS · robust SE")}
              ${nb("verdict", "effect detected &#10003;", "color:#22c55e;font-weight:600")}
            </table>
          </td></tr>
        </table>
        <div class="hero-title" style="margin-top:22px;${F};font-size:36px;line-height:41px;font-weight:600;color:#ffffff;letter-spacing:-1px">From the question<br>to the proof.</div>
        <div style="margin-top:8px;${F};font-size:13.5px;line-height:20px;color:#b9c3dd">AI, statistical inference, econometrics, machine learning and deep learning, built step by step.</div>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:30px 32px 4px 32px;${F}">
    <div class="h1 t-ink" style="font-size:23px;line-height:30px;font-weight:600;color:#0b0b0b;letter-spacing:-0.4px">Welcome aboard — here, the method is shown, not just the result.</div>
    <div class="t-ink" style="margin-top:20px;font-size:14.5px;line-height:22px;font-weight:600;color:#0b0b0b">Hi there,</div>
    <div class="t-soft" style="margin-top:6px;font-size:14.5px;line-height:24px;color:#5b6068">Thank you for subscribing. Once or twice a month, I share one piece of work: a model, an analysis or an experiment, built step by step. You will see the question, the data, the method — inference, econometrics or machine learning — what the result shows, and what it does not. Leaving takes one click.</div>
  </td></tr>

  <tr><td class="px" style="padding:24px 20px 0 20px">
    <table role="presentation" class="bg-panel" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#f5f6f8;border-radius:18px">
      <tr><td style="padding:18px 14px 8px 14px;${F}">
        <div class="t-ink" style="padding:0 4px 12px 4px;font-size:14px;line-height:18px;font-weight:600;color:#0b0b0b">What you'll receive:</div>
        ${RECEIVE.map((row) => receiveRow(assets, site, row)).join("\n        ")}
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:34px 32px 0 32px;${F}">
    <div class="t-ink" style="font-size:13px;line-height:16px;font-weight:500;color:#0b0b0b">${kicker("The topics")}</div>
    <div class="h2 t-ink" style="margin-top:8px;font-size:22px;line-height:28px;font-weight:600;color:#0b0b0b;letter-spacing:-0.4px">What I write about</div>
  </td></tr>
  <tr><td class="px" style="padding:14px 20px 0 20px">
    ${TOPICS.map((topic, i) => topicCard(assets, topic, i === TOPICS.length - 1)).join("\n    ")}
  </td></tr>

  ${latest}

  <tr><td class="px" style="padding:30px 20px 0 20px">
    <table role="presentation" class="bg-panel" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#f5f6f8;border-radius:18px">
      <tr><td align="center" style="padding:26px 20px 6px 20px;${F}">
        <div class="t-ink" style="font-size:13px;line-height:16px;font-weight:500;color:#0b0b0b">${kicker("How every piece is built")}</div>
        <div class="h2 t-ink" style="margin-top:8px;font-size:20px;line-height:26px;font-weight:600;color:#0b0b0b;letter-spacing:-0.3px">Four steps, the same in every article</div>
      </td></tr>
      <tr><td style="padding:10px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:8px">
          <tr>
            ${step(STEPS[0])}
            ${step(STEPS[1])}
          </tr>
          <tr>
            ${step(STEPS[2])}
            ${step(STEPS[3])}
          </tr>
        </table>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:20px 20px 0 20px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background-color:#0b0f1f;background-image:linear-gradient(120deg,#0b0f1f 0%,#0e1838 55%,#2a4fd6 135%);border-radius:20px">
      <tr><td style="padding:22px 22px 24px 22px;${F}">
        <div style="font-size:0;line-height:0">${CTA_TOPICS.map((c) => chip(c, true)).join("")}</div>
        <div class="h2" style="margin-top:12px;font-size:22px;line-height:28px;font-weight:600;color:#ffffff;letter-spacing:-0.4px">What should I write about next?</div>
        <div style="margin-top:8px;font-size:13.5px;line-height:21px;color:#b9c3dd">Reply with the question you are stuck on, in a model, an analysis or an experiment. The best ones become articles.</div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px"><tr><td style="background:#2a4fd6;border-radius:999px">
          <a href="${esc(topicMail)}" style="display:inline-block;padding:11px 18px 11px 20px;${F};font-size:14px;line-height:18px;font-weight:600;color:#ffffff">Suggest a topic&nbsp;&nbsp;<img src="${assets}/icons/arrow-right-white.png" width="18" height="18" alt="" style="display:inline-block;width:18px;height:18px;vertical-align:-4px"></a>
        </td></tr></table>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:20px 20px 32px 20px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background-color:#0b0b0b;background-image:linear-gradient(160deg,#0b0b0b 0%,#0b0b0b 45%,#101c3d 100%);border-radius:20px;overflow:hidden">
      <tr>
        <td class="stack founder-text" width="330" valign="top" style="width:330px;padding:24px 6px 24px 24px;${F}">
          <span style="display:inline-block;background:#1b1f29;border:1px solid #2b3140;border-radius:999px;padding:6px 12px 6px 10px;font-size:12px;line-height:14px;font-weight:600;color:#ffffff"><span style="color:#22c55e;font-size:10px">&#9679;</span>&nbsp; A note from Haphiz</span>
          <div style="margin-top:18px;font-size:15.5px;line-height:25px;font-weight:500;color:#eef1f7">&ldquo;${esc(FOUNDER_NOTE)}&rdquo;</div>
          <div style="margin-top:20px;font-size:14px;line-height:18px;font-weight:600;color:#ffffff">${SITE_NAME}</div>
          <div style="font-size:12px;line-height:17px;color:#9aa6c2">${ROLE}</div>
        </td>
        <td class="stack founder-photo" width="230" align="right" valign="bottom" style="width:230px;padding:18px 0 0 0;vertical-align:bottom">
          <img src="${assets}/portrait.png" width="220" height="245" alt="Haphiz Ouarma, arms crossed, in a Horizon's polo" style="width:220px;height:245px;margin-left:auto">
        </td>
      </tr>
    </table>
  </td></tr>

  <tr><td class="bg-panel px" style="background:#f5f6f8;padding:26px 32px 28px 32px;${F}">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle"><img src="${assets}/mark.png" width="26" height="26" alt="" style="width:26px;height:26px;border-radius:7px"></td>
      <td valign="middle" class="t-ink" style="padding-left:9px;font-size:15px;line-height:20px;font-weight:600;color:#0b0b0b">${SITE_NAME}</td>
    </tr></table>
    <div class="t-soft" style="margin-top:8px;font-size:12.5px;line-height:18px;color:#5b6068">${ROLE}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px"><tr>
      <td class="contact" valign="middle" style="padding-right:20px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td valign="middle"><img src="${assets}/icons/globe.png" width="16" height="16" alt="" style="width:16px;height:16px"></td>
          <td valign="middle" style="padding-left:7px;font-size:12.5px;line-height:18px"><a href="${attrUrl(`${site}/`)}" class="t-ink" style="color:#0b0b0b">haphizouarma.com</a></td>
        </tr></table>
      </td>
      <td class="contact" valign="middle">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td valign="middle"><img src="${assets}/icons/mail.png" width="16" height="16" alt="" style="width:16px;height:16px"></td>
          <td valign="middle" class="t-ink" style="padding-left:7px;font-size:12.5px;line-height:18px;color:#0b0b0b">Reply to this email — I read every answer</td>
        </tr></table>
      </td>
    </tr></table>
    <div style="margin-top:14px;font-size:12.5px;line-height:18px;font-weight:600">
      <a href="${attrUrl(`${site}/writing`)}" class="t-ink" style="color:#0b0b0b;padding-right:14px">Writing</a>
      <a href="https://www.linkedin.com/in/haphiz-ouarma-882670301/" class="t-ink" style="color:#0b0b0b;padding-right:14px">LinkedIn</a>
      <a href="https://github.com/Houarma" class="t-ink" style="color:#0b0b0b;padding-right:14px">GitHub</a>
      <a href="${attrUrl(`${site}/privacy`)}" class="t-ink" style="color:#0b0b0b">Privacy</a>
    </div>
    <div class="bd" style="margin-top:18px;padding-top:14px;border-top:1px solid #e3e5ea">
      <div class="t-soft" style="font-size:11.5px;line-height:18px;color:#6b6f76">${unsubscribe}</div>
      <div class="t-soft" style="margin-top:4px;font-size:11.5px;line-height:16px;color:#6b6f76">© ${params.year} ${SITE_NAME}</div>
    </div>
  </td></tr>

${wrapClose}
</body>
</html>
`;

  const text = [
    "You're subscribed.",
    "",
    "Welcome aboard — here, the method is shown, not just the result.",
    "",
    "Hi there,",
    "Thank you for subscribing. Once or twice a month, I share one piece of work: a model, an analysis or an experiment, built step by step. You will see the question, the data, the method — inference, econometrics or machine learning — what the result shows, and what it does not.",
    "",
    "What you'll receive:",
    ...RECEIVE.map(([, , title, line]) => `- ${title}: ${line}`),
    "",
    "What I write about:",
    ...TOPICS.map(([, title, , chips]) => `- ${title}: ${chips.join(", ")}`),
    ...(params.pieces.length
      ? ["", "Latest writing:", ...params.pieces.map((piece) => `- ${piece.title}\n  ${piece.url}`)]
      : []),
    "",
    "What should I write about next? Reply to this email with the question you are stuck on.",
    "",
    `"${FOUNDER_NOTE}"`,
    `${SITE_NAME} — AI & Data Engineer, Founder of Horizon's`,
    `${site}/`,
    "",
    params.unsubscribeUrl ? `Unsubscribe in one click: ${params.unsubscribeUrl}` : "",
  ].join("\n");

  return { subject: WELCOME_SUBJECT, html: compact(html), text };
}

// --- Confirmation ------------------------------------------------------------

export type ConfirmParams = {
  assetsUrl: string;
  confirmUrl: string;
  email: string;
  year: number;
};

const CONFIRM_SUBJECT = "Confirm your subscription to my notes";

export function renderConfirmEmail(params: ConfirmParams): RenderedEmail {
  const assets = attrUrl(params.assetsUrl).replace(/\/$/, "");
  const link = attrUrl(params.confirmUrl);

  const html = `${head(CONFIRM_SUBJECT, assets, 130)}
<body class="bg-page" style="margin:0;padding:0;background:#eef0f3">
${preheader("One click and you're in. If you did not ask for this, ignore this email.")}
${wrapOpen()}

  ${band(assets, 130, "")}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;background-color:#0b0f1f;background-image:linear-gradient(150deg,#0b0f1f 0%,#0e1838 60%,#16307a 100%);border-radius:20px">
      <tr><td style="padding:20px 22px 26px 22px;${F}">
        ${pill("#f5b83d", "One last step")}
        <div class="hero-title" style="margin-top:22px;font-size:36px;line-height:41px;font-weight:600;color:#ffffff;letter-spacing:-1px">Confirm,<br>and you're in.</div>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:30px 32px 0 32px;${F}">
    <div class="t-ink" style="font-size:14.5px;line-height:22px;font-weight:600;color:#0b0b0b">Hi there,</div>
    <div class="t-soft" style="margin-top:6px;font-size:14.5px;line-height:24px;color:#5b6068">Someone — hopefully you — asked to receive my notes on AI, statistical inference, econometrics and machine learning at <strong class="t-ink" style="font-weight:600;color:#0b0b0b">${esc(params.email)}</strong>. Confirm with the button below; until then, nothing is sent to this address.</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px"><tr><td style="background:#2a4fd6;border-radius:999px">
      <a href="${link}" style="display:inline-block;padding:12px 20px 12px 18px;${F};font-size:14.5px;line-height:18px;font-weight:600;color:#ffffff"><img src="${assets}/icons/check-white.png" width="18" height="18" alt="" style="display:inline-block;width:18px;height:18px;vertical-align:-4px">&nbsp;&nbsp;Confirm my subscription</a>
    </td></tr></table>
  </td></tr>

  <tr><td class="px" style="padding:26px 20px 30px 20px">
    <table role="presentation" class="bg-panel" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#f5f6f8;border-radius:16px">
      <tr><td style="padding:16px 18px;${F};font-size:13px;line-height:20px">
        <div class="t-ink" style="font-weight:600;color:#0b0b0b">The link works for 7 days.</div>
        <div class="t-soft" style="color:#5b6068">If you did not ask for this, ignore this email: the address will not be added to any list.</div>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="bg-panel px" style="background:#f5f6f8;padding:22px 32px 24px 32px;${F}">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle"><img src="${assets}/mark.png" width="24" height="24" alt="" style="width:24px;height:24px;border-radius:6px"></td>
      <td valign="middle" class="t-ink" style="padding-left:8px;font-size:14px;line-height:18px;font-weight:600;color:#0b0b0b">${SITE_NAME}</td>
    </tr></table>
    <div class="t-soft" style="margin-top:12px;font-size:11.5px;line-height:18px;color:#6b6f76">You received this email because this address was entered at haphizouarma.com.</div>
    <div class="t-soft" style="margin-top:4px;font-size:11.5px;line-height:16px;color:#6b6f76">© ${params.year} ${SITE_NAME}</div>
  </td></tr>

${wrapClose}
</body>
</html>
`;

  const text = [
    "Confirm, and you're in.",
    "",
    "Hi there,",
    `Someone — hopefully you — asked to receive my notes on AI, statistical inference, econometrics and machine learning at ${params.email}. Confirm with the link below; until then, nothing is sent to this address.`,
    "",
    `Confirm my subscription: ${params.confirmUrl}`,
    "",
    "The link works for 7 days. If you did not ask for this, ignore this email: the address will not be added to any list.",
    "",
    SITE_NAME,
  ].join("\n");

  return { subject: CONFIRM_SUBJECT, html: compact(html), text };
}
