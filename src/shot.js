/* A phone-sized picture of a visitor's homepage, taken by Cloudflare's browser, for sites that
   refuse to be shown live inside the report. One picture per saved score request, kept for a
   day, so the daily browser allowance is spent only on real visitors. */

const SHOT_TTL = 86400;
const SETTLE_MS = 1500;
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function cloudflareBrowser(env) {
  const { default: puppeteer } = await import("@cloudflare/puppeteer");
  return puppeteer.launch(env.BROWSER);
}

/* JPEG bytes, or null when the browser is busy, over its allowance, or the page will not load */
export async function takeShot(env, href, launch = cloudflareBrowser) {
  let browser;
  try {
    browser = await launch(env);
    const page = await browser.newPage();
    await page.setViewport(PHONE);
    /* ask for no entrance animations, then give late text and fonts a moment to appear */
    if (page.emulateMediaFeatures) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.goto(href, { waitUntil: "load", timeout: 12000 });
    await new Promise((done) => setTimeout(done, SETTLE_MS));
    return await page.screenshot({ type: "jpeg", quality: 72 });
  } catch (err) {
    console.error("shot failed", err && err.message);
    return null;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {
        /* a browser that is already gone needs no closing */
      }
    }
  }
}

export async function cachedShot(env, key, href, launch) {
  const kept = await env.LEADS.get(`shot:${key}`, "arrayBuffer");
  if (kept) return kept;
  const bytes = await takeShot(env, href, launch);
  if (!bytes) return null;
  await env.LEADS.put(`shot:${key}`, bytes, { expirationTtl: SHOT_TTL });
  return bytes;
}
