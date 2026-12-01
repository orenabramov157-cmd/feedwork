/* Free website score form. The report comes from /api/score and is drawn with textContent
   only, so nothing from the scanned site can become markup. */
(function () {
  var form = document.getElementById('scoreForm');
  if (!form) return;
  var out = document.getElementById('scoreOut');
  var note = document.getElementById('scoreNote');
  var btn = document.getElementById('scoreBtn');
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  var intro = document.getElementById('scoreIntro');
  var progress = document.getElementById('scoreProgress');
  var busy = false;
  var NOTE = note.textContent;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function fieldError(id, msg) {
    var span = document.getElementById(id + '-error');
    var input = document.getElementById(id);
    if (span) span.textContent = msg || '';
    if (input) { if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
  }
  function validate() {
    var url = form.url.value.trim(), company = form.company.value.trim(), email = form.email.value.trim();
    var bad = null;
    fieldError('url', url ? '' : 'Enter your website address, like yourbrand.com.');
    fieldError('company', company ? '' : 'Tell us the business name.');
    fieldError('email', EMAIL.test(email) ? '' : 'That email does not look right.');
    if (!url) bad = form.url; else if (!company) bad = form.company; else if (!EMAIL.test(email)) bad = form.email;
    if (bad) { bad.focus(); return false; }
    return true;
  }

  var PHONE_W = 504;          /* inner width of the drawn phone screen, px */
  var DESKTOP_W = 980;        /* the width phones lay a page out at when it has no mobile setting */

  /* their live page inside a sandboxed frame: scripts may run, but it cannot navigate this
     page, open windows or submit forms */
  function liveFrame(url, layoutW, scale) {
    var f = document.createElement('iframe');
    f.className = 'live';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    f.setAttribute('loading', 'eager');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.setAttribute('tabindex', '-1');
    f.setAttribute('aria-hidden', 'true');
    f.style.width = layoutW + 'px';
    f.style.height = Math.round(1100 / scale) + 'px';
    f.style.transform = 'scale(' + scale + ')';
    f.src = url;
    return f;
  }

  /* the one picture that matches this site's biggest problem */
  function spotlight(r, top, n) {
    var v = r.view, box, cap;
    if (!top) return null;
    if (top.key === 'viewport' && v.frame) {
      var zoom = 1.75, base = PHONE_W / DESKTOP_W;
      box = el('div', 'lens');
      var inner = liveFrame(v.url, DESKTOP_W, zoom);
      inner.classList.add('lens-live');
      /* aim the lens at the upper-left of their page, where a site's first words usually are */
      inner.style.left = Math.round(165 - 300 * zoom) + 'px';
      inner.style.top = Math.round(165 - 330 * zoom) + 'px';
      box.appendChild(inner);
      cap = 'Zoomed in ' + (zoom / base).toFixed(1) + 'x just to read it';
    } else if (top.key === 'https') {
      box = el('div', 'spot spot-warn');
      box.appendChild(el('b', '', 'Not secure'));
      cap = 'What the browser shows beside your address';
    } else if (top.key === 'tel' || top.key === 'form') {
      box = el('div', 'spot spot-ghost');
      box.appendChild(el('b', '', top.key === 'tel' ? 'Tap to call' : 'Request a quote'));
      cap = 'This button is missing from your homepage';
    } else if (top.key === 'year' && r.facts.year) {
      box = el('div', 'spot spot-year');
      box.appendChild(el('b', '', '© ' + r.facts.year));
      cap = 'Still showing in your footer';
    } else if (top.key === 'meta' || top.key === 'h1' || top.key === 'alt') {
      box = el('div', 'spot spot-search');
      box.appendChild(el('span', 'sr-host', r.host));
      box.appendChild(el('b', '', r.host));
      box.appendChild(el('i', ''));
      box.appendChild(el('i', 'short'));
      cap = 'How search may show you: no description of your own';
    } else {
      return null;
    }
    var wrap = el('div', 'spot-wrap');
    wrap.appendChild(el('span', 'pin', String(n)));
    wrap.appendChild(box);
    wrap.appendChild(el('span', 'spot-cap', cap));
    return wrap;
  }

  function render(r) {
    out.textContent = '';
    var v = r.view;

    var top = el('div', 'rep-top');
    top.appendChild(el('p', 'sc-kick', 'Free website score · ' + r.host));
    var again = el('button', 'sc-ghost', 'Score another website'); again.type = 'button';
    again.addEventListener('click', function () {
      out.textContent = ''; out.hidden = true; intro.hidden = false; form.url.value = ''; form.url.focus();
    });
    top.appendChild(again);
    out.appendChild(top);

    var wrap = el('div', 'rep-wrap');

    /* left: their homepage on a phone */
    var left = el('div', 'rep-left');
    var crop = el('div', 'crop');
    var phone = el('div', 'phone');
    var screen = el('div', 'screen');
    var bar = el('div', 'bar');
    if (!v.secure) bar.appendChild(el('b', '', '⚠ Not secure'));
    bar.appendChild(el('span', '', r.host));
    screen.appendChild(bar);
    var port = el('div', 'port');
    var noPreview = function () {
      var ph = el('div', 'port-none');
      ph.appendChild(el('b', '', r.host));
      ph.appendChild(el('span', '', v.secure ? 'This site does not allow a live preview.' : 'No live preview for a site that is not secure.'));
      port.textContent = '';
      port.appendChild(ph);
    };
    if (v.frame) {
      var layoutW = v.mobile ? 390 : DESKTOP_W;
      port.appendChild(liveFrame(v.url, layoutW, PHONE_W / layoutW));
    } else if (v.shot && r.ref) {
      /* the site refuses a live preview, so show a picture of it taken on a phone-sized browser */
      var pic = el('img', 'shot');
      pic.alt = '';
      pic.addEventListener('error', noPreview);
      pic.src = '/api/score/shot?ref=' + encodeURIComponent(r.ref);
      port.appendChild(pic);
    } else {
      noPreview();
    }
    screen.appendChild(port);
    var spot = spotlight(r, r.findings[0], 1);
    if (spot) screen.appendChild(spot);
    phone.appendChild(screen);
    crop.appendChild(phone);
    left.appendChild(crop);
    left.appendChild(el('p', 'rep-cap', v.frame ? 'Your live homepage, sized like a phone' : v.shot ? 'Your homepage, photographed on a phone' : 'Your homepage on a phone'));
    wrap.appendChild(left);

    /* right: the headline, the count and what each gap may cost */
    var right = el('div', 'rep-right');
    var h = el('h2', 'rep-title');
    if (r.count === 0) {
      h.appendChild(document.createTextNode('Your homepage holds up well on '));
      h.appendChild(el('em', '', 'a phone.'));
    } else {
      h.appendChild(document.createTextNode('This is what a customer sees on '));
      h.appendChild(el('em', '', 'their phone.'));
    }
    right.appendChild(h);
    var meter = el('div', 'meter');
    var dots = el('div', 'dots');
    dots.setAttribute('role', 'img');
    dots.setAttribute('aria-label', r.passed + ' of ' + r.total + ' checks passed');
    for (var i = 0; i < r.total; i++) dots.appendChild(el('i', i < r.passed ? '' : 'm'));
    meter.appendChild(dots);
    var count = el('span'); count.appendChild(el('b', '', r.passed + ' of ' + r.total)); count.appendChild(document.createTextNode(' checks passed'));
    meter.appendChild(count);
    right.appendChild(meter);
    if (r.findings.length) {
      var ol = el('ol', 'items');
      r.findings.slice(0, 4).forEach(function (f, n) {
        var li = el('li', 'item');
        li.appendChild(el('span', 'n', String(n + 1)));
        var body = el('div');
        body.appendChild(el('h3', '', f.title));
        body.appendChild(el('p', '', f.why));
        li.appendChild(body);
        ol.appendChild(li);
      });
      right.appendChild(ol);
    }
    wrap.appendChild(right);
    out.appendChild(wrap);

    /* the offer: full SEO review first, homepage idea second */
    var next = el('div', 'rep-cta');
    var copy = el('div');
    var h3 = el('h3');
    h3.appendChild(document.createTextNode('This scan is the surface. Get your full SEO review, '));
    h3.appendChild(el('em', '', 'free.'));
    copy.appendChild(h3);
    copy.appendChild(el('p', '', 'On a short call we show you how your business appears on Google and in AI answers, and where competitors are ahead.'));
    next.appendChild(copy);
    var act = el('div', 'rep-cta-act');
    var a = el('a', 'sc-btn', 'Book my free SEO review'); a.href = '/seo-review';
    act.appendChild(a);
    var want = el('button', 'idea-btn', 'Or email me a free homepage idea'); want.type = 'button';
    var said = el('p', 'score-said'); said.setAttribute('role', 'status');
    want.addEventListener('click', function () {
      if (want.disabled) return;
      want.disabled = true; said.textContent = 'Sending.';
      fetch('/api/score/idea', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref: r.ref }) })
        .then(function (res) { return res.json(); })
        .then(function (j) {
          if (!j || !j.ok) throw new Error('no');
          want.hidden = true;
          said.textContent = 'Got it. Oren will email you within two business days.';
        })
        .catch(function () { want.disabled = false; said.textContent = 'That did not go through. Email consult@feedworkstudio.com.'; });
    });
    act.appendChild(want);
    act.appendChild(said);
    next.appendChild(act);
    out.appendChild(next);

    /* the booking page shows this score again; kept in this tab only, never in the address */
    try { sessionStorage.setItem('fwScore', JSON.stringify({ host: r.host, passed: r.passed, total: r.total })); } catch (e) { /* private mode: the booking page works without it */ }

    intro.hidden = true;
    out.hidden = false;
    out.focus();
    window.scrollTo(0, 0);
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (busy || !validate()) return;
    busy = true; btn.disabled = true; if (progress) progress.hidden = false;
    note.textContent = 'Reading your homepage. This takes a few seconds.';
    var body = {
      url: form.url.value.trim(), company: form.company.value.trim(), name: '',
      email: form.email.value.trim(), fax: form.fax.value, prospectToken: window.fwToken || '',
      timezone: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })()
    };
    fetch('/api/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) { return res.json().then(function (j) { return { status: res.status, json: j }; }); })
      .then(function (x) {
        if (x.json && x.json.ok) { note.textContent = NOTE; render(x.json); return; }
        note.textContent = (x.json && x.json.error) || 'The score could not be run just now. Please try again.';
      })
      .catch(function () { note.textContent = 'We could not reach the server. Check your connection and try again.'; })
      .then(function () { busy = false; btn.disabled = false; if (progress) progress.hidden = true; });
  });
})();
