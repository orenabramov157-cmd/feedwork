/* Site promo: a small card that offers the free homepage (and 5 ads if they go ahead).
   Shows once after 25 seconds or half a page of scrolling, never on form pages, and stays
   away for 14 days after a close or for good after a sign-up. Sends to /api/lead. */
(function () {
  var KEY = 'fw-promo', SKIP = /^\/(start|members|call|score|privacy|terms|samples|review)/;
  if (SKIP.test(location.pathname)) return;
  try {
    var seen = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (seen && (seen.done || Date.now() - seen.at < 14 * 864e5)) return;
  } catch (e) {}
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/, shown = false, box;
  function remember(done) { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), done: !!done })); } catch (e) {} }
  function track(ev) { if (window.posthog) window.posthog.capture(ev); }
  function close() { if (!box) return; box.remove(); remember(false); track('promo_closed'); }
  function show() {
    if (shown) return; shown = true;
    window.removeEventListener('scroll', onScroll);
    var css = document.createElement('style');
    css.textContent = '.fwp{position:fixed;right:20px;bottom:20px;z-index:60;width:min(380px,calc(100vw - 24px));background:#fff;color:#0c2a4d;border:2px solid #0c2a4d;border-radius:18px;box-shadow:0 18px 50px rgba(12,42,77,.22);padding:22px 22px 18px;font:15px/1.45 Switzer,system-ui,sans-serif;animation:fwp-in .35s ease-out}@keyframes fwp-in{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.fwp{animation:none}}.fwp .k{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;background:#e3f0fc;border-radius:99px;padding:4px 10px;margin-bottom:10px}.fwp h2{font:800 24px/1.1 Switzer,system-ui,sans-serif;margin:0 0 8px;padding-right:26px}.fwp p{margin:0 0 14px;color:#33455c}.fwp input{display:block;width:100%;box-sizing:border-box;border:2px solid #0c2a4d;border-radius:10px;padding:11px 12px;font:inherit;margin-bottom:8px}.fwp button.go{width:100%;border:0;border-radius:10px;background:#0c2a4d;color:#fff;font:700 16px Switzer,system-ui,sans-serif;padding:13px;cursor:pointer;margin-top:4px}.fwp .x{position:absolute;top:12px;right:12px;width:36px;height:36px;border:0;background:none;font-size:24px;line-height:1;color:#0c2a4d;cursor:pointer}.fwp .no{background:none;border:0;color:#33455c;text-decoration:underline;font:inherit;font-size:13px;cursor:pointer;padding:6px 0 0}.fwp .s{font-size:13px;margin:8px 0 0}.fwp .err{color:#b3261e;font-size:13px;min-height:1em;margin:0 0 6px}@media (max-width:560px){.fwp{right:12px;bottom:12px;padding:18px}}';
    document.head.appendChild(css);
    box = document.createElement('div');
    box.className = 'fwp'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'fwp-h');
    box.innerHTML = '<button class="x" type="button" aria-label="Close">×</button>' +
      '<span class="k">Free for makers</span><h2 id="fwp-h">Want a free new homepage?</h2>' +
      '<p>We build it from your own photos and send it to you, free. Go ahead with the full site and you also get 5 ads made from your product photos.</p>' +
      '<form novalidate><label class="sr" for="fwp-e" style="position:absolute;left:-9999px">Email</label><input id="fwp-e" type="email" inputmode="email" autocomplete="email" placeholder="you@yourshop.com" maxlength="160">' +
      '<label for="fwp-w" style="position:absolute;left:-9999px">Your website or business name</label><input id="fwp-w" type="text" autocomplete="organization" placeholder="Your website or business name" maxlength="160">' +
      '<input name="fax" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">' +
      '<p class="err" role="status" aria-live="polite"></p><button class="go" type="submit">Send me my free homepage</button></form>' +
      '<button class="no" type="button">No thanks</button><p class="s">No cost and no obligation. <a href="/privacy" style="color:inherit">Privacy</a></p>';
    document.body.appendChild(box);
    box.querySelector('.x').onclick = close; box.querySelector('.no').onclick = close;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    var form = box.querySelector('form'), err = box.querySelector('.err'), go = box.querySelector('.go'), sending = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (sending) return;
      var email = box.querySelector('#fwp-e').value.trim(), site = box.querySelector('#fwp-w').value.trim();
      if (!EMAIL.test(email)) { err.textContent = 'Enter a valid email.'; box.querySelector('#fwp-e').focus(); return; }
      if (!site) { err.textContent = 'Add your website or business name.'; box.querySelector('#fwp-w').focus(); return; }
      sending = true; go.disabled = true; go.textContent = 'Sending…'; err.textContent = '';
      var body = { company: site, website: /\./.test(site) ? site : '', email: email, need: 'Free homepage + 5 ads, site popup', fax: form.fax.value,
        page: location.pathname, prospectToken: window.fwToken || '', submissionId: 'promo-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
      fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j || j.ok !== true) throw new Error((j && j.error) || 'Could not send.'); }); })
        .then(function () {
          remember(true); track('promo_sent');
          box.innerHTML = '<button class="x" type="button" aria-label="Close">×</button><span class="k">Got it</span><h2>Thank you.</h2><p>We will email you about your free homepage. Questions? <a href="mailto:consult@feedworkstudio.com" style="color:inherit">consult@feedworkstudio.com</a></p>';
          box.querySelector('.x').onclick = function () { box.remove(); };
        })
        .catch(function (x) { sending = false; go.disabled = false; go.textContent = 'Send me my free homepage'; err.textContent = x.message || 'Could not send. Email consult@feedworkstudio.com.'; });
    });
    track('promo_shown');
  }
  function onScroll() { var h = document.documentElement; if ((h.scrollTop + innerHeight) / h.scrollHeight > 0.5) show(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(show, 25000);
})();
