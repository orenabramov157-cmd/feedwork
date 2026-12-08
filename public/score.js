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
    f.style.pointerEvents = 'none';   /* the preview is a picture to scroll past, not a page to drag */
    f.setAttribute('aria-hidden', 'true');
    f.style.width = layoutW + 'px';
    f.style.height = Math.round(1100 / scale) + 'px';
    f.style.transform = 'scale(' + scale + ')';
    f.src = url;
    return f;
  }

  function segs(list) {
    var bar = el('div', 'sg');
    list.slice().sort(function (a, b) { return (a.ok ? 1 : 0) - (b.ok ? 1 : 0); }).forEach(function (c, i) {
      var s = el('i', c.ok ? 'ok' : 'bad');
      s.style.setProperty('--d', i);
      s.title = c.name + ': ' + (c.ok ? 'ok' : 'problem');
      bar.appendChild(s);
    });
    return bar;
  }

  /* a small drawing for each kind of gap, so the report reads as pictures before words */
  function picture(r, f) {
    var pic = el('div', 'pic'), k = f.key, n, i;
    pic.setAttribute('aria-hidden', 'true');
    if (k === 'viewport') {
      n = el('div', 'mph'); for (i = 0; i < 9; i++) n.appendChild(el('s')); pic.appendChild(n);
    } else if (k === 'https') {
      n = el('div', 'abar'); n.appendChild(el('span', 'w', 'Not secure')); n.appendChild(document.createTextNode(r.host.length > 9 ? r.host.slice(0, 8) + '…' : r.host)); pic.appendChild(n);
    } else if (k === 'tables' || k === 'builder' || k === 'flash') {
      n = el('div', 'tb'); for (i = 0; i < 6; i++) n.appendChild(el('u')); pic.appendChild(n);
    } else if (k === 'year' && r.facts.year) {
      pic.appendChild(el('span', 'yr', '© ' + r.facts.year));
    } else if (k === 'tel' || k === 'form') {
      pic.appendChild(el('span', 'gbtn', k === 'tel' ? 'Tap to call' : 'Request a quote'));
    } else if (k === 'alt' || k === 'gifs') {
      n = el('div', 'imgs'); for (i = 0; i < 6; i++) n.appendChild(el('s')); pic.appendChild(n);
    } else {
      n = el('div', 'gr'); for (i = 0; i < 3; i++) n.appendChild(el('s')); n.appendChild(el('s', 'me')); pic.appendChild(n);
    }
    return pic;
  }

  function render(r) {
    out.textContent = '';
    var v = r.view;

    var head = el('div', 'rhead');
    var hl = el('div');
    hl.appendChild(el('p', 'k', 'Free website score'));
    var h1 = el('h1');
    h1.appendChild(document.createTextNode(r.host));
    h1.appendChild(el('span', 'o', "on a customer's phone."));
    hl.appendChild(h1);
    head.appendChild(hl);
    var again = el('button', 'ghostb', 'Score another website'); again.type = 'button';
    again.addEventListener('click', function () {
      out.textContent = ''; out.hidden = true; intro.hidden = false; form.url.value = ''; form.url.focus();
    });
    head.appendChild(again);
    out.appendChild(head);

    var grid = el('div', 'rgrid');

    /* left: their homepage on a phone */
    var left = el('div', 'pcol');
    var crop = el('div', 'crop');
    var phone = el('div', 'phone');
    var screen = el('div', 'screen');
    var bar = el('div', 'bar');
    if (!v.secure) bar.appendChild(el('b', '', 'Not secure'));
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
    phone.appendChild(screen);
    crop.appendChild(phone);
    left.appendChild(crop);
    left.appendChild(el('p', 'pcap', v.frame ? 'Your live homepage, sized like a phone' : v.shot ? 'Your homepage, photographed on a phone' : 'Your homepage on a phone'));
    grid.appendChild(left);

    /* right: the count, the areas, and what each gap may cost */
    var right = el('div');
    var row = el('div', 'r1');
    var big = el('div', 'card big');
    var probs = r.total - r.passed;
    big.appendChild(el('span', 'k', probs ? 'Problems found' : 'Quick scan'));
    var num = el('div', 'num bad');
    num.appendChild(el('b', '', String(probs)));
    num.appendChild(el('span', '', probs === 1 ? 'problem that can cost you customers' : 'problems that can cost you customers'));
    num.setAttribute('role', 'img');
    num.setAttribute('aria-label', probs + ' problems found');
    if (probs) big.appendChild(num);
    else big.appendChild(el('p', 'vd0', 'No basic problems showed up in this quick scan. It only checks the surface.'));
    if (probs) big.appendChild(el('p', 'vd', r.label + '.'));
    row.appendChild(big);
    var area = el('div', 'card');
    area.appendChild(el('span', 'k', 'Where it hurts'));
    r.categories.filter(function (c) { return c.total - c.passed > 0; }).sort(function (a, b) { return (b.total - b.passed) - (a.total - a.passed); }).forEach(function (c) {
      var bad = c.total - c.passed;
      var line = el('div', 'crow');
      line.appendChild(el('b', '', c.name));
      line.appendChild(segs(c.checks.filter(function (k) { return !k.ok; })));
      line.appendChild(el('em', bad ? (bad >= 2 ? 'hot' : 'warn') : 'quiet', bad ? bad + (bad === 1 ? ' problem' : ' problems') : 'no issue found'));
      area.appendChild(line);
    });
    area.appendChild(el('p', 'fn', 'This is a quick scan of the basics. A full review usually finds more.'));
    row.appendChild(area);
    right.appendChild(row);

    if (r.findings.length) {
      var tiles = el('div', 'ptiles');
      r.findings.slice(0, 6).forEach(function (f) {
        var t = el('div', 'pt');
        t.appendChild(picture(r, f));
        var tx = el('div', 'tx');
        tx.appendChild(el('b', '', f.title));
        tx.appendChild(el('p', '', f.why));
        t.appendChild(tx);
        tiles.appendChild(t);
      });
      right.appendChild(tiles);
    } else {
      var fine = el('div', 'card');
      fine.style.marginTop = '20px';
      fine.appendChild(el('b', 'q', 'This quick scan only checks the basics. A full review of your site usually finds more.'));
      right.appendChild(fine);
    }

    var facts = el('div', 'facts');
    [[r.facts.kb, 'KB', 'Homepage size'], [r.facts.images, '', 'Images on the page'], [r.facts.words, '', 'Words on the page'], [r.facts.year, '', 'Year in the footer']].forEach(function (x) {
      if (x[0] === null || x[0] === undefined) return;
      var f = el('div', 'fact'), b = el('b', '', String(x[0]));
      if (x[1]) b.appendChild(el('small', '', x[1]));
      f.appendChild(b); f.appendChild(el('span', '', x[2])); facts.appendChild(f);
    });
    right.appendChild(facts);
    if (r.count > 4) {
      var rest = all.filter(function (c) { return !c.ok; }).map(function (c) { return c.name.charAt(0).toLowerCase() + c.name.slice(1); });
      right.appendChild(el('p', 'more', (r.count - 4) + ' more missed ' + (r.count - 4 === 1 ? 'check' : 'checks') + ' in the full list of ' + r.count + ': ' + rest.join(', ') + '.'));
    }
    grid.appendChild(right);
    out.appendChild(grid);

    /* the offer: full SEO review first, homepage idea second */
    var next = el('div', 'offer');
    var copy = el('div');
    var h2 = el('h2');
    h2.appendChild(document.createTextNode('This scan is the surface. Get your full SEO review, '));
    h2.appendChild(el('span', 'o', 'free.'));
    copy.appendChild(h2);
    copy.appendChild(el('p', '', 'On a short call we show you how your business appears on Google and in AI answers, and where competitors are ahead.'));
    next.appendChild(copy);
    var act = el('div', 'act');
    var a = el('a', 'btn', 'Book my free SEO review'); a.href = '/seo-review';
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
          said.textContent = 'Got it. We will email you within two business days.';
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

  /* an address typed into the homepage's score box arrives here already filled in */
  var arrived = false;
  try {
    var given = new URLSearchParams(location.search).get('site');
    if (given && given.length <= 200) { form.url.value = given; arrived = true; history.replaceState(null, '', location.pathname); if (!window.fwOpenedWithToken) form.company.focus(); }
  } catch (e) { /* the form works without it */ }

  function run(direct) {
    if (busy || (!direct && !validate())) return;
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
  }
  /* arriving from the score link in an email: the address is filled in and the company token is
     known, so no name or email is asked for. The score waits for a press of the button: mail
     security scanners open every link in an email, and they never press anything. */
  var direct = Boolean(arrived && window.fwOpenedWithToken && window.fwToken);
  if (direct) {
    ['company', 'email'].forEach(function (n) {
      var f = form[n], l = form.querySelector('label[for="' + n + '"]'), e = document.getElementById(n + '-error');
      if (f) { f.hidden = true; f.required = false; }
      if (l) l.hidden = true;
      if (e) e.hidden = true;
    });
    btn.textContent = 'Show my score';
    note.textContent = 'Your address is filled in. Press the button to see your score.';
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); run(direct); });
})();
