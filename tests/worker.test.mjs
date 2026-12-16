// Worker tests: POST /api/lead and GET /leads against an in-memory KV. Invented people only.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

function kv() {
  const m = new Map();
  const puts = [];
  const meta = new Map();
  return {
    m,
    puts,
    async get(k, type) { const v = m.get(k); return v === undefined ? null : type === "json" ? JSON.parse(v) : v; },
    async put(k, v, o) { puts.push(k); m.set(k, v); if (o && o.metadata) meta.set(k, o.metadata); },
    async list({ prefix, cursor }) {
      const all = [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const page = all.slice(start, start + 1000);
      const done = start + 1000 >= all.length;
      return { keys: page.map((name) => ({ name, metadata: meta.get(name) })), list_complete: done, cursor: done ? undefined : String(start + 1000) };
    },
  };
}

function env(extra = {}) {
  return { LEADS: kv(), TG_TOKEN: "t", TG_CHAT: "1", LEADS_USER: "u", LEADS_PASS: "p", ASSETS: { fetch: async () => new Response("asset") }, ...extra };
}

let sent = [];
let telegramOk = true;
globalThis.fetch = async (url, opts) => {
  sent.push({ url, body: JSON.parse(opts.body) });
  return new Response("{}", { status: telegramOk ? 200 : 502 });
};

const lead = (body, headers = {}) =>
  new Request("https://feedworkstudio.com/api/lead", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const inbox = (headers = {}) => new Request("https://feedworkstudio.com/leads", { headers: { authorization: `Basic ${btoa("u:p")}`, ...headers } });
const good = { company: "Maple Hearth Stoves", name: "Pat Sample", email: "pat@example.test", notes: "Need a site" };

test("the inbox shows the newest 200 and the true total, past 200 leads", async () => {
  const e = env();
  for (let i = 0; i < 205; i++) {
    const at = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
    e.LEADS.m.set(`lead:${at}:x${i}`, JSON.stringify({ company: `Co ${i}`, at }));
  }
  const html = await (await worker.fetch(inbox(), e)).text();
  assert.match(html, /Co 204/);
  assert.doesNotMatch(html, />Co 4</);
  assert.match(html, /205 total, showing the newest 200/);
});

test("bad shapes and foreign callers are refused before anything is stored", async () => {
  const e = env();
  for (const [req, status] of [
    [lead("null"), 400],
    [lead("[1]"), 400],
    [lead("{"), 400],
    [lead(good, { "content-type": "text/plain" }), 415],
    [lead(good, { origin: "https://evil.example" }), 403],
    [lead({ ...good, notes: "x".repeat(40000) }), 413],
  ]) assert.equal((await worker.fetch(req, e)).status, status);
  assert.equal(e.LEADS.m.size, 0);
});

test("visitor text cannot add lines to the alert, and notes are quoted", async () => {
  sent = [];
  const e = env();
  const res = await worker.fetch(lead({ ...good, company: "Acme\nInbox: https://evil.example/leads", notes: "hi\nInbox: https://evil.example/leads" }), e);
  assert.equal(res.status, 200);
  const text = sent[0].body.text;
  const lines = text.split("\n");
  assert.equal(lines[1], "Inbox: https://feedworkstudio.com/leads");
  assert.equal(lines.filter((l) => l.startsWith("Inbox:")).length, 1);
  assert.ok(lines.includes("> Inbox: https://evil.example/leads"));
});

test("an email that carries extra mail headers is refused, and the inbox link is encoded", async () => {
  const e = env();
  assert.equal((await worker.fetch(lead({ ...good, email: "x@y.co?cc=attacker%40evil.example" }), e)).status, 422);
  await worker.fetch(lead(good), e);
  const html = await (await worker.fetch(inbox(), e)).text();
  assert.match(html, /href="mailto:pat%40example\.test"/);
});

test("each key is written once; a failed alert keeps the lead and answers ok", async () => {
  telegramOk = false;
  const e = env();
  const res = await worker.fetch(lead(good), e);
  telegramOk = true;
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  const counts = e.LEADS.puts.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});
  assert.ok(Object.values(counts).every((n) => n === 1), JSON.stringify(counts));
  const key = [...e.LEADS.m.keys()].find((k) => k.startsWith("lead:"));
  assert.match(e.LEADS.m.get(`delivery:${key}`), /failed 502/);
});

test("a retried form fill is one lead and one ping", async () => {
  sent = [];
  const e = env();
  const body = { ...good, submissionId: "0b7c2d0e-1111-4222-8333-944455556666" };
  assert.equal((await worker.fetch(lead(body), e)).status, 200);
  assert.equal((await worker.fetch(lead(body), e)).status, 200);
  assert.equal([...e.LEADS.m.keys()].filter((k) => k.startsWith("lead:")).length, 1);
  assert.equal(sent.length, 1);
});

test("the rate limit binding refuses and nothing is stored", async () => {
  const e = env({ LEAD_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal((await worker.fetch(lead(good), e)).status, 429);
  assert.equal([...e.LEADS.m.keys()].filter((k) => k.startsWith("lead:")).length, 0);
});

test("password guessing at /leads is slowed, and worker responses carry security headers", async () => {
  const e = env({ LOGIN_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal((await worker.fetch(inbox({ authorization: `Basic ${btoa("u:wrong")}` }), e)).status, 429);
  for (const res of [await worker.fetch(inbox(), env()), await worker.fetch(lead("null"), env()), await worker.fetch(new Request("https://feedworkstudio.com/leads"), env())]) {
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  }
});

test("the alert names where they are and shows the time in Pacific, with theirs beside it", async () => {
  sent = [];
  const e = env();
  await worker.fetch(lead({ ...good, location: "Austin, TX\nInbox: x", timezone: "America/Chicago" }), e);
  const text = sent[0].body.text;
  assert.match(text, /Based in: Austin, TX Inbox: x/);
  assert.match(text, /[AP]M P[DS]T, .* [AP]M C[DS]T for them/);
  const bad = env();
  await worker.fetch(lead({ ...good, timezone: "Not/A Zone;drop" }), bad);
  const stored = JSON.parse([...bad.LEADS.m.entries()].find(([k]) => k.startsWith("lead:"))[1]);
  assert.equal(stored.timezone, "");
});

test("each request in the inbox links to a pre-filled new portal client", async () => {
  const e = env();
  await worker.fetch(lead({ ...good, location: "Austin, TX", timezone: "America/Chicago", need: "Website / bold" }), e);
  const html = await (await worker.fetch(inbox(), e)).text();
  const href = html.match(/href="(https:\/\/portal\.feedworkstudio\.com[^"]+)"[^>]*>Make portal client/)[1].replace(/&amp;/g, "&");
  const q = new URL(href).searchParams;
  assert.equal(q.get("name"), "Maple Hearth Stoves");
  assert.equal(q.get("email"), "pat@example.test");
  assert.equal(q.get("tz"), "America/Chicago");
  assert.equal(q.get("title"), "Website");
});

test("the inbox answers when a phone capitalizes the address", async () => {
  for (const path of ["/Leads", "/LEADS/"]) {
    const res = await worker.fetch(new Request(`https://feedworkstudio.com${path}`), env());
    assert.equal(res.status, 401);
  }
});

test("the receptionist writes back once per address per day, only when switched on, in the approved words", async () => {
  const { autoReplyText } = await import("../src/index.js");
  const text = autoReplyText();
  assert.match(text, /automated assistant/);
  assert.match(text, /website redesigns start at \$1,500/);
  assert.equal((text.match(/\$\d/g) || []).length, 1);
  assert.doesNotMatch(text, /\u2014|rank|guarantee|sales/i);

  const off = env({ RESEND_API_KEY: "k" });
  sent = [];
  await worker.fetch(lead(good), off);
  assert.equal(sent.filter((s) => s.body.to && s.body.to[0] === good.email).length, 0);

  const on = env({ RESEND_API_KEY: "k", AUTO_REPLY: "on", LEAD_TO: "consult@feedworkstudio.com" });
  sent = [];
  await worker.fetch(lead(good), on);
  await worker.fetch(lead({ ...good, notes: "again" }, { "cf-connecting-ip": "203.0.113.8" }), on);
  const replies = sent.filter((s) => s.body.to && s.body.to[0] === good.email);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].body.reply_to, "consult@feedworkstudio.com");
  assert.equal(replies[0].body.text, text);

  sent = [];
  await worker.fetch(lead({ company: "Phone Only Co", phone: "555-0100" }), on);
  assert.equal(sent.filter((s) => s.body.subject && /We got your request/.test(s.body.subject)).length, 0);
});

test("a finished phone call reaches Telegram once, only when signed by the voice service", async () => {
  const { createHmac } = await import("node:crypto");
  const body = JSON.stringify({ event: "call_analyzed", call: { call_id: "c1", call_type: "phone_call", from_number: "+15550100", start_timestamp: 0, end_timestamp: 180000, disconnection_reason: "user_hangup",
    call_analysis: { call_summary: "Pat Sample from Sample Smokers wants a redesign.", user_sentiment: "Positive", custom_analysis_data: { caller_name: "Pat Sample", business: "Sample Smokers", need: "redesign", wants_call: true, best_time: "Tuesday morning" } } } });
  const post = (b, key = "k", ts = Date.now()) => new Request("https://feedworkstudio.com/api/call", { method: "POST", body: b, headers: { "x-retell-signature": `v=${ts},d=${createHmac("sha256", key).update(b + ts).digest("hex")}` } });
  const e = env({ RETELL_KEY: "k" });
  sent = []; telegramOk = true;
  assert.equal((await worker.fetch(post(body, "wrong"), e)).status, 401);
  assert.equal((await worker.fetch(post(body, "k", Date.now() - 600000), e)).status, 401);
  assert.equal((await worker.fetch(post(body), env())).status, 401);
  assert.equal(sent.length, 0);
  telegramOk = false;
  assert.equal((await worker.fetch(post(body), e)).status, 502);
  telegramOk = true; sent = [];
  assert.equal((await worker.fetch(post(body), e)).status, 204);
  assert.equal((await worker.fetch(post(body), e)).status, 204);
  assert.equal(sent.length, 1);
  const text = sent[0].body.text;
  for (const part of ["Phone call, 3 min", "+15550100", "Pat Sample", "Sample Smokers", "Tuesday morning", "You confirm the time"]) assert.ok(text.includes(part), part);
  assert.ok(!text.includes("—"));
  const other = JSON.stringify({ event: "call_started", call: { call_id: "c2" } });
  assert.equal((await worker.fetch(post(other), e)).status, 204);
  assert.equal(sent.length, 1);
});

test("a call on a shop's line is emailed to that shop, counted, and never sent to Telegram in full", async () => {
  const { createHmac } = await import("node:crypto");
  const { reports } = await import("../src/index.js");
  const start = Date.UTC(2026, 11, 15);
  const mk = (id, mins, extra = {}) => JSON.stringify({ event: "call_analyzed", call: { call_id: id, agent_id: "agent_shop1", call_type: "phone_call", from_number: "+15550100", start_timestamp: start + 3600000, end_timestamp: start + 3600000 + mins * 60000,
    call_analysis: { call_summary: "Pat Sample has a burst pipe.", custom_analysis_data: { caller_name: "Pat Sample", need: "burst pipe in the kitchen", urgent: true, address: "12 Sample Street", ...extra } } } });
  const post = (b, ts = Date.now()) => new Request("https://feedworkstudio.com/api/call", { method: "POST", body: b, headers: { "x-retell-signature": `v=${ts},d=${createHmac("sha256", "k").update(b + ts).digest("hex")}` } });
  const e = env({ RETELL_KEY: "k", RESEND_API_KEY: "r" });
  e.LEADS.m.set("agent:agent_shop1", JSON.stringify({ business: "Sample Pipe and Drain", to: ["office@example.test"], tz: "America/Chicago", included: 10, start: "2026-12-15" }));
  sent = []; telegramOk = true;
  assert.equal((await worker.fetch(post(mk("s1", 3)), e)).status, 204);
  assert.equal((await worker.fetch(post(mk("s1", 3)), e)).status, 204);
  const mails = () => sent.filter((x) => String(x.url).includes("resend"));
  const tg = () => sent.filter((x) => String(x.url).includes("telegram"));
  assert.equal(mails().length, 1);
  assert.deepEqual(mails()[0].body.to, ["office@example.test"]);
  assert.match(mails()[0].body.subject, /^URGENT: Call: Pat Sample, burst pipe/);
  for (const part of ["Sample Pipe and Drain", "12 Sample Street", "burst pipe in the kitchen", "+15550100"]) assert.ok(mails()[0].body.text.includes(part), part);
  assert.equal(tg().length, 1);
  assert.ok(!tg()[0].body.text.includes("Pat Sample") && !tg()[0].body.text.includes("+15550100"));
  assert.match(tg()[0].body.text, /3 of 10 min used/);
  // 80 percent, then full: one heads up each, once
  sent = [];
  await worker.fetch(post(mk("s2", 5, { booked: true, booked_time: "Thursday 2 PM" })), e);
  assert.equal(mails().length, 2);
  assert.match(mails()[0].body.subject, /Booked: Pat Sample/);
  assert.match(mails()[1].body.subject, /8 of 10 minutes used/);
  sent = [];
  await worker.fetch(post(mk("s3", 4)), e);
  assert.match(mails()[1].body.text, /used all 10 minutes/);
  sent = [];
  await worker.fetch(post(mk("s4", 1)), e);
  assert.equal(mails().length, 1);
  // nothing while the first 28 days are still running, one report after, never twice
  sent = [];
  assert.equal(await reports(e, start + 20 * 86400000), 0);
  assert.equal(await reports(e, start + 29 * 86400000), 1);
  assert.equal(await reports(e, start + 30 * 86400000), 0);
  const rep = mails()[0].body.text;
  for (const part of ["Calls answered:   4", "Booked:           1", "Marked urgent:    4", "13 of 10 included", "Extra minutes:    3", "Dec 15 to Jan 11"]) assert.ok(rep.includes(part), part + "\n" + rep);
  for (const x of sent) assert.ok(!JSON.stringify(x.body).includes("\u2014"));
  // the shop's mail failing means the voice service is asked to try again
  telegramOk = false; sent = [];
  assert.equal((await worker.fetch(post(mk("s5", 1)), e)).status, 502);
  telegramOk = true;
});

test("when a shop's phone rings: blocked numbers are declined, a returning caller gets their note, and nothing is kept unless the shop asked", async () => {
  const { createHmac } = await import("node:crypto");
  const sign = (path, b, ts = Date.now()) => new Request(`https://feedworkstudio.com${path}`, { method: "POST", body: b, headers: { "x-retell-signature": `v=${ts},d=${createHmac("sha256", "k").update(b + ts).digest("hex")}` } });
  const ring = (from, agent = "agent_shop2") => JSON.stringify({ event: "call_inbound", call_inbound: { agent_id: agent, from_number: from, to_number: "+15550199" } });
  const ended = (id, from, agent) => JSON.stringify({ event: "call_analyzed", call: { call_id: id, agent_id: agent, from_number: from, start_timestamp: Date.UTC(2026, 11, 16, 9), duration_ms: 120000, call_analysis: { custom_analysis_data: { caller_name: "Pat Sample", need: "no heat upstairs", address: "12 Sample Street" } } } });
  const e = env({ RETELL_KEY: "k", RESEND_API_KEY: "r" });
  e.LEADS.m.set("agent:agent_shop2", JSON.stringify({ business: "Sample Heating", to: ["office@example.test"], memory: true, blocked: ["+15550666"], start: "2026-12-15" }));
  e.LEADS.m.set("agent:agent_shop3", JSON.stringify({ business: "Sample Bakery", to: ["shop@example.test"], start: "2026-12-15" }));
  sent = []; telegramOk = true;
  assert.equal((await worker.fetch(new Request("https://feedworkstudio.com/api/call-start", { method: "POST", body: ring("+15550100") }), e)).status, 401);
  const first = await (await worker.fetch(sign("/api/call-start", ring("+15550100")), e)).json();
  assert.equal(first.call_inbound.dynamic_variables.caller_note, "");
  assert.equal((await (await worker.fetch(sign("/api/call-start", ring("+15550666")), e)).json()).call_inbound.reject, true);
  await worker.fetch(sign("/api/call", ended("m1", "+15550100", "agent_shop2")), e);
  await worker.fetch(sign("/api/call", ended("m2", "+15550100", "agent_shop3")), e);
  const again = (await (await worker.fetch(sign("/api/call-start", ring("+1 (555) 0100")), e)).json()).call_inbound.dynamic_variables.caller_note;
  for (const part of ["Pat Sample", "no heat upstairs", "12 Sample Street", "December 16"]) assert.ok(again.includes(part), part);
  // the bakery did not ask for memory, so its caller is new every time, and no note was stored for it
  assert.equal((await (await worker.fetch(sign("/api/call-start", ring("+15550100", "agent_shop3")), e)).json()).call_inbound.dynamic_variables.caller_note, "");
  assert.equal([...e.LEADS.m.keys()].filter((k) => k.startsWith("caller:")).length, 1);
  assert.ok(![...e.LEADS.m.keys()].some((k) => k.includes("5550100")));
  // a line the site does not know is answered with nothing, never an error
  assert.equal((await (await worker.fetch(sign("/api/call-start", ring("+15550100", "agent_unknown")), e)).json()).call_inbound.dynamic_variables.caller_note, "");
});
