/* Site promo: a shop job ticket for the free homepage (5 ads come with the full site).
   The visitor fills in the ticket and stamps it. Shows once after 25 seconds or half a page
   of scrolling, never on form pages, stays away 14 days after a close and for good after a
   sign-up. Sends to /api/lead like the project form. */
(function () {
  var KEY = 'fw-promo', SKIP = /^\/(start|members|call|score|privacy|terms|samples|review)/;
  if (SKIP.test(location.pathname)) return;
  try {
    var seen = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (seen && (seen.done || Date.now() - seen.at < 14 * 864e5)) return;
  } catch (e) {}
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/, shown = false, wrap, box, last, trade = '';
  var TRADES = ['Wood', 'Metal', 'Clay', 'Stoves', 'Signs', 'Other'];
  function remember(done) { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), done: !!done })); } catch (e) {} }
  function track(ev, p) { if (window.posthog) window.posthog.capture(ev, p || {}); }
  function gone() { if (!wrap) return; wrap.remove(); wrap = null; document.removeEventListener('keydown', keys); if (last && last.focus) last.focus(); }
  function close() { if (!wrap) return; gone(); remember(false); track('promo_closed'); }
  function keys(e) {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab' || !box) return;
    var f = box.querySelectorAll('button,input:not([tabindex="-1"]),a[href]'), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  var MONO = '"IBM Plex Mono",ui-monospace,Menlo,monospace', DISP = '"Big Shoulders Display","Arial Narrow",Impact,sans-serif';
  var CSS = '.fwt-w{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:18px;background:rgba(12,42,77,.62);animation:fwt-f .25s ease-out}' +
    '@keyframes fwt-f{from{opacity:0}to{opacity:1}}@keyframes fwt-in{from{opacity:0;transform:translateY(40px) rotate(4deg)}to{opacity:1;transform:rotate(-1.2deg)}}' +
    '@keyframes fwt-st{0%{opacity:0;transform:rotate(-9deg) scale(2.6)}60%{opacity:1;transform:rotate(-9deg) scale(.92)}100%{opacity:1;transform:rotate(-9deg) scale(1)}}' +
    '@keyframes fwt-sh{0%,100%{transform:rotate(-1.2deg)}30%{transform:rotate(-1.2deg) translate(2px,3px)}60%{transform:rotate(-1.2deg) translate(-1px,-1px)}}' +
    '.fwt{position:relative;display:grid;grid-template-columns:86px 1fr;width:100%;box-sizing:border-box;max-height:calc(100dvh - 36px);background:#fbf8f0;color:#0c2a4d;font:500 14px/1.45 ' + MONO + ';' +
    '-webkit-mask:radial-gradient(circle 11px at 86px 0,#0000 98%,#000) top,radial-gradient(circle 11px at 86px 100%,#0000 98%,#000) bottom;-webkit-mask-size:100% 51%;-webkit-mask-repeat:no-repeat;mask:radial-gradient(circle 11px at 86px 0,#0000 98%,#000) top,radial-gradient(circle 11px at 86px 100%,#0000 98%,#000) bottom;mask-size:100% 51%;mask-repeat:no-repeat}' +
    '.fwt-s{width:min(560px,100%);filter:drop-shadow(9px 9px 0 #0c2a4d);transform:rotate(-1.2deg);animation:fwt-in .45s cubic-bezier(.2,.9,.25,1.1)}.fwt-s.hit{animation:fwt-sh .3s}' +
    '@media (prefers-reduced-motion:reduce){.fwt-s,.fwt-w,.fwt .stamp{animation:none!important}}' +
    '.fwt-stub{background:#1a82e1;color:#fff;border-right:2px dashed #fbf8f0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:22px 0}' +
    '.fwt-stub b{writing-mode:vertical-rl;transform:rotate(180deg);font:800 44px/1 ' + DISP + ';letter-spacing:.04em;text-transform:uppercase}' +
    '.fwt-stub span{writing-mode:vertical-rl;transform:rotate(180deg);font-size:11px;letter-spacing:.18em;text-transform:uppercase}' +
    '.fwt-m{padding:20px 22px 18px;overflow:auto;min-width:0}' +
    '.fwt-hd{display:flex;justify-content:space-between;gap:10px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;border-bottom:2px solid #0c2a4d;padding:0 44px 8px 0;margin-bottom:12px}' +
    '.fwt h2{font:800 46px/.92 ' + DISP + ';text-transform:uppercase;letter-spacing:.01em;margin:0 0 8px;color:#0c2a4d}.fwt h2 u{text-decoration:none;background:linear-gradient(#ffe27a,#ffe27a) 0 78%/100% 34% no-repeat}' +
    '.fwt .lead{margin:0 0 14px;color:#33455c;font-size:13px}' +
    '.fwt .row{display:grid;grid-template-columns:74px 1fr;align-items:end;gap:8px;margin-bottom:10px}.fwt .row label,.fwt .lab{font-size:11px;letter-spacing:.14em;text-transform:uppercase;padding-bottom:7px;color:#33455c}' +
    '.fwt .row input{width:100%;box-sizing:border-box;border:0;border-bottom:2px solid #0c2a4d;border-radius:0;background:transparent;font:500 16px/1.2 ' + MONO + ';color:#0c2a4d;padding:6px 2px;outline:0}.fwt .row input::placeholder{color:#9aa7b8}.fwt .row input:focus{border-bottom-color:#1a82e1;background:#e3f0fc}' +
    '.fwt .tr{display:flex;flex-wrap:wrap;gap:6px 12px;margin:2px 0 14px;max-width:calc(100% - 120px)}.fwt .tr button{display:inline-flex;align-items:center;gap:6px;border:0;background:none;color:#0c2a4d;font:500 14px ' + MONO + ';cursor:pointer;padding:4px 0}' +
    '.fwt .tr button i{width:16px;height:16px;border:2px solid #0c2a4d;display:grid;place-items:center;font:700 14px/1 ' + MONO + ';font-style:normal;color:#1a82e1}.fwt .tr button[aria-pressed=true] i:before{content:"X"}.fwt .tr button:hover i,.fwt .tr button:focus-visible i{background:#e3f0fc}.fwt .tr button:focus-visible{outline:2px solid #1a82e1;outline-offset:2px}' +
    '.fwt .go{width:100%;border:2px solid #0c2a4d;border-radius:0;background:#0c2a4d;color:#fff;font:800 24px/1 ' + DISP + ';letter-spacing:.06em;text-transform:uppercase;padding:14px;cursor:pointer;box-shadow:5px 5px 0 #1a82e1;transition:transform .08s,box-shadow .08s}.fwt .go:hover{transform:translate(-1px,-1px);box-shadow:6px 6px 0 #1a82e1}.fwt .go:active{transform:translate(5px,5px);box-shadow:0 0 0 #1a82e1}.fwt .go:disabled{opacity:.6;cursor:default}' +
    '.fwt .x{position:absolute;top:12px;right:12px;z-index:2;width:36px;height:36px;border:2px solid #0c2a4d;border-radius:0;background:#fbf8f0;font:700 18px/1 ' + MONO + ';color:#0c2a4d;cursor:pointer}.fwt .x:hover{background:#0c2a4d;color:#fff}' +
    '.fwt .ft{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-top:12px;font-size:11px;color:#51627a}.fwt .ft a{color:inherit}.fwt .no{background:none;border:0;color:#51627a;text-decoration:underline;font:inherit;cursor:pointer;padding:0}' +
    '.fwt .err{color:#b3350f;font-size:12px;min-height:1.3em;margin:0 0 6px}.fwt .hp{position:absolute;left:-9999px}' +
    '.fwt .price{position:absolute;right:24px;bottom:168px;border:3px solid #b3350f;color:#b3350f;font:800 20px/1 ' + DISP + ';letter-spacing:.08em;padding:5px 9px;transform:rotate(7deg);opacity:.85;text-transform:uppercase;pointer-events:none}' +
    '.fwt .done{position:relative;padding:6px 0 4px;min-height:210px}.fwt .done p{margin:0 0 8px;font-size:14px;outline:0}.fwt-s.hit .fwt-stub span{display:none}.fwt .stamp{display:inline-block;border:5px double #1f9d6b;color:#1f9d6b;font:800 40px/1 ' + DISP + ';letter-spacing:.06em;text-transform:uppercase;padding:10px 16px;margin:10px 0 18px;transform:rotate(-9deg);animation:fwt-st .45s cubic-bezier(.3,1.4,.5,1) both}' +
    '@media (max-width:520px){.fwt-s{filter:drop-shadow(6px 6px 0 #0c2a4d)}.fwt{grid-template-columns:1fr;-webkit-mask:none;mask:none}.fwt-stub{flex-direction:row;padding:8px 60px 8px 16px;border-right:0;border-bottom:2px dashed #fbf8f0}.fwt-stub b,.fwt-stub span{writing-mode:horizontal-tb;transform:none}.fwt-stub b{font-size:26px}.fwt-m{padding:14px 16px 14px}.fwt-hd{padding-right:0}.fwt h2{font-size:36px}.fwt .price{right:14px;bottom:176px;font-size:16px}.fwt-stub span:last-child{display:none}.fwt .tr{max-width:calc(100% - 96px)}.fwt .x{top:6px;right:8px;background:#fbf8f0}.fwt .row{grid-template-columns:64px 1fr}}';
  function esc(s) { return s.replace(/[<>&"]/g, ''); }
  function build() {
    var m = box.querySelector('.fwt-m');
    m.innerHTML = '<div class="fwt-hd"><span>Job ticket</span><span>No. 0001</span></div><span class="price" aria-hidden="true">No charge</span>' +
      '<h2 id="fwt-h">One new homepage.<br><u>On the house.</u></h2>' +
      '<p class="lead">We build it from your own photos and send it over. Go ahead with the full site and 5 ads from your product photos come with it.</p>' +
      '<form novalidate><div class="row"><label for="fwt-w">Shop</label><input id="fwt-w" type="text" autocomplete="organization" placeholder="name or website" maxlength="160"></div>' +
      '<div class="row"><label for="fwt-e">Send to</label><input id="fwt-e" type="email" inputmode="email" autocomplete="email" placeholder="you@yourshop.com" maxlength="160"></div>' +
      '<div class="lab" id="fwt-l">We make</div><div class="tr" role="group" aria-labelledby="fwt-l">' +
      TRADES.map(function (t) { return '<button type="button" aria-pressed="false" data-t="' + t + '"><i aria-hidden="true"></i>' + t + '</button>'; }).join('') + '</div>' +
      '<input class="hp" name="fax" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<p class="err" role="status" aria-live="polite"></p><button class="go" type="submit">Stamp my ticket</button></form>' +
      '<div class="ft"><button class="no" type="button">No thanks</button><span>No obligation. <a href="/privacy">Privacy</a></span></div>';
    m.querySelector('.no').onclick = close;
    var picks = m.querySelectorAll('.tr button');
    [].forEach.call(picks, function (b) {
      b.onclick = function () {
        [].forEach.call(picks, function (o) { o.setAttribute('aria-pressed', o === b && trade !== b.getAttribute('data-t') ? 'true' : 'false'); });
        trade = b.getAttribute('aria-pressed') === 'true' ? b.getAttribute('data-t') : '';
        track('promo_trade', { trade: trade });
      };
    });
    var form = m.querySelector('form'), err = m.querySelector('.err'), go = m.querySelector('.go'), sending = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (sending) return;
      var site = m.querySelector('#fwt-w').value.trim(), email = m.querySelector('#fwt-e').value.trim();
      if (!site) { err.textContent = 'Write your shop name or website.'; m.querySelector('#fwt-w').focus(); return; }
      if (!EMAIL.test(email)) { err.textContent = 'That email does not look right.'; m.querySelector('#fwt-e').focus(); return; }
      sending = true; go.disabled = true; go.textContent = 'Stamping…'; err.textContent = '';
      var body = { company: site, website: /\.[a-z]{2,}/i.test(site) ? site : '', email: email, product: trade, need: 'Free homepage + 5 ads (site popup)', fax: form.fax.value,
        notes: 'From the site job ticket popup.' + (trade ? ' Makes: ' + trade + '.' : ''), page: location.pathname, prospectToken: window.fwToken || '',
        submissionId: 'promo-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
      fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok || !j || j.ok !== true) throw new Error((j && j.error) || 'Could not send. Email consult@feedworkstudio.com.'); }); })
        .then(function () {
          remember(true); track('promo_sent', { trade: trade });
          m.innerHTML = '<div class="fwt-hd"><span>Job ticket</span><span>No. 0001</span></div><div class="done"><div class="stamp">On the bench</div>' +
            '<p tabindex="-1" id="fwt-ok"><b>' + esc(site) + '</b>, your homepage is on our bench.</p><p>We will write to ' + esc(email) + ' about it. Questions: <a href="mailto:consult@feedworkstudio.com" style="color:inherit">consult@feedworkstudio.com</a></p>' +
            '<button class="go" type="button" style="margin-top:10px">Back to the site</button></div>';
          box.parentNode.classList.add('hit');
          m.querySelector('.go').onclick = gone; m.querySelector('#fwt-ok').focus();
        })
        .catch(function (x) { sending = false; go.disabled = false; go.textContent = 'Stamp my ticket'; err.textContent = x.message; });
    });
  }
  function show() {
    if (shown) return; shown = true;
    window.removeEventListener('scroll', onScroll);
    last = document.activeElement;
    var font = document.createElement('link'); font.rel = 'stylesheet';
    font.href = 'https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@800&family=IBM+Plex+Mono:wght@500;700&display=swap';
    document.head.appendChild(font);
    var css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
    wrap = document.createElement('div'); wrap.className = 'fwt-w';
    wrap.innerHTML = '<div class="fwt-s"><div class="fwt" role="dialog" aria-modal="true" aria-labelledby="fwt-h"><button class="x" type="button" aria-label="Close">X</button>' +
      '<div class="fwt-stub" aria-hidden="true"><span>Feedwork Studio</span><b>Free</b><span>Admit one shop</span></div><div class="fwt-m"></div></div></div>';
    document.body.appendChild(wrap); box = wrap.querySelector('.fwt');
    box.querySelector('.x').onclick = close;
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
    document.addEventListener('keydown', keys);
    build(); box.querySelector('#fwt-w').focus({ preventScroll: true });
    track('promo_shown');
  }
  function onScroll() { var h = document.documentElement; if ((h.scrollTop + innerHeight) / h.scrollHeight > 0.5) show(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(show, 25000);
})();
