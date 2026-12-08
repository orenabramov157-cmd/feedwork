/* Site promo: a centered card that offers the free homepage (and 5 ads if they go ahead).
   Two steps: pick what you make, then where to send it. Shows once after 25 seconds or half
   a page of scrolling, never on form pages, and stays away for 14 days after a close or for
   good after a sign-up. Sends to /api/lead like the project form. */
(function () {
  var KEY = 'fw-promo', SKIP = /^\/(start|members|call|score|privacy|terms|samples|review)/;
  if (SKIP.test(location.pathname)) return;
  try {
    var seen = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (seen && (seen.done || Date.now() - seen.at < 14 * 864e5)) return;
  } catch (e) {}
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/, shown = false, wrap, box, last, trade = '';
  var TRADES = ['Woodwork', 'Metalwork', 'Pottery', 'Stoves and grills', 'Signs', 'Something else'];
  function remember(done) { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), done: !!done })); } catch (e) {} }
  function track(ev, p) { if (window.posthog) window.posthog.capture(ev, p || {}); }
  function gone() { if (!wrap) return; wrap.remove(); wrap = null; document.removeEventListener('keydown', keys); if (last && last.focus) last.focus(); }
  function close() { if (!wrap) return; gone(); remember(false); track('promo_closed'); }
  function keys(e) {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab' || !box) return;
    var f = box.querySelectorAll('button:not([hidden]),input:not([tabindex="-1"]),a[href]'), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  var CSS = '.fwp-w{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:16px;background:rgba(12,42,77,.6);animation:fwp-f .25s ease-out}' +
    '@keyframes fwp-f{from{opacity:0}to{opacity:1}}@keyframes fwp-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}' +
    '.fwp{position:relative;width:min(480px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:#f7f4ed;color:#0c2a4d;border-radius:28px;box-shadow:0 30px 80px rgba(12,42,77,.4);font:500 16px/1.45 Switzer,system-ui,sans-serif;animation:fwp-in .35s cubic-bezier(.2,.8,.2,1)}' +
    '@media (prefers-reduced-motion:reduce){.fwp,.fwp-w{animation:none}}' +
    '.fwp-top{padding:26px 26px 6px}' +
    '.fwp-top .k{display:block;font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#51627a;margin-bottom:10px}' +
    '.fwp-top h2{font:800 34px/.98 Switzer,system-ui,sans-serif;letter-spacing:-.02em;text-transform:uppercase;margin:0 0 12px;padding-right:34px;color:#0c2a4d}' +
    '.fwp-top h2 i{display:block;font:italic 400 36px/1 "Instrument Serif",Georgia,serif;text-transform:none;letter-spacing:-.015em;color:#1a82e1;-webkit-text-stroke:.022em currentColor;margin-top:2px}' +
    '.fwp-top p{margin:0;color:#51627a}' +
    '.fwp-b{background:#e3f0fc;border-radius:22px;margin:16px 12px 12px;padding:18px}.fwp .q{font-weight:700;font-size:18px;margin:0 0 12px}' +
    '.fwp .dots{display:flex;gap:6px;margin-bottom:14px}.fwp .dots b{height:6px;flex:1;border-radius:9px;background:#fff}.fwp .dots b.on{background:#1a82e1}' +
    '.fwp .tr{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:10px}.fwp .tr button{height:100%;box-sizing:border-box;display:flex;align-items:center;gap:10px;text-align:left;border:1.5px solid #0c2a4d;background:#fff;color:#0c2a4d;border-radius:16px;padding:14px 12px;font:700 16px/1.15 Switzer,system-ui,sans-serif;cursor:pointer;transition:transform .18s,background .18s,color .18s}' +
    '.fwp .tr button span{width:18px;height:18px;border-radius:50%;background:#e3f0fc;flex:none;transition:background .18s}' +
    '.fwp .tr button:hover,.fwp .tr button:focus-visible{background:#0c2a4d;color:#fff;transform:translateY(-3px);outline:0}.fwp .tr button:hover span,.fwp .tr button:focus-visible span{background:#1a82e1}' +
    '.fwp .pick{display:inline-flex;align-items:center;gap:6px;background:#fff;color:#0c2a4d;border-radius:99px;padding:5px 12px;font-weight:700;font-size:13px;margin-bottom:12px}.fwp .pick button{border:0;background:none;color:#1a82e1;text-decoration:underline;font:inherit;font-weight:500;cursor:pointer;padding:0 0 0 4px}' +
    '.fwp input.in{display:block;width:100%;box-sizing:border-box;background:#fff;border:1.5px solid #0c2a4d;border-radius:14px;padding:14px 16px;font:500 17px Switzer,system-ui,sans-serif;margin:0 0 10px;color:#0c2a4d;min-height:54px;outline:0}.fwp input.in:focus{border-color:#1a82e1;box-shadow:0 0 0 3px rgba(26,130,225,.25)}' +
    '.fwp .go{width:100%;border:0;border-radius:14px;background:#1a82e1;color:#fff;font:700 18px Switzer,system-ui,sans-serif;padding:16px;cursor:pointer;transition:transform .18s,background .18s}.fwp .go:hover{background:#0c2a4d;transform:translateY(-2px)}.fwp .go:disabled{opacity:.6;cursor:default;transform:none}' +
    '.fwp .x{position:absolute;top:14px;right:14px;z-index:2;width:40px;height:40px;border:1.5px solid #0c2a4d;border-radius:50%;background:#fff;font-size:22px;line-height:1;color:#0c2a4d;cursor:pointer}.fwp .x:hover{background:#0c2a4d;color:#fff}' +
    '.fwp .no{display:block;margin:12px auto 0;background:none;border:0;color:#51627a;text-decoration:underline;font:inherit;font-size:14px;cursor:pointer}.fwp .s{font-size:13px;color:#51627a;text-align:center;margin:10px 0 0}.fwp .s a{color:inherit}' +
    '.fwp .err{color:#b3350f;font-size:14px;min-height:1.2em;margin:0 0 6px}.fwp .hp{position:absolute;left:-9999px}' +
    '.fwp .ok{text-align:center;padding:8px 0 4px}.fwp .ok .tick{width:60px;height:60px;border-radius:50%;background:#e2f4eb;color:#1f9d6b;font-size:30px;display:grid;place-items:center;margin:0 auto 12px}.fwp .ok h3{font:800 24px Switzer,system-ui,sans-serif;margin:0 0 6px;outline:0}.fwp .ok p{margin:0 0 16px;color:#51627a}' +
    '@media (max-width:420px){.fwp-top{padding:22px 20px 4px}.fwp-top h2{font-size:28px}.fwp-top h2 i{font-size:30px}.fwp .tr button{padding:12px 10px;font-size:15px}}';
  function dots(n) { return '<div class="dots" aria-hidden="true"><b class="on"></b><b class="' + (n > 1 ? 'on' : '') + '"></b></div>'; }
  function step1() {
    box.querySelector('.fwp-b').innerHTML = dots(1) + '<p class="q" id="fwp-q">First, what do you make?</p><div class="tr">' +
      TRADES.map(function (t) { return '<button type="button" data-t="' + t + '"><span aria-hidden="true"></span>' + t + '</button>'; }).join('') +
      '</div><button class="no" type="button">No thanks</button>';
    box.querySelector('.no').onclick = close;
    [].forEach.call(box.querySelectorAll('.tr button'), function (b) {
      b.onclick = function () { trade = b.getAttribute('data-t'); track('promo_trade', { trade: trade }); step2(); };
    });
  }
  function step2() {
    box.querySelector('.fwp-b').innerHTML = dots(2) + '<span class="pick">' + trade + '<button type="button">change</button></span>' +
      '<p class="q">Where should we send your free homepage?</p>' +
      '<form novalidate><label class="hp" for="fwp-w">Your website or business name</label><input class="in" id="fwp-w" type="text" autocomplete="organization" placeholder="Your website or business name" maxlength="160">' +
      '<label class="hp" for="fwp-e">Email</label><input class="in" id="fwp-e" type="email" inputmode="email" autocomplete="email" placeholder="you@yourshop.com" maxlength="160">' +
      '<input class="hp" name="fax" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<p class="err" role="status" aria-live="polite"></p><button class="go" type="submit">Build my free homepage</button></form>' +
      '<p class="s">No cost and no obligation. <a href="/privacy">How we use your details</a></p>';
    box.querySelector('.pick button').onclick = step1;
    var form = box.querySelector('form'), err = box.querySelector('.err'), go = box.querySelector('.go'), sending = false;
    box.querySelector('#fwp-w').focus();
    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (sending) return;
      var site = box.querySelector('#fwp-w').value.trim(), email = box.querySelector('#fwp-e').value.trim();
      if (!site) { err.textContent = 'Add your website or business name.'; box.querySelector('#fwp-w').focus(); return; }
      if (!EMAIL.test(email)) { err.textContent = 'Enter a valid email.'; box.querySelector('#fwp-e').focus(); return; }
      sending = true; go.disabled = true; go.textContent = 'Sending…'; err.textContent = '';
      var body = { company: site, website: /\.[a-z]{2,}/i.test(site) ? site : '', email: email, product: trade, need: 'Free homepage + 5 ads (site popup)', fax: form.fax.value,
        notes: 'From the site promo card. Makes: ' + trade + '.', page: location.pathname, prospectToken: window.fwToken || '',
        submissionId: 'promo-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
      fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok || !j || j.ok !== true) throw new Error((j && j.error) || 'Could not send. Email consult@feedworkstudio.com.'); }); })
        .then(function () {
          remember(true); track('promo_sent', { trade: trade });
          box.querySelector('.fwp-b').innerHTML = '<div class="ok"><div class="tick" aria-hidden="true">✓</div><h3 tabindex="-1">You are on the list.</h3><p>We will email ' + email.replace(/[<>&"]/g, '') + ' about your free homepage. Questions? <a href="mailto:consult@feedworkstudio.com" style="color:inherit">consult@feedworkstudio.com</a></p><button class="go" type="button">Back to the site</button></div>';
          box.querySelector('.ok .go').onclick = gone; box.querySelector('.ok h3').focus();
        })
        .catch(function (x) { sending = false; go.disabled = false; go.textContent = 'Build my free homepage'; err.textContent = x.message; });
    });
  }
  function show() {
    if (shown) return; shown = true;
    window.removeEventListener('scroll', onScroll);
    last = document.activeElement;
    var css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
    wrap = document.createElement('div'); wrap.className = 'fwp-w';
    wrap.innerHTML = '<div class="fwp" role="dialog" aria-modal="true" aria-labelledby="fwp-h"><button class="x" type="button" aria-label="Close">×</button>' +
      '<div class="fwp-top"><span class="k">Free for makers</span><h2 id="fwp-h">A free homepage<i>for your shop.</i></h2>' +
      '<p>We build it from your own photos, free. Go ahead with the full site and you also get 5 ads made from your product photos.</p></div><div class="fwp-b"></div></div>';
    document.body.appendChild(wrap); box = wrap.querySelector('.fwp');
    box.querySelector('.x').onclick = close;
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
    document.addEventListener('keydown', keys);
    step1(); box.querySelector('.tr button').focus();
    track('promo_shown');
  }
  function onScroll() { var h = document.documentElement; if ((h.scrollTop + innerHeight) / h.scrollHeight > 0.5) show(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(show, 25000);
})();
