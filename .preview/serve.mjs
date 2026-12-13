// Local preview only: serves public/ and answers POST /api/score with the real check from src/score.js.
// Saves nothing, alerts no one.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { target, fetchHome, report, unreadable } from "../src/score.js";
const PUB = new URL("../public/", import.meta.url).pathname;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".txt": "text/plain", ".woff2": "font/woff2" };
const handler = async (req, res) => {
  const u = new URL(req.url, "http://x");
  if ((u.pathname === "/api/score/idea" || u.pathname === "/api/lead") && req.method === "POST") { res.writeHead(200, { "content-type": "application/json" }); return res.end('{"ok":true}'); }
  if (u.pathname === "/api/score" && req.method === "POST") {
    let raw = ""; for await (const c of req) raw += c;
    const send = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    try {
      const b = JSON.parse(raw), url = target(b.url);
      if (!url) return send(422, { ok: false, error: "Enter the address of your website, like yourbrand.com." });
      const f = await fetchHome(url), why = f.ok ? unreadable(f.html) : f.why;
      if (why) return send(422, { ok: false, error: `We could not open ${url.hostname} just now. If the address has a typo, fix it and try again.` });
      return send(200, { ok: true, ref: new Date().toISOString() + ":00000000", ...report(f.html, f.finalUrl, new Date().getUTCFullYear(), f.frame) });
    } catch { return send(400, { ok: false, error: "Bad request." }); }
  }
  let p = normalize(u.pathname).replace(/^(\.\.[/\\])+/, ""); if (p.endsWith("/")) p += "index.html";
  for (const cand of [p, p + ".html"]) {
    try { const data = await readFile(join(PUB, cand)); res.writeHead(200, { "content-type": TYPES[extname(cand)] || "application/octet-stream", "cache-control": "no-store" }); return res.end(data); } catch {}
  }
  res.writeHead(404); res.end("not found");
};
for (const h of ["127.0.0.1", "100.103.169.109"]) createServer(handler).listen(4831, h, () => console.log("preview on " + h + ":4831"));
