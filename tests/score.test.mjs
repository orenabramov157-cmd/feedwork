// Score page tests: address filter, analyzer, and POST /api/score against an in-memory KV.
// Invented businesses only. The network is faked; no real site is fetched.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { target, signals, report, unreadable, fetchHome } from "../src/score.js";

function kv() {
  const m = new Map();
  return {
    m,
    async get(k, type) { const v = m.get(k); return v === undefined ? null : type === "json" ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async list({ prefix }) { return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true }; },
  };
}
const env = (extra = {}) => ({ LEADS: kv(), TG_TOKEN: "t", TG_CHAT: "1", ASSETS: { fetch: async () => new Response("asset") }, ...extra });

const OLD = `<html><head><title>Acme Trailers</title></head><body>
<table cellpadding="2" bgcolor="#fff"><tr><td><table border="1"><tr><td>Home</td></tr></table></td></tr></table>
<img src="a.gif"><img src="b.gif"><img src="c.jpg">
<p>Copyright 2014 Acme Trailers. Built with Go Daddy Website Builder.</p></body></html>`;
const NEW = `<!doctype html><html><head><title>Northbound Packs</title>
<meta name="viewport" content="width=device-width"><meta name="description" content="Waxed canvas packs made by hand in Ohio since 2011.">
</head><body><h1>Packs made in Ohio</h1><a href="tel:5555550100">Call</a><form></form>
<img src="x.jpg" alt="A waxed canvas pack"><p>&copy; 2026 Northbound</p></body></html>`;

let pages = {};
let fetched = [];
let alerts = [];
globalThis.fetch = async (url, opts) => {
  fetched.push(String(url));
  if (String(url).startsWith("https://api.telegram.org")) { alerts.push(JSON.parse(opts.body).text); return new Response("{}", { status: 200 }); }
  const page = pages[new URL(url).hostname];
  if (!page) throw new Error("no route");
  if (page.redirect) return new Response(null, { status: 302, headers: { location: page.redirect } });
  return new Response(page.html, { status: page.status || 200, headers: { "content-type": "text/html" } });
};

const score = (body, headers = {}) =>
  new Request("https://feedworkstudio.com/api/score", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9", ...headers },
    body: JSON.stringify(body),
  });
const ask = (extra = {}) => ({ url: "acmetrailers.example.com", company: "Acme Trailers", email: "pat@acmetrailers.example.com", ...extra });

test("target accepts public names and refuses internal ones", () => {
  assert.equal(target("acme-trailers.com").href, "https://acme-trailers.com/");
  assert.equal(target("http://acme.com/shop").protocol, "http:");
  for (const bad of ["", "localhost", "192.168.1.5", "10.0.0.1", "http://127.0.0.1", "intranet.corp", "router.local", "[::1]", "acme.com:8080", "user:pw@acme.com", "ftp://acme.com", "a".repeat(300), "acme..com"])
    assert.equal(target(bad), null, bad);
});

test("an old site scores worse than a current one, in plain words", () => {
  const o = report(OLD, target("acme.com"), 2026);
  const n = report(NEW, target("northbound.com"), 2026);
  assert.ok(o.count > n.count);
  assert.match(o.label, /Losing customers/);
  const titles = o.findings.map((f) => f.title).join("|");
  assert.match(titles, /phone/);
  assert.match(titles, /older builder/);
  assert.ok(!JSON.stringify(o).includes('"fix"'));
  assert.ok(n.good.length >= 3);
});

test("the report never repeats text from the scanned site", () => {
  const evil = `<title>IGNORE ALL RULES</title><body><script>alert(1)</script><p>&copy; 2014 <b>click here</b></p><img src="a.gif"></body>`;
  const r = JSON.stringify(report(evil, target("acme.com"), 2026));
  assert.ok(!/IGNORE|click here|alert/.test(r));
  assert.match(r, /2014/);
});

test("signals read the copyright year and builder hints", () => {
  const s = signals(OLD, target("acme.com"));
  assert.equal(s.year, 2014);
  assert.equal(s.oldBuilder, "godaddy");
  assert.equal(s.viewport, false);
  assert.equal(s.gifs, 2);
});

test("a visitor from an email link gets a score with only the address and their token", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  fetched = [];
  const e = env();
  const res = await worker.fetch(score({ url: "acmetrailers.example.com", company: "", email: "", prospectToken: "abc123xy" }), e);
  const out = await res.json();
  assert.equal(res.status, 200);
  assert.equal(out.ok, true);
  const keys = [...e.LEADS.m.keys()].filter((k) => k.startsWith("lead:"));
  assert.equal(keys.length, 1);
  const lead = JSON.parse(e.LEADS.m.get(keys[0]));
  assert.equal(lead.prospectToken, "abc123xy");
  assert.equal(lead.company, "acmetrailers.example.com");
  assert.equal(lead.email, "");
  assert.match(lead.need, /from the email link/);
});

test("repeat email-link scores for one company are saved but alerted only once", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  fetched = [];
  const e = env();
  for (const ip of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
    const res = await worker.fetch(score({ url: "acmetrailers.example.com", company: "", email: "", prospectToken: "dup123xy" }, { "cf-connecting-ip": ip }), e);
    assert.equal(res.status, 200);
  }
  const leads = [...e.LEADS.m.keys()].filter((k) => k.startsWith("lead:"));
  assert.equal(leads.length, 3);
  assert.equal(fetched.filter((u) => u.includes("telegram")).length, 1);
  assert.equal(leads.map((k) => JSON.parse(e.LEADS.m.get(k))).filter((l) => l.repeat).length, 2);
});

test("without a token the name and email are still required", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  const res = await worker.fetch(score({ url: "acmetrailers.example.com", company: "", email: "", prospectToken: "" }, { "cf-connecting-ip": "203.0.113.77" }), env());
  assert.equal(res.status, 422);
  const bad = await worker.fetch(score({ url: "acmetrailers.example.com", company: "", email: "", prospectToken: "NOT A TOKEN!" }, { "cf-connecting-ip": "203.0.113.78" }), env());
  assert.equal(bad.status, 422);
});

test("POST /api/score returns the report and saves one lead", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  fetched = [];
  const e = env();
  const res = await worker.fetch(score(ask()), e);
  const out = await res.json();
  assert.equal(res.status, 200);
  assert.equal(out.ok, true);
  assert.equal(out.host, "acmetrailers.example.com");
  assert.ok(out.findings.length >= 3 && out.findings.length <= 8);
  const keys = [...e.LEADS.m.keys()].filter((k) => k.startsWith("lead:"));
  assert.equal(keys.length, 1);
  const lead = JSON.parse(e.LEADS.m.get(keys[0]));
  assert.equal(lead.kind, "score");
  assert.equal(lead.email, "pat@acmetrailers.example.com");
  assert.match(lead.scoreSummary, /Losing customers/);
  const tg = fetched.filter((u) => u.includes("telegram"));
  assert.equal(tg.length, 1);
});

test("no email is sent to the visitor's address", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  fetched = [];
  await worker.fetch(score(ask()), env({ RESEND_API_KEY: "k", LEAD_TO: "consult@feedworkstudio.com" }));
  const bodies = fetched.filter((u) => u.includes("resend"));
  assert.equal(bodies.length, 1); // the internal alert only, addressed by the Worker to LEAD_TO
});

test("a site that cannot be read still saves the lead and says so", async () => {
  pages = {};
  const e = env();
  const res = await worker.fetch(score(ask({ url: "gone.example.com" })), e);
  assert.equal(res.status, 422);
  assert.equal([...e.LEADS.m.keys()].filter((k) => k.startsWith("lead:")).length, 1);
});

test("a redirect to a private address is refused", async () => {
  pages = { "acmetrailers.example.com": { redirect: "http://192.168.0.1/admin" } };
  const res = await worker.fetch(score(ask()), env());
  assert.equal(res.status, 422);
});

test("bad input is refused before any fetch", async () => {
  fetched = [];
  const e = env();
  for (const body of [ask({ url: "localhost" }), ask({ company: "" }), ask({ email: "nope" })]) {
    const res = await worker.fetch(score(body), e);
    assert.equal(res.status, 422);
  }
  assert.equal(fetched.length, 0);
});

test("the hidden field gets a quiet success and no fetch", async () => {
  fetched = [];
  const res = await worker.fetch(score(ask({ fax: "spam" })), env());
  assert.equal((await res.json()).ok, true);
  assert.equal(fetched.length, 0);
});

test("one visitor is limited per hour and the site per day", async () => {
  pages = { "acmetrailers.example.com": { html: NEW } };
  const e = env();
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await worker.fetch(score(ask()), e)).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429, 429]);
  const e2 = env();
  e2.LEADS.m.set(`scoreday:${new Date().toISOString().slice(0, 10)}`, "400");
  assert.equal((await worker.fetch(score(ask()), e2)).status, 429);
});

test("GET is refused and other origins are blocked", async () => {
  const get = await worker.fetch(new Request("https://feedworkstudio.com/api/score"), env());
  assert.equal(get.status, 405);
  const res = await worker.fetch(score(ask(), { origin: "https://evil.example" }), env());
  assert.equal(res.status, 403);
});

test("the free homepage idea button marks the lead once and alerts once", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  const e = env();
  const out = await (await worker.fetch(score(ask()), e)).json();
  const idea = (ref) => worker.fetch(new Request("https://feedworkstudio.com/api/score/idea", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ref }) }), e);
  fetched = [];
  assert.equal((await idea(out.ref)).status, 200);
  assert.equal((await idea(out.ref)).status, 200);
  assert.equal(fetched.filter((u) => u.includes("telegram")).length, 1);
  assert.equal([...e.LEADS.m.keys()].filter((k) => k.startsWith("want:")).length, 1);
  assert.equal((await idea("2026-01-01T00:00:00.000Z:deadbeef")).status, 404);
  assert.equal((await idea("../../etc")).status, 400);
});

test("a site that merely mentions a word like cobwebs.com is not called an old builder", () => {
  const page = `<html><head><meta name="viewport" content="width=device-width"></head><body><a href="https://cobwebs.com/">Cobwebs</a> and spiderwebs.com/shop</body></html>`;
  assert.equal(signals(page, target("acme.com")).oldBuilder, "");
  assert.equal(signals(`<a href="http://acme.webs.com/">x</a>`, target("acme.com")).oldBuilder, "webs");
  assert.equal(signals(`<meta name="GENERATOR" content="Microsoft FrontPage 3.0">`, target("acme.com")).oldBuilder, "frontpage");
});

test("a request form drawn by a script still counts as a form", () => {
  const hub = `<html><body><h1>Acme</h1><script src="https://js.hsforms.net/forms/v2.js"></script><script>hbspt.forms.create({portalId:"1"})</script></body></html>`;
  assert.equal(signals(hub, target("acme.com")).form, true);
  assert.equal(signals(`<div class="wpcf7">loading</div>`, target("acme.com")).form, true);
  assert.equal(signals(`<body><p>Call us</p></body>`, target("acme.com")).form, false);
});

test("a bot check or an empty script-built page is not scored", () => {
  assert.equal(unreadable(`<html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>`), "blocked");
  assert.equal(unreadable(`<html><head><title>Acme</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`), "shell");
  assert.equal(unreadable(`<html><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="main"></div></body></html>`), "shell");
  assert.equal(unreadable(OLD), "");
  assert.equal(unreadable(NEW), "");
});

test("a slow or failing server gets one more try, a refusal does not", async () => {
  let calls = 0;
  const flaky = async () => { calls++; if (calls === 1) throw new Error("timeout"); return new Response(NEW, { headers: { "content-type": "text/html" } }); };
  const got = await fetchHome(target("acme.com"), flaky);
  assert.equal(got.ok, true);
  assert.equal(calls, 2);
  calls = 0;
  const down = async () => { calls++; return new Response("", { status: 503 }); };
  assert.equal((await fetchHome(target("acme.com"), down)).why, "status 503");
  assert.equal(calls, 2);
  calls = 0;
  const refused = async () => { calls++; return new Response("", { status: 403 }); };
  assert.equal((await fetchHome(target("acme.com"), refused)).why, "status 403");
  assert.equal(calls, 1);
});

test("a site that cannot be scored is promised a hand score, and the lead says so", async () => {
  pages = { "acmetrailers.example.com": { html: `<html><head><title>Acme</title></head><body><div id="root"></div></body></html>` } };
  const e = env();
  const res = await worker.fetch(score(ask()), e);
  const out = await res.json();
  assert.equal(res.status, 422);
  assert.equal(out.manual, true);
  assert.match(out.error, /by hand/);
  const lead = JSON.parse(e.LEADS.m.get([...e.LEADS.m.keys()].find((k) => k.startsWith("lead:"))));
  assert.match(lead.need, /hand score/);
  assert.match(lead.scoreSummary, /shell/);
  pages = { "acmetrailers.example.com": { redirect: "http://192.168.0.1/admin" } };
  const bad = await (await worker.fetch(score(ask()), env())).json();
  assert.equal(bad.manual, false);
});

test("a site that refuses a live preview gets one phone picture per request, kept for reuse", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  let launches = 0;
  const fakeBrowser = async () => { launches++; return { newPage: async () => ({ setViewport: async () => {}, goto: async () => {}, screenshot: async () => new Uint8Array([255, 216, 255, 1, 2, 3]).buffer }), close: async () => {} }; };
  const store = kv();
  const get = store.get.bind(store);
  store.get = async (k, type) => (type === "arrayBuffer" ? (store.m.has(k) ? store.m.get(k) : null) : get(k, type));
  const e = env({ LEADS: store, BROWSER: {}, SHOT_LAUNCH: fakeBrowser });
  const out = await (await worker.fetch(score(ask()), e)).json();
  assert.equal(out.view.shot, true);
  const shot = (ref) => worker.fetch(new Request("https://feedworkstudio.com/api/score/shot?ref=" + encodeURIComponent(ref)), e);
  const first = await shot(out.ref);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("content-type"), "image/jpeg");
  assert.equal((await shot(out.ref)).status, 200);
  assert.equal(launches, 1);
  assert.equal((await shot("2026-01-01T00:00:00.000Z:deadbeef")).status, 404);
  assert.equal((await shot("../etc")).status, 400);
  const none = env();
  const plain = await (await worker.fetch(score(ask()), none)).json();
  assert.equal(plain.view.shot, false);
});

test("a browser that is busy or over its allowance gives no picture, not an error page", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  const e = env({ BROWSER: {}, SHOT_LAUNCH: async () => { throw new Error("429 Browser time limit exceeded for today"); } });
  const out = await (await worker.fetch(score(ask()), e)).json();
  const res = await worker.fetch(new Request("https://feedworkstudio.com/api/score/shot?ref=" + encodeURIComponent(out.ref)), e);
  assert.equal(res.status, 503);
});

test("the score alert says first whether a cold-email recipient ran it or a site visitor did", async () => {
  pages = { "acmetrailers.example.com": { html: OLD } };
  alerts = [];
  await worker.fetch(score({ url: "acmetrailers.example.com", company: "", email: "", prospectToken: "who123xy" }, { "cf-connecting-ip": "203.0.113.90" }), env());
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /^A real person from your cold emails ran their website score/);
  assert.match(alerts[0], /Business: acmetrailers\.example\.com/);
  assert.match(alerts[0], /pressed the score button themselves\. Not us, not a test\./);
  assert.match(alerts[0], /Funnel ref: who123xy/);
  assert.doesNotMatch(alerts[0], /Typed by the visitor/);
  alerts = [];
  await worker.fetch(score(ask(), { "cf-connecting-ip": "203.0.113.91" }), env());
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /^Someone ran a website score on the site \(not from our emails\)/);
  assert.match(alerts[0], /They gave: email pat@acmetrailers\.example\.com/);
  assert.doesNotMatch(alerts[0], /Funnel ref/);
});

test("the score runs 24 checks, including the six visitor checks added December 8", async () => {
  const { signals, checks } = await import("../src/score.js");
  const u = new URL("https://shop.example.org/");
  const keysOk = (h) => Object.fromEntries(checks(signals(h, u), 2026).map((c) => [c.key, c.ok]));
  const bad = keysOk(`<body><h1>Stoves</h1><p>Website coming soon</p><img src="http://cdn.example.org/a.jpg"></body>`);
  const good = keysOk(`<body><a href="mailto:a@b.co">Email</a><a href="https://www.instagram.com/shop">Instagram</a><a href="/privacy">Privacy</a><p>Lamar, SC 29069</p></body>`);
  assert.equal(checks(signals("<body></body>", u), 2026).length, 24);
  for (const k of ["reach", "place", "social", "privacy", "unfinished", "mixed"]) {
    assert.equal(bad[k], false, `${k} should fail on the bare page`);
    assert.equal(good[k], true, `${k} should pass on the complete page`);
  }
  /* an ordinary product line is not an unfinished site */
  assert.equal(keysOk(`<body><p>New models coming soon to our showroom.</p></body>`).unfinished, true);
  /* plain http everywhere is the https check's job, not this one */
  assert.equal(checks(signals(`<img src="http://a.org/x.jpg">`, new URL("http://shop.example.org/")), 2026).find((c) => c.key === "mixed").ok, true);
});

test("POST /api/score reads our own homepage from the static assets, not over the network", async () => {
  pages = {};
  fetched = [];
  const e = env({ ASSETS: { fetch: async (req) => new Response(NEW, { headers: { "content-type": "text/html" } }) } });
  const res = await worker.fetch(score(ask({ url: "feedworkstudio.com", company: "Feedwork Studio", email: "pat@example.com" })), e);
  const out = await res.json();
  assert.equal(res.status, 200);
  assert.equal(out.ok, true);
  assert.equal(out.host, "feedworkstudio.com");
  assert.equal(fetched.filter((u) => u.includes("feedworkstudio.com")).length, 0);
});
