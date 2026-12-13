/* Website score: fetch a visitor's homepage and report what looks dated or weak.
   Pure functions (target, analyze) are exported for tests. The report only ever
   contains Feedwork's own fixed sentences plus the host name and a copyright year,
   never text copied from the scanned site. */

const OLD_BUILDERS = {
  godaddy: ["go daddy website builder", "godaddy website builder", "wsimg.com", "starfield technologies"],
  weebly: ["weebly", "editmysite.com"],
  homestead: ["homestead.com", "homesteadcloud"],
  yola: ["yola.com", "yolasite"],
  webs: ["//webs.com", ".webs.com", "freewebs.com"],
  frontpage: ["microsoft frontpage", "frontpage.editor"],
};

const FETCH_MS = 8000;
const RETRY_MS = 15000;

/* Request forms that are drawn by a script after the page loads. The raw page has no <form>
   tag for these, so their loader is treated as a form being present. */
const FORM_TOOLS = [
  "hsforms.net", "hs-form", "hbspt.forms", "jotform.com", "typeform.com", "wpforms", "gform_wrapper", "gravityforms",
  "formstack.com", "elementor-form", "wpcf7", "contact-form-7", "wufoo.com", "ninja-forms", "frm_forms", "formidable",
  "docs.google.com/forms", "cognitoforms.com", "paperform.co", "tally.so", "fluentform",
];
const PAGE_MAX = 1_000_000;
const MAX_HOPS = 3;
const UA = "FeedworkScoreBot/1.0 (+https://feedworkstudio.com/score)";

/* A public web address we are willing to fetch, or null. Workers cannot reach private
   networks, but names that only mean "inside someone's network" are refused anyway. */
export function target(input) {
  let raw = typeof input === "string" ? input.trim() : "";
  if (!raw || raw.length > 200) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || host.length > 120) return null;
  if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return null;
  if (/(^|\.)(localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/.test(host)) return null;
  if (!/^[a-z0-9.-]+$/.test(host) || host.includes("..")) return null;
  u.hash = "";
  return u;
}

async function readCapped(res) {
  const reader = res.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    parts.push(value);
    if (size >= PAGE_MAX) {
      await reader.cancel();
      break;
    }
  }
  const all = new Uint8Array(Math.min(size, PAGE_MAX));
  let at = 0;
  for (const p of parts) {
    const room = all.length - at;
    if (room <= 0) break;
    all.set(p.length > room ? p.subarray(0, room) : p, at);
    at += Math.min(p.length, room);
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(all);
}

/* { ok, html, finalUrl } or { ok:false, why }. A slow or briefly failing server gets one more,
   more patient try before the visitor is told their site could not be read. */
export async function fetchHome(start, doFetch = fetch) {
  const first = await fetchOnce(start, doFetch, FETCH_MS);
  if (first.ok || !(first.why === "unreachable" || /^status (429|5\d\d)$/.test(first.why))) return first;
  const second = await fetchOnce(start, doFetch, RETRY_MS);
  return second.ok ? second : first;
}

async function fetchOnce(start, doFetch, ms) {
  let url = start;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    let res;
    try {
      res = await doFetch(url.href, {
        redirect: "manual",
        signal: AbortSignal.timeout(ms),
        headers: { "user-agent": UA, accept: "text/html,*/*;q=0.8" },
      });
    } catch {
      return { ok: false, why: "unreachable" };
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      let next = null;
      try {
        next = loc ? target(new URL(loc, url).href) : null;
      } catch {
        next = null;
      }
      if (!next) return { ok: false, why: "redirect" };
      url = next;
      continue;
    }
    if (res.status >= 400) return { ok: false, why: `status ${res.status}` };
    const type = (res.headers.get("content-type") || "").toLowerCase();
    if (type && !type.includes("html")) return { ok: false, why: "not a web page" };
    /* can the visitor's browser show this page inside our phone frame? */
    const xfo = (res.headers.get("x-frame-options") || "").toLowerCase();
    const csp = (res.headers.get("content-security-policy") || "").toLowerCase();
    const frame = url.protocol === "https:" && !xfo && !csp.includes("frame-ancestors");
    return { ok: true, html: await readCapped(res), finalUrl: url, frame };
  }
  return { ok: false, why: "redirect" };
}

function has(lower, needles) {
  return needles.some((n) => lower.includes(n));
}

function visibleWords(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

/* "" when the page can be scored, or why it cannot: "blocked" when the server answered with a
   bot check instead of the site, "shell" when the page is an empty frame that a script fills in
   later. Scoring either would grade something the visitor's customers never see, so both go to
   a hand review instead of getting a wrong score. */
export function unreadable(html) {
  const lower = html.toLowerCase();
  const title = (lower.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] || "").trim();
  const words = visibleWords(html);
  if (/^(just a moment|attention required|access denied|403 forbidden|are you a robot|pardon our interruption|security check|verifying you are human)/.test(title)) return "blocked";
  if (words < 120 && /cf-chl-|challenge-platform|px-captcha|_incapsula_resource|sucuri website firewall/.test(lower)) return "blocked";
  if (words < 80) {
    const app = /id=["'](root|app|__next|__nuxt|svelte)["']|ng-version=|data-reactroot|__next_data__|window\.__nuxt__/.test(lower);
    const asks = /(enable|requires?|need) javascript|javascript (is )?(required|disabled)/.test(lower.replace(/<script[\s\S]*?<\/script>/g, " "));
    const scripts = (lower.match(/<script\b/g) || []).length;
    const pictures = (lower.match(/<(img|table)\b/g) || []).length;
    if (app || asks || (scripts >= 5 && pictures === 0)) return "shell";
  }
  return "";
}

/* Is there a clear way to reach out on the first screen? Judged on the visible words a visitor
   sees first, and on early contact links. Lenient on purpose: this only fails when nothing is there. */
const ASK = /(quote|estimate|contact|call (?:us|now|today)|get started|book (?:now|a|an|online)|schedule|request|get in touch|free consult|order now|shop now|buy now)/i;
function topAsk(html) {
  const body = html.slice(Math.max(0, html.search(/<body\b/i)));
  const clean = body.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  const firstWords = clean.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).slice(0, 300).join(" ");
  if (ASK.test(firstWords)) return true;
  const early = clean.slice(0, Math.floor(clean.length * 0.4));
  return /href=["'](?:tel:|mailto:)/i.test(early) || /<a\b[^>]*href=["'][^"']*(?:contact|quote|estimate|book|schedule)/i.test(early);
}

function visibleText(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
}
const UNFINISHED = /(site is under construction|website is under construction|page is under construction|(?:web)?site coming soon|lorem ipsum dolor|this is a sample page|just another wordpress site)/i;
const STATES = "AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY";
const PLACE = new RegExp(`\\b(?:${STATES})\\s+\\d{5}\\b|service area|serving (?:the )?[a-z]+`, "i");

export function signals(html, finalUrl) {
  const lower = html.toLowerCase();
  const builders = Object.keys(OLD_BUILDERS).filter((k) => has(lower, OLD_BUILDERS[k]));
  const tables = (lower.match(/<table\b[^>]*>/g) || []);
  const oldTables = tables.filter((t) => /(cellpadding|cellspacing|bgcolor|border=)/.test(t)).length;
  const years = [];
  for (const m of html.matchAll(/(?:©|&copy;|copyright)[^<]{0,40}?((?:19|20)\d\d)/gi)) years.push(Number(m[1]));
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  return {
    https: finalUrl.protocol === "https:",
    viewport: /<meta[^>]+name=["']?viewport/i.test(html),
    oldBuilder: builders[0] || "",
    tableLayout: oldTables >= 2 || tables.length >= 6,
    year: years.length ? Math.max(...years) : 0,
    gifs: imgs.filter((i) => /\.gif(\?|["'\s>])/i.test(i)).length,
    noAlt: imgs.filter((i) => !/\balt\s*=\s*["'][^"']+["']/i.test(i)).length,
    images: imgs.length,
    title: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim().length,
    description: /<meta[^>]+name=["']description["'][^>]*content=["'][^"']{20,}/i.test(html) || /<meta[^>]+content=["'][^"']{20,}["'][^>]*name=["']description["']/i.test(html),
    h1: (lower.match(/<h1\b/g) || []).length,
    telLink: /href=["']tel:/i.test(html),
    form: /<form\b/i.test(html) || has(lower, FORM_TOOLS),
    words: visibleWords(html),
    flash: /\.swf\b|<embed\b[^>]*shockwave/i.test(html),
    lazy: imgs.some((i) => /\bloading\s*=\s*["']?lazy|data-(?:lazy-)?src=|lazyload|class=["'][^"']*\blazy/i.test(i)),
    schema: /application\/ld\+json|itemtype=["']https?:\/\/schema\.org/i.test(html),
    ogImage: /<meta[^>]+property=["']og:image["']/i.test(html),
    titleText: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/\s+/g, " ").trim(),
    reviews: /testimonial|reviews?\b|\u2605|&#9733;|5[- ]star|google rating|what (?:our )?(?:customers|clients) say/i.test(html),
    topAsk: topAsk(html),
    reach: /href=["']mailto:/i.test(html) || /href=["'][^"']*contact/i.test(html),
    social: /href=["'][^"']*(?:facebook\.com|instagram\.com|youtube\.com|pinterest\.com|tiktok\.com|linkedin\.com)/i.test(html),
    privacy: /href=["'][^"']*privacy/i.test(html),
    mixed: finalUrl.protocol === "https:" && /\b(?:src|srcset)=["']http:\/\//i.test(html),
    unfinished: UNFINISHED.test(visibleText(html)),
    place: PLACE.test(visibleText(html)) || /maps\.google|google\.com\/maps/i.test(html),
  };
}

/* Fixed wording only. Each rule is one real check on the fetched page. The report says what
   a gap may cost, never how to fix it: the fix is the work Feedwork sells. */
const RULES = [
  { key: "viewport", cat: "Phone", sev: 10, fail: (s) => !s.viewport, name: "Built for phones", title: "The site is hard to use on a phone", why: "Many visitors browse on a phone. A page that needs pinching and zooming can lose them before they see your work." },
  { key: "tel", cat: "Phone", sev: 5, fail: (s) => !s.telLink, name: "Tap-to-call number", title: "Callers cannot tap your number", why: "On a phone, a number that is plain text takes extra steps, and some people give up before they call." },
  { key: "flash", cat: "Phone", sev: 8, fail: (s) => s.flash, name: "Content that plays everywhere", title: "Some content may not show at all", why: "Phones and current browsers no longer play plug-in content, so visitors may see a blank space where it should be." },
  { key: "https", cat: "Security", sev: 8, fail: (s) => !s.https, name: "Secure connection (https)", title: "Browsers mark the site Not secure", why: "That warning can make a visitor hesitate before calling or sending their details." },
  { key: "builder", cat: "Freshness", sev: 9, fail: (s) => Boolean(s.oldBuilder), name: "Modern build", title: "The site runs on an older builder", why: "Older builders can look dated next to competitors, which can cost trust in the first few seconds." },
  { key: "tables", cat: "Freshness", sev: 8, fail: (s) => s.tableLayout, name: "Modern layout", title: "The layout comes from an earlier era of the web", why: "It can break or shrink on small screens, so the page may not look the way you intend." },
  { key: "year", cat: "Freshness", sev: 6, fail: (s, y) => Boolean(s.year) && y - s.year >= 2, name: "Current footer year", title: (s) => `The footer still says ${s.year}`, why: "An old year can make a visitor wonder whether the business is still active." },
  { key: "gifs", cat: "Freshness", sev: 4, fail: (s) => s.gifs > 0, name: "Modern image formats", title: "Some images are in an older format", why: "They can look soft and load slowly, which undersells the quality of your work." },
  { key: "form", cat: "Contact", sev: 4, fail: (s) => !s.form, name: "Request form on the homepage", title: "There is no quick way to send a request", why: "A visitor who is ready to ask after hours has no simple way to reach you from the homepage." },
  { key: "ask", cat: "Contact", sev: 6, fail: (s) => !s.topAsk, name: "Clear next step near the top", title: "Nothing near the top asks visitors to reach out", why: "If the first screen has no clear call or quote button, ready buyers have to hunt for it, and many leave instead." },
  { key: "reviews", cat: "Trust", sev: 5, fail: (s) => !s.reviews, name: "Reviews on the homepage", title: "No reviews or testimonials on your homepage", why: "People trust other customers more than the business itself. Without proof on the page, a first-time visitor has less reason to pick you." },
  { key: "lazy", cat: "Speed", sev: 4, fail: (s) => s.images >= 6 && !s.lazy, name: "Photos load only when needed", title: "Every photo loads at once", why: "On a phone connection that can make the page slow to appear, and slow pages lose visitors before they see your work." },
  { key: "schema", cat: "Search", sev: 3, fail: (s) => !s.schema, name: "Business details for Google", title: "Google is not told your business details", why: "Without the standard business markup, search results may leave out your hours, service area and what you make." },
  { key: "og", cat: "Trust", sev: 2, fail: (s) => !s.ogImage, name: "Picture when your link is shared", title: "Shared links to your site show no picture", why: "When someone texts or posts your link it can show as a bare address, which gets fewer taps." },
  { key: "meta", cat: "Search", sev: 3, fail: (s) => !s.title || !s.description || s.title < 25 || /^(home|homepage|welcome|untitled)\b/i.test(s.titleText || ""), name: "Search-result title and description", title: "Search results may not describe you well", why: "Without a clear title and description, search engines pick their own text, and it may not sell what you do." },
  { key: "h1", cat: "Search", sev: 2, fail: (s) => !s.h1, name: "Main headline", title: "No clear headline says what you do", why: "Visitors and search engines may take longer to understand what you make." },
  { key: "alt", cat: "Search", sev: 3, fail: (s) => s.images >= 3 && s.noAlt / s.images > 0.5, name: "Image descriptions", title: "Search engines cannot read your photos", why: "Without descriptions, your product photos are unlikely to help people find you." },
  { key: "reach", cat: "Contact", sev: 4, fail: (s) => !s.reach, name: "Email or contact page", title: "There is no email link or contact page", why: "Some buyers would rather write than call. With no email link or contact page, they have nowhere to send a question." },
  { key: "place", cat: "Contact", sev: 3, fail: (s) => !s.place, name: "Where you are or who you serve", title: "The homepage does not say where you are", why: "Buyers want to know if you are near them or ship to them. Without a location or service area, some move on." },
  { key: "social", cat: "Trust", sev: 2, fail: (s) => !s.social, name: "Links to your social pages", title: "No links to your social pages", why: "Many buyers check recent posts to see that a shop is active. Without links, they have to go looking." },
  { key: "privacy", cat: "Trust", sev: 2, fail: (s) => !s.privacy, name: "Privacy policy", title: "No privacy policy link on the homepage", why: "A visitor about to send their details looks for one. Its absence can make a careful buyer hesitate." },
  { key: "unfinished", cat: "Trust", sev: 7, fail: (s) => s.unfinished, name: "A finished page", title: "Part of the site still looks unfinished", why: "Words like under construction or sample text tell a visitor the site is not cared for, and they may wonder about the business too." },
  { key: "mixed", cat: "Security", sev: 5, fail: (s) => s.mixed, name: "Everything loads securely", title: "Some parts of the page load without https", why: "Browsers can block those parts or show a warning, so photos or tools may be missing for some visitors." },
  { key: "words", cat: "Search", sev: 2, fail: (s) => s.words > 1800, name: "Skimmable page", title: "The homepage is a lot to read", why: "Most visitors skim, so the next step can get lost in long text." },
];
export const CATEGORIES = ["Phone", "Contact", "Trust", "Speed", "Freshness", "Search", "Security"];

export function checks(s, thisYear) {
  return RULES.map((r) => {
    const ok = !r.fail(s, thisYear);
    return { key: r.key, cat: r.cat, ok, sev: r.sev, name: r.name, title: typeof r.title === "function" ? r.title(s) : r.title, why: r.why };
  });
}

/* kept for callers that only want the failing items, worst first */
export function findings(s, thisYear) {
  return checks(s, thisYear).filter((c) => !c.ok).map((c) => ({ severity: c.sev, key: c.key, title: c.title, why: c.why, cat: c.cat })).sort((a, b) => b.severity - a.severity);
}

export function report(html, finalUrl, thisYear, frame = false) {
  const s = signals(html, finalUrl);
  const list = checks(s, thisYear);
  const all = findings(s, thisYear);
  const top = all.slice(0, 8).map(({ key, title, why, cat }) => ({ key, title, why, cat }));
  const weight = all.reduce((n, x) => n + x.severity, 0);
  /* Oren 2026-12-08: never tell a prospect they are fine; name what the gaps cost */
  const label = weight >= 20 ? "Losing customers in several places" : weight >= 8 ? "Clear gaps that cost you customers" : "A few gaps worth fixing";
  const good = [];
  if (s.viewport) good.push("It is set up for phones");
  if (s.https) good.push("It loads securely over https");
  if (s.telLink) good.push("The phone number is tap-to-call");
  if (s.form) good.push("There is a way to send a request");
  /* counts and measurements only: every number here was read off the page just now */
  const categories = CATEGORIES.map((name) => {
    const mine = list.filter((c) => c.cat === name);
    return { name, passed: mine.filter((c) => c.ok).length, total: mine.length, checks: mine.map(({ ok, name: n }) => ({ ok, name: n })) };
  });
  const facts = { kb: Math.round(html.length / 1024), images: s.images, words: s.words, year: s.year || null };
  /* what the page needs to draw the phone: the address the visitor gave, normalized, and how to size it */
  const view = { url: finalUrl.href, frame: Boolean(frame), mobile: s.viewport, secure: s.https };
  /* every gap, worst first, for the page that follows "Fix these for me" */
  const gaps = all.map(({ title, why, cat }) => ({ title, why, cat }));
  return { host: finalUrl.hostname, label, count: all.length, findings: top, gaps, good: good.slice(0, 3), passed: list.filter((c) => c.ok).length, total: list.length, categories, facts, view };
}
