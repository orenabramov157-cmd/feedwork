/* The page after "Fix these for me" on the homepage audit box. The box hands over the audit it just
   ran (site, score, gaps, business name, email) in sessionStorage, so this page shows their own
   result and needs one press. Without that hand-off the normal Start a project form stays. */
(function () {
  var A = null;
  try { if (new URLSearchParams(location.search).get('from') === 'audit') A = JSON.parse(sessionStorage.getItem('fwAudit') || 'null'); } catch (e) {}
  if (!A || !A.host || !(A.total > 0) || !Array.isArray(A.categories)) return;
  document.documentElement.classList.add('fx');
  var P = {
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.7L16 9.5"/>',
    arr: '<path d="M5 12h14M13 6l6 6-6 6"/>', Phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
    Contact: '<path d="M4 5h16v11H9l-5 4z"/>', Trust: '<path fill="currentColor" stroke="none" d="M6.00 0.60L7.44 4.32L11.42 4.54L8.33 7.06L9.35 10.91L6.00 8.75L2.65 10.91L3.67 7.06L0.58 4.54L4.56 4.32ZM17.50 0.60L18.94 4.32L22.92 4.54L19.83 7.06L20.85 10.91L17.50 8.75L14.15 10.91L15.17 7.06L12.08 4.54L16.06 4.32ZM29.00 0.60L30.44 4.32L34.42 4.54L31.33 7.06L32.35 10.91L29.00 8.75L25.65 10.91L26.67 7.06L23.58 4.54L27.56 4.32ZM40.50 0.60L41.94 4.32L45.92 4.54L42.83 7.06L43.85 10.91L40.50 8.75L37.15 10.91L38.17 7.06L35.08 4.54L39.06 4.32ZM52.00 0.60L53.44 4.32L57.42 4.54L54.33 7.06L55.35 10.91L52.00 8.75L48.65 10.91L49.67 7.06L46.58 4.54L50.56 4.32Z"/>', Search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    Speed: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>', Freshness: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', Security: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'
  };
  function svg(n) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = P[n] || P.file; if (n === 'Trust') { s.setAttribute('viewBox', '0 0 58 12'); s.setAttribute('class', 'yy-stars'); } return s; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) p.appendChild(typeof arguments[i] === 'string' ? document.createTextNode(arguments[i]) : arguments[i]); return p; }
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  var miss = A.total - A.passed, findings = Array.isArray(A.findings) ? A.findings : [];
  var submission = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);

  function build() {
    var main = document.getElementById('main'); if (!main) return;
    var S = el('section', 'yy pad');
    S.appendChild(add(el('p', 'yy-k'), svg('file'), 'Your audit: ' + A.host));
    S.appendChild(add(el('p', 'yy-big'), el('b', '', String(A.passed)), ' of ' + A.total, el('span', '', 'checks passed')));
    var sq = el('div', 'yy-sq'), n = 0; sq.setAttribute('aria-hidden', 'true');
    A.categories.forEach(function (c) { (c.checks || []).forEach(function (k) { var i = el('i', k.ok ? '' : 'm'); i.style.animationDelay = (n++ * 28) + 'ms'; sq.appendChild(i); }); });
    S.appendChild(sq);
    S.appendChild(add(el('h1', 'yy-h'), miss === 1 ? 'We can close the last one. ' : 'We can close the other ' + miss + '. ', el('em', '', 'Get it fixed.')));

    var form = el('form', 'yy-f'); form.noValidate = true;
    var to = el('p', 'yy-to'), who = el('span'), change = el('button', 'yy-lk', 'Change'); change.type = 'button';
    add(to, svg('mail'), who, change); form.appendChild(to);
    function field(id, label, hint, type, value, auto) {
      var w = el('div', 'yy-u'), l = el('label', '', label), i = type === 'area' ? el('textarea') : el('input');
      l.htmlFor = i.id = 'yy-' + id; if (hint) add(l, ' ', el('em', '', hint));
      if (type === 'area') { i.rows = 3; i.maxLength = 3000; } else { i.type = type; i.maxLength = 160; if (auto) i.autocomplete = auto; }
      i.value = value || ''; add(w, l, i); return { w: w, i: i };
    }
    var co = field('co', 'Business name', '', 'text', A.company, 'organization'), em = field('em', 'Send the quote to', '', 'email', A.email, 'email');
    var ph = field('ph', 'Phone', 'optional', 'tel', '', 'tel'), nt = field('nt', 'Anything to add?', 'optional', 'area', '');
    nt.i.placeholder = 'A deadline, a budget, something we missed.';
    var edit = add(el('div'), co.w, em.w), more = add(el('div'), ph.w, nt.w); edit.hidden = more.hidden = true;
    add(form, edit, more);
    function showWho() { who.replaceChildren(); add(who, 'Quote goes to ', el('b', '', em.i.value.trim()), ' for ', el('b', '', co.i.value.trim())); }
    function openEdit(focus) { edit.hidden = false; to.hidden = true; if (focus) focus.focus(); }
    if (co.i.value.trim() && EMAIL.test(em.i.value.trim())) showWho(); else openEdit();
    change.addEventListener('click', function () { openEdit(em.i); });
    var go = add(el('button', 'yy-btn'), 'Send me the quote ', svg('arr')); go.type = 'submit';
    var noteBtn = el('button', 'yy-note', 'Add a note or phone number first'); noteBtn.type = 'button';
    noteBtn.addEventListener('click', function () { more.hidden = false; noteBtn.hidden = true; nt.i.focus(); });
    var msg = el('p', 'yy-msg', ''); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    add(form, add(el('div'), go), noteBtn, msg); S.appendChild(form);
    function say(t, bad) { msg.textContent = t; msg.className = 'yy-msg' + (bad ? ' bad' : ''); }
    var sending = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (sending) return;
      var company = co.i.value.trim(), email = em.i.value.trim();
      co.i.setAttribute('aria-invalid', company ? 'false' : 'true'); em.i.setAttribute('aria-invalid', EMAIL.test(email) ? 'false' : 'true');
      if (!company) { openEdit(co.i); return say('Enter your business name.', true); }
      if (!EMAIL.test(email)) { openEdit(em.i); return say('Enter a valid email address so we can send the quote.', true); }
      var notes = ['Pressed "Fix these for me" after the homepage audit.', A.host + ': ' + A.passed + ' of ' + A.total + ' checks passed.'];
      if (findings.length) notes.push('Gaps found: ' + findings.map(function (f) { return f.title; }).join('; ') + '.');
      if (A.ref) notes.push('Audit ref: ' + A.ref);
      if (nt.i.value.trim()) notes.push('', 'Their note:', nt.i.value.trim());
      var body = { company: company, name: '', email: email, phone: ph.i.value.trim(), website: A.host, need: 'Website fixes from audit', notes: notes.join('\n').slice(0, 4000), fax: '', page: location.pathname, submissionId: submission, prospectToken: window.fwToken || '' };
      try { body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (x) { body.timezone = ''; }
      sending = true; go.disabled = true; say('Sending…');
      fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j || j.ok !== true) throw new Error('no'); }); })
        .then(function () {
          var done = el('div', 'yy-done'), h = add(el('h2'), el('b', '', 'Sent.'), ' Your quote is on its way.'); h.tabIndex = -1;
          add(done, h, add(el('p'), 'A person goes through your audit by hand. You get scope, price and date at ', el('b', '', email), ' within two business days.'));
          var old = S.querySelector('.yy-h'); if (old) old.remove(); form.replaceWith(done); h.focus();
          try { sessionStorage.removeItem('fwAudit'); } catch (x) {}
          if (window.posthog) window.posthog.capture('audit_fix_request_sent', { prospect_token: body.prospectToken || null });
        })
        .catch(function () { sending = false; go.disabled = false; say('That did not go through. Try again, email consult@feedworkstudio.com, or call +1 424-738-9011.', true); });
    });

    /* every gap as one level row: icon, what is wrong, why it matters, which group. The first six show;
       the rest open on a press, so one gap or twenty sit in the same layout. */
    var gaps = findings.map(function (f) { return { cat: f.cat, title: f.title, why: f.why || '' }; });
    if (gaps.length) {
      var wrap = el('div', 'yy-gaps'), list = el('ul', 'yy-list'), SHOW = 6;
      wrap.appendChild(add(el('h2', 'yy-sub'), 'What we would fix', el('small', '', gaps.length + (gaps.length === 1 ? ' gap' : ' gaps'))));
      gaps.forEach(function (g, i) {
        var li = el('li'); if (i >= SHOW) li.hidden = true;
        var t = el('div'); t.appendChild(el('b', '', g.title)); if (g.why) t.appendChild(el('span', '', g.why));
        add(li, add(el('i'), svg(g.cat)), t, el('small', '', g.cat)); list.appendChild(li);
      });
      wrap.appendChild(list);
      if (gaps.length > SHOW) {
        var all = el('button', 'yy-all', 'Show all ' + gaps.length); all.type = 'button';
        all.addEventListener('click', function () { [].forEach.call(list.children, function (li) { li.hidden = false; }); all.remove(); });
        wrap.appendChild(all);
      }
      S.appendChild(wrap);
    }
    var next = el('ol', 'yy-next');
    [['eye', 'A person reads it.', 'Not a bot. We go through your audit by hand.'], ['mail', 'You get a written quote.', 'Scope, price and date, within two business days.'], ['ok', 'You approve it first.', 'The quote is free. No obligation.']]
      .forEach(function (s) { next.appendChild(add(el('li'), add(el('i'), svg(s[0])), add(el('div'), el('b', '', s[1]), el('span', '', s[2])))); });
    S.appendChild(next);
    main.insertBefore(S, main.firstChild);
    document.title = 'Your audit: ' + A.host + ' | Feedwork Studio';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
