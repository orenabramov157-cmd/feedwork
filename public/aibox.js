/* Homepage audit box. The visitor gives a website address, then a business name and an email,
   and the same /api/score check the score page uses runs here. Everything shown is drawn with
   textContent, and every number comes from that one response. No AI is involved. */
(function () {
  var form = document.querySelector('.panel .go-score');
  if (!form || !window.fetch) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  var P = {
    brain: '<path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    Phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    Contact: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    Trust: '<path fill="currentColor" stroke="none" d="M4.10 2.85L5.19 5.50L8.05 5.72L5.86 7.57L6.54 10.36L4.10 8.85L1.66 10.36L2.34 7.57L0.15 5.72L3.01 5.50ZM12.00 2.85L13.09 5.50L15.95 5.72L13.76 7.57L14.44 10.36L12.00 8.85L9.56 10.36L10.24 7.57L8.05 5.72L10.91 5.50ZM19.90 2.85L20.99 5.50L23.85 5.72L21.66 7.57L22.34 10.36L19.90 8.85L17.46 10.36L18.14 7.57L15.95 5.72L18.81 5.50ZM8.05 13.25L9.14 15.90L12.00 16.12L9.81 17.97L10.49 20.76L8.05 19.25L5.61 20.76L6.29 17.97L4.10 16.12L6.96 15.90ZM15.95 13.25L17.04 15.90L19.90 16.12L17.71 17.97L18.39 20.76L15.95 19.25L13.51 20.76L14.19 17.97L12.00 16.12L14.86 15.90Z"/>',
    Speed: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    Freshness: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    Search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    Security: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    chev: '<path d="m9 18 6-6-6-6"/>', up: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>'
  };
  var TAG = { viewport: 'viewport', tel: 'tel: link', flash: 'plugin', https: 'https', builder: 'builder', tables: 'layout', year: 'footer year', gifs: 'image format', form: 'form', ask: 'call to action', reviews: 'reviews', lazy: 'lazy load', schema: 'schema', og: 'og:image', meta: 'title + meta', h1: 'h1', alt: 'alt text', reach: 'contact link', place: 'location', social: 'social links', privacy: 'privacy link', unfinished: 'placeholder text', mixed: 'mixed content', words: 'word count' };
  function svg(name) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = P[name] || P.file; return s; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, still ? 0 : ms); }); }
  function secs(t0) { return ((performance.now() - t0) / 1000).toFixed(1) + 's'; }
  function num(n) { return Number(n).toLocaleString('en-US'); }

  var box = el('div', 'ab');
  var prompt = el('form', 'ab-p'); prompt.noValidate = true;
  var label = el('label'); label.appendChild(el('span', '', 'Audit'));
  var input = document.createElement('input');
  input.type = 'text'; input.name = 'site'; input.inputMode = 'url'; input.autocomplete = 'url'; input.maxLength = 200; input.placeholder = 'yourbrand.com'; input.setAttribute('aria-label', 'Your website address'); input.autocapitalize = 'none'; input.spellcheck = false;
  label.appendChild(input);
  var go = el('button', 'ab-go'); go.type = 'submit'; go.setAttribute('aria-label', 'Run the audit'); go.appendChild(svg('up'));
  prompt.appendChild(label); prompt.appendChild(go); box.appendChild(prompt);
  var run = el('div', 'ab-r'); run.hidden = true; run.setAttribute('aria-live', 'polite');
  /* the run sits in a wrapper whose height glides to the run's real height, so each new line eases
     the page down instead of bumping it */
  var grow = el('div', 'ab-grow'); grow.appendChild(run); box.appendChild(grow);
  if ('ResizeObserver' in window && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    /* a soft spring, not a timed fade: speed never jumps, so lines that land one after another read as one glide */
    var gh = 0, gv = 0, gt = 0, gl = 0, graf = 0;
    var gstep = function (now) {
      var dt = Math.min(0.034, (now - gl) / 1000 || 0.016); gl = now;
      gv += ((gt - gh) * 70 - gv * 16.8) * dt; gh += gv * dt;
      if (Math.abs(gt - gh) < 0.4 && Math.abs(gv) < 4) { gh = gt; gv = 0; graf = 0; grow.style.height = gt + 'px'; return; }
      grow.style.height = gh + 'px'; graf = requestAnimationFrame(gstep);
    };
    grow.style.height = '0px';
    new ResizeObserver(function () { gt = run.hidden ? 0 : run.offsetHeight; if (!graf && Math.abs(gt - gh) > 0.5) { gl = performance.now(); grow.style.height = gh + 'px'; graf = requestAnimationFrame(gstep); } }).observe(run);
  }
  form.replaceWith(box);

  /* the placeholder types example addresses until the visitor starts */
  var words = ['yourcabinetshop.com', 'yourknifeshop.com', 'yourpottery.com', 'yoursawmill.com'], w = 0, n = 0, del = false, timer = null;
  function idle() { return !input.value && document.activeElement !== input && input.isConnected; }
  function tick() { timer = null; if (!idle()) { input.placeholder = 'yourbrand.com'; return; } var word = words[w], t;
    if (!del) { n++; t = 70; if (n > word.length) { n = word.length; del = true; t = 1500; } } else { n--; t = 28; if (n <= 0) { n = 0; del = false; w = (w + 1) % words.length; t = 350; } }
    input.placeholder = word.slice(0, n) || '​'; timer = setTimeout(tick, t); }
  function wake() { if (!still && !timer && idle()) timer = setTimeout(tick, 600); }
  input.addEventListener('blur', wake); wake();

  function host(v) { v = String(v || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase(); return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) ? v : ''; }
  function group() { var g = el('div', 'ab-g'), hd = el('button', 'ab-hd'); hd.type = 'button'; hd.appendChild(svg('chev')); var s = el('span', 'live', 'Working…'); hd.appendChild(s); hd.appendChild(el('em')); var k = el('div', 'ab-k'); g.appendChild(hd); g.appendChild(k); hd.setAttribute('aria-expanded', 'true');
    hd.addEventListener('click', function () { var shut = g.classList.toggle('shut'); hd.setAttribute('aria-expanded', shut ? 'false' : 'true'); }); run.appendChild(g); return { g: g, hd: hd, s: s, k: k }; }
  function shut(G, text, meta) { G.s.className = ''; G.s.textContent = text; G.hd.lastChild.textContent = meta; G.g.classList.add('shut'); G.hd.setAttribute('aria-expanded', 'false'); }
  function row(G, icon, text) { var r = el('div', 'ab-row'); r.appendChild(svg(icon)); var s = el('span', 'live', text); r.appendChild(s); var em = el('em'); r.appendChild(em); G.k.appendChild(r); return { r: r, s: s, em: em }; }
  function settle(R, text, meta) { R.s.className = ''; R.s.textContent = text; if (meta !== undefined) R.em.textContent = meta; }
  function say(text) { var p = el('p', 'ab-say', text); run.appendChild(p); return p; }
  function busy(on) { go.classList.toggle('busy', on); go.replaceChildren(svg(on ? 'stop' : 'up')); go.disabled = on; }

  var site = '', running = false;
  prompt.addEventListener('submit', function (e) {
    e.preventDefault(); if (running) return;
    var h = host(input.value);
    if (!h) { input.focus(); input.setAttribute('aria-invalid', 'true'); input.placeholder = 'Type your website, like yourbrand.com'; return; }
    stopDemo(); site = h; clearTimeout(timer);
    var q = el('div', 'ab-q', 'Audit ' + h + '. Show me what a customer hits first.');
    label.replaceWith(q); run.hidden = false; run.replaceChildren(); ask();
  });

  function ask() {
    say('Two things first, then it runs.');
    var f = el('form', 'ab-ask'); f.noValidate = true;
    function field(text, name, type, auto, ph) { var l = el('label', '', text), i = document.createElement('input'); i.name = name; i.type = type; i.autocomplete = auto; i.placeholder = ph; i.maxLength = 160; i.required = true; l.appendChild(i); f.appendChild(l); return i; }
    var company = field('Business name', 'company', 'text', 'organization', 'Your business');
    var email = field('Email', 'email', 'email', 'email', 'you@' + site);
    /* spam trap. It is read-only and has a name no browser autofill recognises, so a visitor's saved
       details can never land in it; a bot that writes to every field still trips it. */
    var hp = document.createElement('input'); hp.name = 'confirm_zz'; hp.type = 'text'; hp.readOnly = true; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.className = 'ab-hp'; hp.setAttribute('aria-hidden', 'true'); hp.setAttribute('data-1p-ignore', ''); hp.setAttribute('data-lpignore', 'true'); f.appendChild(hp);
    var b = el('button', 'ab-run', 'Run audit'); b.type = 'submit'; f.appendChild(b);
    var fine = el('p', 'ab-fine', 'Free. We may email you once about your score.'); fine.setAttribute('role', 'status'); f.appendChild(fine);
    run.appendChild(f); company.focus({ preventScroll: true });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = company.value.trim(), m = email.value.trim();
      company.removeAttribute('aria-invalid'); email.removeAttribute('aria-invalid'); fine.className = 'ab-fine';
      if (!c) { company.setAttribute('aria-invalid', 'true'); company.focus(); fine.textContent = 'Tell us the business name.'; fine.className = 'ab-fine bad'; return; }
      if (!EMAIL.test(m)) { email.setAttribute('aria-invalid', 'true'); email.focus(); fine.textContent = 'That email does not look right.'; fine.className = 'ab-fine bad'; return; }
      start({ url: site, company: c, email: m, fax: hp.value, timezone: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || '' });
    });
  }

  function fail(message) {
    running = false; busy(false);
    say(message);
    var end = el('div', 'ab-end'), again = el('button', '', 'Try another address'); again.type = 'button';
    again.addEventListener('click', function () { location.reload(); }); end.appendChild(again);
    var a = el('a', '', 'Open the score page'); a.href = '/score?site=' + encodeURIComponent(site); end.appendChild(a); run.appendChild(end);
  }

  /* one renderer for both the real run and the example: `get` resolves to a /api/score response */
  async function render(get, W, demo) {
    var t0 = performance.now(), G1 = group();
    var r1 = row(G1, 'brain', 'Thinking'); await W(800); settle(r1, 'Planned the audit', 'homepage only');
    var r2 = row(G1, 'globe', 'Fetching ' + site);
    var d = await get(); await W(0);
    if (!d || !d.ok || !d.categories) { settle(r2, 'Could not read ' + site, ''); shut(G1, 'Stopped', secs(t0)); G1.g.classList.remove('shut'); fail((d && d.error) || 'Something went wrong on our side. Try again in a minute.'); return; }
    settle(r2, 'Fetched ' + d.host, d.facts ? num(d.facts.kb) + ' kB' : '');
    var r3 = row(G1, 'file', 'Reading homepage'); await W(550);
    settle(r3, 'Read homepage', d.facts ? num(d.facts.words) + ' words · ' + num(d.facts.images) + ' photos' : '');
    await W(300); shut(G1, 'Finished 3 steps', secs(t0));
    await W(250); say('Homepage loaded. Running the ' + d.total + ' checks a customer would hit.');
    await W(250);
    var t1 = performance.now(), G2 = group(), order = [];
    for (var i = 0; i < d.categories.length; i++) {
      var c = d.categories[i]; if (!c.total) continue;
      var R = row(G2, c.name, 'Checking ' + c.name.toLowerCase()); R.r.classList.add('c');
      var sq = el('div', 'ab-sq'); sq.setAttribute('role', 'img'); sq.setAttribute('aria-label', c.passed + ' of ' + c.total + ' passed');
      for (var j = 0; j < c.checks.length; j++) sq.appendChild(el('i')); R.r.insertBefore(sq, R.em); R.em.textContent = '0 of ' + c.total;
      await W(140); var p = 0;
      for (j = 0; j < c.checks.length; j++) { await W(95); var ok = Boolean(c.checks[j].ok); sq.children[j].className = ok ? 'y' : 'n'; sq.children[j].title = c.checks[j].name; if (ok) p++; order.push(ok); R.em.textContent = p + ' of ' + c.total; }
      settle(R, 'Checked ' + c.name.toLowerCase());
    }
    await W(700); shut(G2, 'Finished ' + d.total + ' checks', secs(t1));
    if (!demo) { busy(false); running = false; go.disabled = true; }
    await W(300);
    var a = el('div', 'ab-ans'), h = el('h3'), miss = d.total - d.passed; h.appendChild(el('b', '', miss ? miss + (miss === 1 ? ' gap' : ' gaps') : d.passed + ' of ' + d.total)); h.appendChild(document.createTextNode(miss ? ' found in ' + d.total + ' checks.' : ' checks passed.')); a.appendChild(h);
    var all = el('div', 'ab-all'); all.setAttribute('role', 'img'); all.setAttribute('aria-label', d.passed + ' passed, ' + (d.total - d.passed) + ' missed');
    for (i = 0; i < order.length; i++) all.appendChild(el('i')); a.appendChild(all); run.appendChild(a);
    for (i = 0; i < order.length; i++) { all.children[i].className = order[i] ? 'y' : 'n'; await W(28); }
    var top = (d.findings || []).slice(0, 3);
    a.appendChild(el('p', '', top.length ? 'Here is what a customer hits first:' : 'These checks found no gaps on the homepage. A homepage check is not a full review.'));
    for (i = 0; i < top.length; i++) { await W(380); var fx = el('div', 'ab-fx'); fx.appendChild(el('i', '', (i + 1) + '.')); var t = el('div'); t.appendChild(el('b', '', top[i].title + '.')); t.appendChild(document.createTextNode(' ' + top[i].why + ' ')); if (TAG[top[i].key]) t.appendChild(el('code', '', TAG[top[i].key])); fx.appendChild(t); a.appendChild(fx); }
    await W(350);
    var end = el('div', 'ab-end'), see = el('button', '', 'See all ' + d.total + ' checks'); see.type = 'button'; see.appendChild(svg('chev'));
    see.addEventListener('click', function () { G2.g.classList.remove('shut'); G2.hd.setAttribute('aria-expanded', 'true'); G2.hd.focus(); });
    end.appendChild(see);
    if (demo) { var mine = el('button', '', 'Run it on my site'); mine.type = 'button'; mine.appendChild(svg('chev')); mine.addEventListener('click', function () { input.focus(); }); end.appendChild(mine); var tag = el('span', 'ab-tag', 'Example run'); end.appendChild(tag); }
    else if (top.length) { var fix = el('button', '', 'Fix these for me'); fix.type = 'button'; fix.appendChild(svg('chev')); fix.addEventListener('click', function () {
      /* hand the audit to the next page, so nobody retypes their site, name or email */
      try { sessionStorage.setItem('fwAudit', JSON.stringify({ ref: d.ref || '', host: d.host, passed: d.passed, total: d.total, findings: d.gaps || d.findings, categories: d.categories, company: last.company || '', email: last.email || '' })); } catch (e) {}
      location.href = '/start?from=audit';
    }); end.appendChild(fix); }
    else { var call = el('a', '', 'Book a call'); call.href = '/call'; call.appendChild(svg('chev')); end.appendChild(call); }
    a.appendChild(end);
  }

  var last = {};
  function start(body) {
    last = body;
    stopDemo(); running = true; busy(true); run.replaceChildren();
    var call = fetch('/api/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { return d; }, function () { return { ok: false }; }); }, function () { return { ok: false, error: 'Could not reach the checker. Check your connection and try again.' }; });
    render(function () { return call; }, wait, false);
  }

  /* The example. A made-up shop with made-up results, labelled as an example, so a visitor can
     watch a run before typing anything. It never calls the server. */
  function cat(name, list) { var checks = list.map(function (x) { return { name: x[0], ok: x[1] }; }); return { name: name, total: checks.length, passed: checks.filter(function (x) { return x.ok; }).length, checks: checks }; }
  var SAMPLE = { ok: true, host: 'yourcabinetshop.com', total: 24, passed: 19, facts: { kb: 38, words: 412, images: 14 },
    categories: [
      cat('Phone', [['Built for phones', 1], ['Tap-to-call number', 0], ['Content that plays everywhere', 1]]),
      cat('Contact', [['Request form on the homepage', 0], ['Clear next step near the top', 1], ['Email or contact page', 1], ['Where you are or who you serve', 1]]),
      cat('Trust', [['Reviews on the homepage', 0], ['Picture when your link is shared', 1], ['Links to your social pages', 1], ['Privacy policy', 1], ['A finished page', 1]]),
      cat('Speed', [['Photos load only when needed', 1]]),
      cat('Freshness', [['Modern build', 1], ['Modern layout', 1], ['Current footer year', 1], ['Modern image formats', 0]]),
      cat('Search', [['Business details for Google', 1], ['Search-result title and description', 0], ['Main headline', 1], ['Image descriptions', 1], ['Skimmable page', 1]]),
      cat('Security', [['Secure connection (https)', 1], ['Everything loads securely', 1]])],
    findings: [
      { key: 'tel', title: 'Callers cannot tap your number', why: 'On a phone, a number that is plain text takes extra steps, and some people give up before they call.' },
      { key: 'form', title: 'There is no quick way to send a request', why: 'A visitor who is ready to ask after hours has no simple way to reach you from the homepage.' },
      { key: 'meta', title: 'Search results may not describe you well', why: 'Without a clear title and description, search engines pick their own text, and it may not sell what you do.' }] };
  var demoTok = null, demoDone = false;
  function stopDemo() { if (demoTok) { demoTok.dead = true; demoTok = null; if (!site || !running) { run.replaceChildren(); run.hidden = true; } } box.classList.remove('demo'); }
  function playDemo() {
    if (demoDone || running || site || input.value || document.activeElement === input) return;
    demoDone = true; var tok = demoTok = { dead: false }; site = SAMPLE.host;
    clearTimeout(timer); timer = -1; input.placeholder = 'yourbrand.com';
    box.classList.add('demo'); run.hidden = false; run.replaceChildren();
    var head = el('p', 'ab-demo'); head.appendChild(el('b', '', 'Example')); head.appendChild(document.createTextNode(' Audit yourcabinetshop.com. Show me what a customer hits first.')); run.appendChild(head);
    var W = function (ms) { return wait(ms).then(function () { if (tok.dead) throw tok; }); };
    render(function () { return W(700).then(function () { return SAMPLE; }); }, W, true).catch(function () {}).then(function () { if (demoTok === tok) { demoTok = null; site = ''; } });
  }
  ['focus', 'input', 'keydown'].forEach(function (ev) { input.addEventListener(ev, function () { if (demoTok) { stopDemo(); site = ''; } }); });
  if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); setTimeout(playDemo, 1400); } }, { threshold: 0.6 }); io.observe(box); }
})();
