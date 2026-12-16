/* Feedwork Studio worker.
   Static assets are served by the ASSETS binding. Two routes are handled here:
     POST /api/lead   a project request from the form in #start
     GET  /leads      the inbox for those requests, behind basic auth
   Every request is written to KV once, before anything else happens, and only then
   sent to Telegram and mail, so an outage on either never loses a lead. A KV key is
   written at most once per request: KV allows one write per key per second. */

import { target, fetchHome, report, unreadable } from "./score.js";
import { cachedShot } from "./shot.js";

const MAX = { name: 120, company: 160, email: 160, phone: 40, product: 200, website: 200, location: 120, need: 40, notes: 4000 };
const OREN_TZ = "America/Los_Angeles";

/* a real IANA zone name from the visitor's browser, or nothing */
function zone(value) {
  const z = typeof value === "string" ? value.trim().slice(0, 60) : "";
  if (!/^[A-Za-z]+(\/[A-Za-z0-9_+-]+){1,2}$/.test(z)) return "";
  try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return z; } catch { return ""; }
}

/* "Oct 29, 2026, 4:18 PM PDT": Oren reads every time in Pacific, the client's own time sits beside it */
function at(iso, tz = OREN_TZ) {
  return new Date(iso).toLocaleString("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" }) + " " +
    (new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName")?.value || "");
}
/* "Central Time" rather than "America/Chicago" */
function zoneName(tz) {
  try { return new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longGeneric" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value || tz; } catch { return tz; }
}
function theirTime(lead) {
  return lead.timezone && lead.timezone !== OREN_TZ ? `, ${at(lead.at, lead.timezone)} for them` : "";
}
const RATE = { max: 10, windowSeconds: 3600 };
const MAX_BODY = 32 * 1024;
const ORIGINS = ["https://feedworkstudio.com", "https://www.feedworkstudio.com"];
const EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/* Worker responses get the same protections _headers gives the static pages */
const SECURITY = {
  "strict-transport-security": "max-age=31536000",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/* line breaks and direction overrides let a visitor fake extra lines in the alert */
const BREAKS = /[\r\n\u2028\u2029\u0085]+/g;
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

function clean(value, limit) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(BIDI, "").trim().slice(0, limit);
}

/* every field except the notes is one line */
function line(value, limit) {
  return clean(typeof value === "string" ? value.replace(BREAKS, " ") : value, limit);
}

/* visitor notes, quoted line by line so they can never pass for the alert's own lines */
function quoted(notes) {
  return notes.split("\n").map((l) => `> ${l}`).join("\n");
}

/* IPv6 visitors can rotate within their /64, so they are counted by it */
function clientKey(ip) {
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function rateLimited(env, ip) {
  if (!ip) return false;
  /* the binding counts atomically, so parallel requests cannot all slip under it;
     the KV count below stays as the hourly ceiling */
  if (env.LEAD_LIMITER) {
    const { success } = await env.LEAD_LIMITER.limit({ key: `lead:${ip}` });
    if (!success) return true;
  }
  const key = `rate:${ip}`;
  const current = Number((await env.LEADS.get(key)) || 0);
  if (current >= RATE.max) return true;
  await env.LEADS.put(key, String(current + 1), { expirationTtl: RATE.windowSeconds });
  return false;
}

function leadText(lead) {
  const lines = [
    `Company:  ${lead.company || "-"}`,
    `Name:     ${lead.name || "-"}`,
    `Email:    ${lead.email || "-"}`,
    `Phone:    ${lead.phone || "-"}`,
    `Product:  ${lead.product || "-"}`,
    `Needs:    ${lead.need || "-"}`,
    `Website:  ${lead.website || "-"}`,
    `Based in: ${lead.location || "-"}${lead.timezone ? ` (${zoneName(lead.timezone)})` : ""}`,
    "",
    lead.notes ? `Notes, as typed by the visitor:\n${quoted(lead.notes)}` : "(no notes)",
    "",
    `Received: ${at(lead.at)}${theirTime(lead)}`,
    `Page:     ${lead.page || "-"}`,
  ];
  if (lead.prospectToken) lines.push(`Cold-email token: ${lead.prospectToken}`);
  if (lead.scoreSummary) lines.push("", `Website score, generated by Feedwork:\n${lead.scoreSummary}`);
  return lines.join("\n");
}

async function mail(env, lead) {
  if (!env.RESEND_API_KEY || !env.LEAD_TO) return "not configured";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.LEAD_FROM || "Feedwork Studio <leads@feedworkstudio.com>",
        to: [env.LEAD_TO],
        reply_to: lead.email || undefined,
        subject: `${lead.kind === "score" ? "Website score request" : "Project request"}: ${lead.company || lead.name || "no name given"}`,
        text: leadText(lead),
      }),
    });
    return res.ok ? "sent" : `failed ${res.status}`;
  } catch (err) {
    return `failed ${err && err.message ? err.message : "fetch error"}`;
  }
}

/* The receptionist's written answer: one plain email to the person who just wrote in, so a
   request at 2 a.m. gets a real next step. Off unless AUTO_REPLY is "on". One per address per
   day, so the form cannot be used to mail a stranger over and over. It says it is automated,
   gives the one public price line and nothing else about money, and promises no result. */
export function autoReplyText() {
  return [
    "Hi,",
    "",
    "This is Feedwork Studio's automated assistant. Your request came through and the studio has it.",
    "",
    "The fastest next step is a 15 minute call. Pick any open time here:",
    "https://feedworkstudio.com/call",
    "",
    "If you would rather not book, reply to this email with your current website address and what you would like changed, and the studio will answer you directly.",
    "",
    "One thing people ask first: website redesigns start at $1,500, half up front and half after you approve the preview, before launch, with a fixed written quote after the call.",
    "",
    "Feedwork Studio",
    "consult@feedworkstudio.com",
  ].join("\n");
}

async function autoReply(env, lead) {
  if (env.AUTO_REPLY !== "on" || !env.RESEND_API_KEY || !lead.email) return "off";
  const seen = `ar:${lead.email.toLowerCase()}`;
  if (await env.LEADS.get(seen)) return "already";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.REPLY_FROM || "Feedwork Studio <consult@feedworkstudio.com>",
        to: [lead.email],
        reply_to: env.LEAD_TO || "consult@feedworkstudio.com",
        subject: "We got your request, Feedwork Studio",
        text: autoReplyText(),
        headers: { "Auto-Submitted": "auto-replied" },
      }),
    });
    if (!res.ok) return `failed ${res.status}`;
    await env.LEADS.put(seen, lead.at, { expirationTtl: 86400 });
    return "sent";
  } catch (err) {
    return `failed ${err && err.message ? err.message : "fetch error"}`;
  }
}

/* plain text, no parse_mode, so nothing a visitor types can break the message */
/* Score and idea alerts say first who this was (Oren, 2026-12-05: "I need to distinguish ... from someone actually
   clicking the link off our emails"). A token means the business got one of our cold emails and pressed the button
   itself; the score never runs on page load, so it is a person, not a mail scanner and not us. */
function scoreTelegramText(lead) {
  const fromEmail = Boolean(lead.prospectToken);
  const lines = [
    fromEmail
      ? (lead.kind === "idea" ? "HOT: a business from your cold emails asked for a free homepage idea" : "A real person from your cold emails ran their website score")
      : (lead.kind === "idea" ? "Someone on the site asked for a free homepage idea (not from our emails)" : "Someone ran a website score on the site (not from our emails)"),
    "",
    `Business: ${lead.website || lead.company || "not given"}${lead.company && lead.website && lead.company !== lead.website ? ` (typed: ${lead.company})` : ""}`,
    fromEmail
      ? "How: they got our email, opened the link and pressed the score button themselves. Not us, not a test."
      : "How: they typed their details on feedworkstudio.com/score.",
  ];
  const gave = [lead.name && `name ${lead.name}`, lead.email && `email ${lead.email}`, lead.phone && `phone ${lead.phone}`].filter(Boolean);
  if (gave.length) lines.push(`They gave: ${gave.join(", ")}`);
  if (lead.notes) lines.push("", "Notes:", quoted(lead.notes.length > 2500 ? `${lead.notes.slice(0, 2500)}...` : lead.notes));
  lines.push(`When: ${at(lead.at)}${theirTime(lead)}${lead.country ? `, ${lead.country}` : ""}`);
  if (lead.scoreSummary) lines.push("", "What their score showed:", lead.scoreSummary);
  if (fromEmail) lines.push("", `Funnel ref: ${lead.prospectToken}`);
  lines.push("Inbox: https://feedworkstudio.com/leads");
  return lines.join("\n");
}

function telegramText(lead) {
  if (lead.kind === "score" || lead.kind === "idea") return scoreTelegramText(lead);
  const who = [lead.name, lead.company].filter(Boolean).join(" at ");
  const lines = [
    lead.kind === "idea" ? "HOT: asked for a free homepage idea (score page)" : lead.kind === "score" ? "New website score request (free score page)" : "New project request",
    "Inbox: https://feedworkstudio.com/leads",
    "",
    "Typed by the visitor:",
    `Who: ${who}`,
    `Wants: ${lead.need || "not said"}`,
  ];
  if (lead.product) lines.push(`Product: ${lead.product}`);
  if (lead.website) lines.push(`Their site: ${lead.website}`);
  if (lead.location) lines.push(`Based in: ${lead.location}`);
  lines.push("");
  if (lead.email) lines.push(`Email: ${lead.email}`);
  if (lead.phone) lines.push(`Phone: ${lead.phone}`);
  if (lead.notes) lines.push("", "Notes:", quoted(lead.notes.length > 2500 ? `${lead.notes.slice(0, 2500)}...` : lead.notes));
  lines.push("", `${at(lead.at)}${theirTime(lead)}${lead.country ? `, ${lead.country}` : ""}`);
  if (lead.page) lines.push(`Sent from: ${lead.page}`);
  if (lead.prospectToken) lines.push(`Cold-email token: ${lead.prospectToken}`);
  if (lead.scoreSummary) lines.push("", "Score, generated by Feedwork:", lead.scoreSummary);
  return lines.join("\n");
}

async function telegram(env, lead) {
  if (!env.TG_TOKEN || !env.TG_CHAT) return "not configured";
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: env.TG_CHAT, text: telegramText(lead), disable_web_page_preview: true }),
    });
    return res.ok ? "sent" : `failed ${res.status}`;
  } catch (err) {
    return `failed ${err && err.message ? err.message : "fetch error"}`;
  }
}

async function postLead(request, env) {
  const ip = clientKey(request.headers.get("cf-connecting-ip") || "");

  /* the form sends JSON from this site; a JSON content type also makes browsers on
     other sites ask permission first, which this Worker never grants */
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return json({ ok: false, error: "Bad request." }, 415);
  const origin = request.headers.get("origin");
  const host = new URL(request.url).hostname;
  if (origin && !ORIGINS.includes(origin) && !["127.0.0.1", "localhost"].includes(host)) return json({ ok: false, error: "Not allowed." }, 403);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "That is too long. Email it instead." }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "Bad request." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "Bad request." }, 400);

  /* a bot that fills the hidden field gets a success it cannot tell from the real one */
  if (clean(body.fax, 40)) return json({ ok: true });

  const lead = {
    company: line(body.company, MAX.company),
    name: line(body.name, MAX.name),
    email: line(body.email, MAX.email),
    phone: line(body.phone, MAX.phone),
    product: line(body.product, MAX.product),
    need: line(body.need, MAX.need),
    website: line(body.website, MAX.website),
    location: line(body.location, MAX.location),
    timezone: zone(body.timezone),
    notes: clean(body.notes, MAX.notes),
    prospectToken: /^[a-z0-9]{6,12}$/.test(String(body.prospectToken || "")) ? String(body.prospectToken) : "",
    page: line(body.page, 200),
    at: new Date().toISOString(),
    ip,
    country: request.headers.get("cf-ipcountry") || "",
  };

  if (!lead.company) return json({ ok: false, error: "Tell me the business name." }, 422);
  if (!lead.email && !lead.phone) return json({ ok: false, error: "Leave an email or a phone number." }, 422);
  if (lead.email && !EMAIL.test(lead.email)) return json({ ok: false, error: "That email doesn't look right." }, 422);

  /* counted only once the request is real, so a visitor fumbling their own email
     never burns the allowance */
  if (await rateLimited(env, ip)) {
    return json({ ok: false, error: "That is a lot of requests from one place. Call instead." }, 429);
  }

  /* a retry of the same form fill (same submission id) is answered without a second
     lead or a second ping */
  const submission = /^[A-Za-z0-9-]{8,64}$/.test(String(body.submissionId || "")) ? String(body.submissionId) : "";
  if (submission && (await env.LEADS.get(`sub:${submission}`))) return json({ ok: true });

  const key = `lead:${lead.at}:${crypto.randomUUID().slice(0, 8)}`;
  await env.LEADS.put(key, JSON.stringify(lead));
  if (submission) await env.LEADS.put(`sub:${submission}`, key, { expirationTtl: 86400 });

  /* the lead is saved; from here on a failure is recorded on its own key and never
     turns into an error for the visitor */
  try {
    const [telegrammed, mailed, replied] = await Promise.all([telegram(env, lead), mail(env, lead), autoReply(env, lead)]);
    if (telegrammed !== "sent" || (mailed !== "sent" && mailed !== "not configured") || replied.startsWith("failed")) {
      await env.LEADS.put(`delivery:${key}`, JSON.stringify({ telegrammed, mailed, replied }));
    }
  } catch (err) {
    console.error("lead delivery bookkeeping failed", err && err.message);
  }

  return json({ ok: true });
}

const SCORE_RATE = { max: 5, windowSeconds: 3600, dayMax: 400 };

/* a plain-text digest of the report for the lead alert, never text copied from their site */
function scoreSummary(r) {
  const lines = [`${r.host}: ${r.label}`];
  for (const f of r.findings) lines.push(`- ${f.title}`);
  return lines.join("\n");
}

/* Reasons the site owner did nothing wrong and a person can still score the site by hand. A bad
   address or a redirect somewhere it should not go gets no such promise. */
function handScored(why) {
  return why === "unreachable" || why === "blocked" || why === "shell" || /^status /.test(why);
}

function unreadMessage(host, why) {
  const byHand = "We will score it by hand and email you within two business days.";
  if (why === "blocked" || why === "status 403" || why === "status 401") return `${host} does not allow automatic scans. ${byHand}`;
  if (why === "shell") return `${host} builds its pages in the browser, so a quick scan cannot read it. ${byHand}`;
  if (handScored(why)) return `We could not open ${host} just now. If the address has a typo, fix it and try again. Otherwise ${byHand}`;
  return "We could not open that website. Check the address, or email consult@feedworkstudio.com and we will look at it by hand.";
}

/* POST /api/score: a visitor gives a site address, a business name and an email (or arrives
   from a cold email link carrying their company token and gives only the address), gets the
   report on the page, and the request is saved and alerted like any other lead. Nothing is
   emailed to the visitor, so the form cannot be used to send mail to someone else. */
async function postScore(request, env) {
  const ip = clientKey(request.headers.get("cf-connecting-ip") || "");
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return json({ ok: false, error: "Bad request." }, 415);
  const origin = request.headers.get("origin");
  const host = new URL(request.url).hostname;
  if (origin && !ORIGINS.includes(origin) && !["127.0.0.1", "localhost"].includes(host)) return json({ ok: false, error: "Not allowed." }, 403);

  const raw = await request.text();
  if (raw.length > 4 * 1024) return json({ ok: false, error: "Bad request." }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "Bad request." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "Bad request." }, 400);
  if (clean(body.fax, 40)) return json({ ok: true, host: "", label: "", count: 0, findings: [], good: [] });

  const company = line(body.company, MAX.company);
  const email = line(body.email, MAX.email);
  const name = line(body.name, MAX.name);
  const url = target(body.url);
  if (!url) return json({ ok: false, error: "Enter the address of your website, like yourbrand.com." }, 422);
  /* someone who clicked the score link in a cold email already carries the token the funnel
     gave their company, so they get the score without typing a name or an email first */
  const token = /^[a-z0-9]{6,12}$/.test(String(body.prospectToken || "")) ? String(body.prospectToken) : "";
  const direct = Boolean(token) && !company && !email;
  if (!direct) {
    if (!company) return json({ ok: false, error: "Tell me the business name." }, 422);
    if (!EMAIL.test(email)) return json({ ok: false, error: "That email doesn't look right." }, 422);
  }

  /* a per-visitor hourly cap and a site-wide daily cap bound what a bot can make this Worker fetch */
  const day = new Date().toISOString().slice(0, 10);
  const dayKey = `scoreday:${day}`;
  const used = Number((await env.LEADS.get(dayKey)) || 0);
  if (used >= SCORE_RATE.dayMax) return json({ ok: false, error: "The score page is busy today. Try again tomorrow, or email consult@feedworkstudio.com." }, 429);
  if (env.LEAD_LIMITER) {
    const { success } = await env.LEAD_LIMITER.limit({ key: `score:${ip}` });
    if (!success) return json({ ok: false, error: "That is a lot of scans from one place. Try again in an hour." }, 429);
  }
  const rateKey = `scorerate:${ip}`;
  const current = Number((await env.LEADS.get(rateKey)) || 0);
  if (ip && current >= SCORE_RATE.max) return json({ ok: false, error: "That is a lot of scans from one place. Try again in an hour." }, 429);
  if (ip) await env.LEADS.put(rateKey, String(current + 1), { expirationTtl: SCORE_RATE.windowSeconds });
  await env.LEADS.put(dayKey, String(used + 1), { expirationTtl: 2 * 86400 });

  /* A Worker cannot fetch its own domain, so our own homepage is read from the static assets:
     the same file a visitor is served. */
  const own = ORIGINS.some((o) => new URL(o).hostname === url.hostname) && env.ASSETS;
  const fetched = await fetchHome(url, own ? (href, init) => env.ASSETS.fetch(new Request(href, { headers: init.headers })) : fetch);
  /* a page that loaded but cannot be judged (a bot check, an empty script-built frame) is
     never scored: a hand review beats a wrong score */
  const why = fetched.ok ? unreadable(fetched.html) : fetched.why;
  const result = why ? null : report(fetched.html, fetched.finalUrl, new Date().getUTCFullYear(), fetched.frame);

  /* the request is a real lead even when their site could not be read */
  const lead = {
    kind: "score",
    company: company || url.hostname,
    name,
    email,
    phone: "",
    product: "",
    need: (result ? "Website score" : "Website score, needs a hand score") + (direct ? ", from the email link" : ""),
    website: url.hostname,
    location: "",
    timezone: zone(body.timezone),
    notes: "",
    /* the exact page that was scored, so the phone picture is taken of the same one */
    scored: result ? result.view.url : "",
    scoreSummary: result ? scoreSummary(result) : `${url.hostname}: could not be read automatically (${why}). Score it by hand and email them.`,
    prospectToken: token,
    page: "/score",
    at: new Date().toISOString(),
    ip,
    country: request.headers.get("cf-ipcountry") || "",
  };
  const key = `lead:${lead.at}:${crypto.randomUUID().slice(0, 8)}`;
  /* one alert per company from the email link: repeat scores are still saved, never re-alerted */
  const alertKey = direct ? `scorealert:${token}` : "";
  const alerted = alertKey ? Boolean(await env.LEADS.get(alertKey)) : false;
  if (alerted) lead.repeat = true;
  await env.LEADS.put(key, JSON.stringify(lead));
  if (!alerted) {
    if (alertKey) await env.LEADS.put(alertKey, lead.at, { expirationTtl: 30 * 86400 });
    try {
      const [telegrammed, mailed] = await Promise.all([telegram(env, lead), mail(env, lead)]);
      if (telegrammed !== "sent" || (mailed !== "sent" && mailed !== "not configured")) {
        await env.LEADS.put(`delivery:${key}`, JSON.stringify({ telegrammed, mailed }));
      }
    } catch (err) {
      console.error("score lead delivery bookkeeping failed", err && err.message);
    }
  }

  if (!result) return json({ ok: false, manual: handScored(why), error: unreadMessage(url.hostname, why) }, 422);
  /* shot: the page may ask for a server-taken phone picture when the site refuses a live preview */
  return json({ ok: true, ref: key.slice(5), ...result, view: { ...result.view, shot: Boolean(env.BROWSER) } });
}

/* GET /api/score/shot?ref=...: the phone picture for one saved score request. The reference is
   the lead's own key, so this cannot be used to photograph arbitrary addresses. */
async function getShot(request, env) {
  const ref = new URL(request.url).searchParams.get("ref") || "";
  if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z:[0-9a-f]{8}$/.test(ref)) return json({ ok: false, error: "Bad request." }, 400);
  if (!env.BROWSER) return json({ ok: false, error: "No picture." }, 404);
  const lead = await env.LEADS.get(`lead:${ref}`, "json");
  const page = lead && lead.kind === "score" && lead.scored ? target(lead.scored) : null;
  if (!page) return json({ ok: false, error: "No picture." }, 404);
  const bytes = await cachedShot(env, ref, page.href, env.SHOT_LAUNCH);
  if (!bytes) return json({ ok: false, error: "No picture just now." }, 503);
  return new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
}

/* POST /api/score/idea: the visitor pressed "Send me a free homepage idea" under their
   report. The reference is the saved lead's own key, so only someone who just ran a score
   can raise this, and each lead can raise it once. */
async function postIdea(request, env) {
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return json({ ok: false, error: "Bad request." }, 415);
  const origin = request.headers.get("origin");
  const host = new URL(request.url).hostname;
  if (origin && !ORIGINS.includes(origin) && !["127.0.0.1", "localhost"].includes(host)) return json({ ok: false, error: "Not allowed." }, 403);
  const raw = await request.text();
  if (raw.length > 1024) return json({ ok: false, error: "Bad request." }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "Bad request." }, 400);
  }
  const ref = body && typeof body.ref === "string" ? body.ref : "";
  if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z:[0-9a-f]{8}$/.test(ref)) return json({ ok: false, error: "Bad request." }, 400);
  const key = `lead:${ref}`;
  const lead = await env.LEADS.get(key, "json");
  if (!lead || lead.kind !== "score") return json({ ok: false, error: "Run a score first." }, 404);
  if (await env.LEADS.get(`want:${key}`)) return json({ ok: true });
  await env.LEADS.put(`want:${key}`, new Date().toISOString());
  try {
    await telegram(env, { ...lead, kind: "idea" });
  } catch (err) {
    console.error("idea alert failed", err && err.message);
  }
  return json({ ok: true });
}

function unauthorized() {
  return new Response("Authentication required.", {
    status: 401,
    headers: { "www-authenticate": 'Basic realm="Feedwork leads", charset="UTF-8"' },
  });
}

function authorized(request, env) {
  if (!env.LEADS_USER || !env.LEADS_PASS) return false;
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Basic ")) return false;
  let decoded;
  try {
    decoded = atob(header.slice(6));
  } catch {
    return false;
  }
  const at = decoded.indexOf(":");
  if (at < 0) return false;
  return decoded.slice(0, at) === env.LEADS_USER && decoded.slice(at + 1) === env.LEADS_PASS;
}

async function leadsPage(request, env) {
  /* every attempt that carries a password is counted, so guessing is slow */
  if (env.LOGIN_LIMITER && request.headers.get("authorization")) {
    const ip = clientKey(request.headers.get("cf-connecting-ip") || "");
    const { success } = await env.LOGIN_LIMITER.limit({ key: `login:${ip}` });
    if (!success) return new Response("Too many tries. Wait a minute.", { status: 429, headers: { "retry-after": "60" } });
  }
  if (!authorized(request, env)) return unauthorized();

  /* KV lists oldest first, so walk every page and keep the newest 200 */
  const names = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    const list = await env.LEADS.list({ prefix: "lead:", cursor });
    names.push(...list.keys.map((k) => k.name));
    if (list.list_complete) break;
    cursor = list.cursor;
  }
  const keys = names.sort().reverse().slice(0, 200);
  /* a key can outlive its value for a moment after a delete, so drop the blanks
     before anything counts them */
  const leads = (
    await Promise.all(
      keys.map(async (k) => {
        const [l, delivery, want] = await Promise.all([env.LEADS.get(k, "json"), env.LEADS.get(`delivery:${k}`, "json"), env.LEADS.get(`want:${k}`)]);
        return l && { ...l, ...(delivery || {}), wantsIdea: Boolean(want) };
      }),
    )
  ).filter(Boolean);

  const rows = leads
    .map((l) => {
      const who = escapeHtml(l.company || l.name || "no name given");
      const when = escapeHtml(at(l.at) + theirTime(l));
      const reach = [
        l.email ? `<a href="mailto:${escapeHtml(encodeURIComponent(l.email))}">${escapeHtml(l.email)}</a>` : "",
        l.phone ? `<a href="tel:${escapeHtml(l.phone.replace(/[^+\d]/g, ""))}">${escapeHtml(l.phone)}</a>` : "",
        l.website ? `<a href="${escapeHtml(l.website.startsWith("http") ? l.website : "https://" + l.website)}" rel="noopener nofollow">site</a>` : "",
      ].filter(Boolean).join(" &nbsp;·&nbsp; ");
      /* one tap from a request to a pre-filled new client in the portal */
      const portal = new URL("/admin/new-client", env.PORTAL_ORIGIN || "https://portal.feedworkstudio.com");
      for (const [k, v] of Object.entries({ name: l.company || "", person: l.name || "", email: l.email || "", tz: l.timezone || "", title: /creative/i.test(l.need || "") && !/website/i.test(l.need || "") ? "Ad creative" : "Website" })) if (v) portal.searchParams.set(k, v);
      return `<article>
  <h2>${who}</h2>
  <p class="meta">${when}${l.prospectToken ? ` &nbsp;·&nbsp; token ${escapeHtml(l.prospectToken)}` : ""}${l.telegrammed && l.telegrammed !== "sent" ? ` &nbsp;·&nbsp; telegram ${escapeHtml(l.telegrammed)}` : ""}${l.mailed && l.mailed !== "sent" ? ` &nbsp;·&nbsp; mail ${escapeHtml(l.mailed)}` : ""}</p>
  <p class="reach">${reach || "no contact given"}</p>
  ${l.name ? `<p><b>Contact</b> ${escapeHtml(l.name)}</p>` : ""}
  ${l.product ? `<p><b>Product</b> ${escapeHtml(l.product)}</p>` : ""}
  ${l.location ? `<p><b>Based in</b> ${escapeHtml(l.location)}</p>` : ""}
  ${l.need ? `<p><b>Needs</b> ${escapeHtml(l.need)}</p>` : ""}
  ${l.notes ? `<p class="notes">${escapeHtml(l.notes)}</p>` : ""}
  ${l.wantsIdea ? `<p><b>Hot</b> Asked for a free homepage idea</p>` : ""}
  ${l.scoreSummary ? `<p class="notes"><b>Score</b>${escapeHtml(l.scoreSummary)}</p>` : ""}
  <p class="act"><a href="${escapeHtml(portal.href)}" target="_blank" rel="noopener">Make portal client</a></p>
</article>`;
    })
    .join("\n");

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Leads · Feedwork</title>
<style>
body{background:#F4F0E6;color:#151310;font:16px/1.5 system-ui,sans-serif;margin:0;padding:28px 18px 60px}
.wrap{max-width:760px;margin:0 auto}
h1{font-size:22px;margin:0 0 4px}
.count{color:#6B655A;font-size:14px;margin:0 0 24px}
article{background:#fff;border:1px solid rgba(21,19,16,.18);padding:18px 20px;margin-bottom:14px}
h2{font-size:19px;margin:0 0 4px}
.meta{color:#6B655A;font-size:13px;margin:0 0 10px}
.reach{margin:0 0 10px;font-weight:600}
p{margin:0 0 7px}
b{color:#6B655A;font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.08em;margin-right:6px}
.notes{white-space:pre-wrap;border-left:3px solid #1B48C9;padding-left:12px;margin-top:12px}
a{color:#1B48C9}
.act{margin-top:14px}.act a{display:inline-block;background:#1B48C9;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 16px}
</style></head><body><div class="wrap">
<h1>Project requests</h1>
<p class="count">${names.length} total${names.length > leads.length ? `, showing the newest ${leads.length}` : ""}</p>
${rows || "<article><p>Nothing yet.</p></article>"}
</div></body></html>`;

  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
}

// Phone receptionist: the voice service posts here when a call has been summed up, and the summary goes to Telegram.
// Signed with the voice service's key: "v=<ms>,d=<hex hmac-sha256 of body + ms>". Off until RETELL_KEY is set.
async function signedByVoice(env, raw, header, now = Date.now()) {
  const m = /^v=(\d+),d=([0-9a-f]{64})$/i.exec(header || "");
  if (!env.RETELL_KEY || !m || Math.abs(now - Number(m[1])) > 300000) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(env.RETELL_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(m[2].match(/../g).map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", key, sig, enc.encode(raw + m[1]));
}

export function callText(call) {
  const a = call.call_analysis || {};
  const x = a.custom_analysis_data || {};
  const mins = Math.max(1, Math.round(((call.end_timestamp || 0) - (call.start_timestamp || 0)) / 60000));
  const rows = [
    `${yes(x.urgent) ? "URGENT " : ""}Phone call, ${mins} min${call.call_type === "web_call" ? " (test call)" : ""}`,
    call.from_number ? `From: ${line(call.from_number, 20)}` : "",
    x.caller_name ? `Name: ${line(x.caller_name, 80)}` : "",
    x.business ? `Business: ${line(x.business, 120)}` : "",
    x.website ? `Site: ${line(x.website, 120)}` : "",
    x.need ? `Wants: ${line(x.need, 300)}` : "",
    yes(x.wants_call) ? `Asked for a call: ${x.best_time ? line(x.best_time, 120) : "no time given"}. You confirm the time.` : "",
    a.call_summary ? `\n${line(a.call_summary, 900)}` : "",
    a.user_sentiment && a.user_sentiment !== "Unknown" ? `Mood: ${a.user_sentiment}` : "",
    call.disconnection_reason ? `Ended: ${line(String(call.disconnection_reason).replace(/_/g, " "), 60)}` : "",
    call.recording_url ? `Listen: ${call.recording_url}` : "",
  ];
  return rows.filter(Boolean).join("\n");
}

/* ---- Client receptionists ----
   One voice account answers for many shops. A shop's line is known by its agent id:
     KV  agent:<agent_id>  {"business":"Sample Pipe","to":["office@example.test"],"tz":"America/Chicago","included":500,"start":"2026-12-15"}
   A call on a known line is emailed to that shop, never to Telegram in full. A call on any other line
   (Feedwork's own) goes to Telegram as before. Each call leaves one small counting record, no caller details:
     KV  use:<agent_id>:<period>:<call_id>   metadata {s: seconds, b: booked, u: urgent}
   A period is 28 days, counted from the shop's start date. */
const PERIOD_MS = 28 * 86400000;
const CALLS_FROM = "Phone assistant <calls@feedworkstudio.com>";
const yes = (v) => v === true || v === "true";

async function shopFor(env, call) {
  const id = String(call.agent_id || "").slice(0, 80);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
  const shop = await env.LEADS.get(`agent:${id}`, "json");
  if (!shop || !shop.business || !Array.isArray(shop.to) || !shop.to.length || !shop.to.every((t) => EMAIL.test(t))) return null;
  return { included: 500, tz: OREN_TZ, ...shop, id };
}
function periodOf(shop, ms) {
  const start = Date.parse(`${shop.start || "2026-01-01"}T00:00:00Z`);
  return Math.max(0, Math.floor((ms - start) / PERIOD_MS));
}
function periodDays(shop, n) {
  const start = Date.parse(`${shop.start || "2026-01-01"}T00:00:00Z`) + n * PERIOD_MS;
  const day = (ms) => new Date(ms).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  return `${day(start)} to ${day(start + PERIOD_MS - 86400000)}`;
}
async function usage(env, shop, n) {
  const sum = { calls: 0, seconds: 0, booked: 0, urgent: 0 };
  let cursor;
  do {
    const page = await env.LEADS.list({ prefix: `use:${shop.id}:${n}:`, cursor });
    for (const k of page.keys) {
      const m = k.metadata || {};
      sum.calls += 1; sum.seconds += Number(m.s) || 0; sum.booked += m.b ? 1 : 0; sum.urgent += m.u ? 1 : 0;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  sum.minutes = Math.ceil(sum.seconds / 60);
  return sum;
}

export function shopCallMail(shop, call) {
  const a = call.call_analysis || {};
  const x = a.custom_analysis_data || {};
  const secs = Math.max(0, Math.round((Number(call.duration_ms) || ((call.end_timestamp || 0) - (call.start_timestamp || 0))) / 1000));
  const mins = Math.max(1, Math.round(secs / 60));
  const who = line(x.caller_name || "", 80) || line(call.from_number || "", 20) || "a caller";
  const need = line(x.need || "", 300);
  const rows = [
    `${yes(x.urgent) ? "URGENT. " : ""}Call to ${shop.business}, ${mins} min, ${at(new Date(call.start_timestamp || Date.now()).toISOString(), shop.tz)}`,
    "",
    x.caller_name ? `Name:    ${line(x.caller_name, 80)}` : "",
    call.from_number ? `Number:  ${line(call.from_number, 20)}` : "",
    x.callback_number ? `Call back on: ${line(x.callback_number, 30)}` : "",
    x.address ? `Address: ${line(x.address, 200)}` : "",
    need ? `Wants:   ${need}` : "",
    yes(x.booked) ? `Booked:  ${line(x.booked_time || "yes, see your calendar", 120)}` : "",
    yes(x.wants_callback) || yes(x.wants_call) ? `Asked for a call back${x.best_time ? `: ${line(x.best_time, 120)}` : ""}` : "",
    x.language && !/^english$/i.test(x.language) ? `Spoke:   ${line(x.language, 40)}` : "",
    a.call_summary ? `\n${line(a.call_summary, 1200)}` : "",
    call.recording_url ? `\nListen: ${call.recording_url}` : "",
    "",
    "Sent by your phone assistant. To change a price, a fact or your hours, reply to this email in plain words.",
  ];
  return {
    subject: `${yes(x.urgent) ? "URGENT: " : ""}${yes(x.booked) ? "Booked" : "Call"}: ${who}${need ? `, ${line(need, 60)}` : ""}`,
    text: rows.filter((r) => r !== "").join("\n").replace(/\n{3,}/g, "\n\n"),
    secs, booked: yes(x.booked), urgent: yes(x.urgent),
    note: [x.caller_name ? `Name: ${line(x.caller_name, 80)}.` : "", need ? `Last call, ${new Date(call.start_timestamp || Date.now()).toLocaleDateString("en-US", { timeZone: shop.tz, month: "long", day: "numeric" })}: ${need}.` : "", yes(x.booked) && x.booked_time ? `Booked then: ${line(x.booked_time, 120)}.` : "", x.address ? `Address on file: ${line(x.address, 200)}.` : ""].filter(Boolean).join(" "),
  };
}

async function shopMail(env, shop, subject, text) {
  if (!env.RESEND_API_KEY) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: CALLS_FROM, to: shop.to, reply_to: env.LEAD_TO || "consult@feedworkstudio.com", subject, text }),
  });
  return res.ok;
}
async function tellOren(env, text) {
  if (!env.TG_TOKEN || !env.TG_CHAT) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: env.TG_CHAT, text, disable_web_page_preview: true }),
    });
    return res.ok;
  } catch { return false; }
}

async function shopCall(env, shop, call, seen) {
  const m = shopCallMail(shop, call);
  // Not marked as seen unless it reached the shop, so the voice service tries again.
  if (!(await shopMail(env, shop, m.subject, m.text))) return new Response(null, { status: 502 });
  await env.LEADS.put(seen, new Date().toISOString(), { expirationTtl: 30 * 86400 });
  const n = periodOf(shop, call.start_timestamp || Date.now());
  await env.LEADS.put(`use:${shop.id}:${n}:${String(call.call_id).slice(0, 80)}`, "1", { expirationTtl: 120 * 86400, metadata: { s: m.secs, b: m.booked ? 1 : 0, u: m.urgent ? 1 : 0 } });
  // Only for a shop that asked for it: a short note so the same number is not asked everything twice. Gone after 90 days.
  if (shop.memory && m.note && call.from_number) await env.LEADS.put(await callerKey(shop.id, call.from_number), m.note.slice(0, 600), { expirationTtl: 90 * 86400 });
  const u = await usage(env, shop, n);
  // Oren sees that a call happened and the running count, never who called or why.
  await tellOren(env, `${shop.business}: call, ${Math.max(1, Math.round(m.secs / 60))} min, sent to the shop. ${u.minutes} of ${shop.included} min used (${periodDays(shop, n)}).`);
  for (const [mark, share] of [["full", 1], ["most", 0.8]]) {
    if (u.minutes < shop.included * share) continue;
    const key = `warn:${shop.id}:${n}:${mark}`;
    if (await env.LEADS.get(key)) break;
    const text = mark === "full"
      ? `Your phone assistant has now used all ${shop.included} minutes included for ${periodDays(shop, n)}. It keeps answering. Minutes past ${shop.included} are billed as extra minutes, as in your agreement.`
      : `Your phone assistant has used ${u.minutes} of the ${shop.included} minutes included for ${periodDays(shop, n)}. It keeps answering. This is only a heads up.`;
    if (await shopMail(env, shop, `${shop.business}: ${u.minutes} of ${shop.included} minutes used`, text)) await env.LEADS.put(key, new Date().toISOString(), { expirationTtl: 120 * 86400 });
    break;
  }
  return new Response(null, { status: 204 });
}

async function callerKey(agent, number) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${agent}|${String(number).replace(/[^\d+]/g, "")}`));
  return `caller:${[...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/* The voice service asks this the moment a shop's phone rings, before the assistant speaks.
   A number the shop has blocked is declined. A number that called before gets its short note.
   Anything unknown, unsigned or slow: answer plainly with nothing, so the call is never held up. */
async function callStart(request, env) {
  const raw = await request.text();
  if (raw.length > 100_000) return new Response(null, { status: 413 });
  if (!(await signedByVoice(env, raw, request.headers.get("x-retell-signature")))) return new Response(null, { status: 401 });
  let body;
  try { body = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  const c = body && body.call_inbound;
  const empty = { call_inbound: { dynamic_variables: { caller_note: "" } } };
  if (body.event !== "call_inbound" || !c) return json(empty);
  const shop = await shopFor(env, c);
  const from = String(c.from_number || "").replace(/[^\d+]/g, "");
  if (!shop || !from) return json(empty);
  if (Array.isArray(shop.blocked) && shop.blocked.includes(from)) return json({ call_inbound: { reject: true } });
  const note = shop.memory ? await env.LEADS.get(await callerKey(shop.id, from)) : "";
  return json({ call_inbound: { dynamic_variables: { caller_note: note ? line(note, 600) : "" } } });
}

/* Once a day: any shop whose 28 days ended gets its report, once. */
export async function reports(env, now = Date.now()) {
  let cursor, done = 0;
  do {
    const page = await env.LEADS.list({ prefix: "agent:", cursor });
    for (const k of page.keys) {
      const shop = await shopFor(env, { agent_id: k.name.slice(6) });
      if (!shop) continue;
      const last = periodOf(shop, now) - 1;
      if (last < 0 || Date.parse(`${shop.start || "2026-01-01"}T00:00:00Z`) > now) continue;
      const key = `report:${shop.id}:${last}`;
      if (await env.LEADS.get(key)) continue;
      const u = await usage(env, shop, last);
      const over = Math.max(0, u.minutes - shop.included);
      const text = [
        `${shop.business}, ${periodDays(shop, last)}`,
        "",
        `Calls answered:   ${u.calls}`,
        `Booked:           ${u.booked}`,
        `Marked urgent:    ${u.urgent}`,
        `Minutes used:     ${u.minutes} of ${shop.included} included`,
        over ? `Extra minutes:    ${over}` : "",
        "",
        "Every call above was also sent to you when it ended. To change a price, a fact or your hours, reply to this email in plain words.",
      ].filter((r, i, all) => r !== "" || all[i - 1] !== "").join("\n");
      if (!(await shopMail(env, shop, `${shop.business}: your last 4 weeks of calls`, text))) continue;
      await env.LEADS.put(key, new Date(now).toISOString(), { expirationTtl: 400 * 86400 });
      await tellOren(env, `${shop.business}: 4-week report sent. ${u.calls} calls, ${u.booked} booked, ${u.minutes} min${over ? `, ${over} extra minutes to bill` : ""}.`);
      done += 1;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return done;
}

async function postCall(request, env) {
  const raw = await request.text();
  if (raw.length > 2_000_000) return new Response(null, { status: 413 });
  if (!(await signedByVoice(env, raw, request.headers.get("x-retell-signature")))) return new Response(null, { status: 401 });
  let body;
  try { body = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  const call = body && body.call;
  if (body.event !== "call_analyzed" || !call || !call.call_id) return new Response(null, { status: 204 });
  const seen = `call:${String(call.call_id).slice(0, 80)}`;
  if (await env.LEADS.get(seen)) return new Response(null, { status: 204 });
  const shop = await shopFor(env, call);
  if (shop) return shopCall(env, shop, call, seen);
  if (!env.TG_TOKEN || !env.TG_CHAT) return new Response(null, { status: 503 });
  const res = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: env.TG_CHAT, text: callText(call), disable_web_page_preview: true }),
  });
  // Not marked as seen unless it reached the phone, so the voice service tries again.
  if (!res.ok) return new Response(null, { status: 502 });
  await env.LEADS.put(seen, new Date().toISOString(), { expirationTtl: 30 * 86400 });
  return new Response(null, { status: 204 });
}

function secured(response) {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY)) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(reports(env).catch((err) => console.error("reports failed", err && err.message)));
  },
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/lead") {
      if (request.method !== "POST") return secured(json({ ok: false, error: "Use POST." }, 405));
      try {
        return secured(await postLead(request, env));
      } catch (err) {
        console.error("lead failed", err && err.message);
        return secured(json({ ok: false, error: "Your request could not be sent." }, 500));
      }
    }

    if (url.pathname === "/api/call") {
      if (request.method !== "POST") return secured(json({ ok: false, error: "Use POST." }, 405));
      try {
        return secured(await postCall(request, env));
      } catch (err) {
        console.error("call failed", err && err.message);
        return secured(new Response(null, { status: 500 }));
      }
    }

    if (url.pathname === "/api/call-start") {
      if (request.method !== "POST") return secured(json({ ok: false, error: "Use POST." }, 405));
      try {
        return secured(await callStart(request, env));
      } catch (err) {
        console.error("call start failed", err && err.message);
        return secured(json({ call_inbound: { dynamic_variables: { caller_note: "" } } }));
      }
    }

    if (url.pathname === "/api/score/idea") {
      if (request.method !== "POST") return secured(json({ ok: false, error: "Use POST." }, 405));
      try {
        return secured(await postIdea(request, env));
      } catch (err) {
        console.error("idea failed", err && err.message);
        return secured(json({ ok: false, error: "That could not be sent just now." }, 500));
      }
    }

    if (url.pathname === "/api/score/shot") {
      if (request.method !== "GET") return secured(json({ ok: false, error: "Use GET." }, 405));
      try {
        return secured(await getShot(request, env));
      } catch (err) {
        console.error("shot route failed", err && err.message);
        return secured(json({ ok: false, error: "No picture just now." }, 503));
      }
    }

    if (url.pathname === "/api/score") {
      if (request.method !== "POST") return secured(json({ ok: false, error: "Use POST." }, 405));
      try {
        return secured(await postScore(request, env));
      } catch (err) {
        console.error("score failed", err && err.message);
        return secured(json({ ok: false, error: "The score could not be run just now." }, 500));
      }
    }

    // Phones capitalize the first letter, so /Leads works too.
    if (/^\/leads\/?$/i.test(url.pathname)) return secured(await leadsPage(request, env));

    return env.ASSETS.fetch(request);
  },
};
