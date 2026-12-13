/* AI search hero: a terminal run. Ask, scan, fix, ask again. The right pane is the shop's site as an
   assistant reads it. The details are blacked out on purpose: the page shows how deep the work goes, not the recipe. Scripted example with made-up names, labelled on the page. */
(function () {
  var $ = function (i) { return document.getElementById(i); }, tm = $('tm'); if (!tm) return;
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, run = 0;
  var L = $('tmL'), C = $('tmC'), steps = [].slice.call($('tmS').children), view = L.parentNode;
  function wait(ms) { return new Promise(function (r) { setTimeout(r, RM ? 0 : ms); }); }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }
  function follow() { L.style.transform = 'translateY(' + Math.min(0, view.clientHeight - L.offsetHeight - 40) + 'px)'; }
  function line(parts, c) { var p = el('p', 'tm-ln' + (c ? ' ' + c : '')); parts.forEach(function (x) { p.appendChild(el('span', x[1] || '', x[0])); }); L.appendChild(p); follow(); requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.add('tm-on'); }); }); return p; }
  async function cmd(text, id) { var p = line([['> ', 'tm-b'], ['', 'tm-w']], 'tm-cmd tm-live'), s = p.lastChild; for (var i = 1; i <= text.length; i++) { if (id !== run) return; s.textContent = text.slice(0, i); await wait(22); } await wait(260); p.classList.remove('tm-live'); follow(); }
  function step(n) { steps.forEach(function (s, i) { s.className = i < n ? 'tm-done' : i === n ? 'tm-now' : ''; }); }
  var ROWS = 18, BAD = [1, 2, 4, 6, 7, 9, 10, 12, 14, 15, 17], WORD = ['weak', 'clash', 'blank'];
  function rnd(n) { var x = Math.sin(n * 91.7 + 4.1) * 43758.5; return x - Math.floor(x); }
  function bars(n, k, max) { var o = el('span', 'tm-zz'); for (var i = 0; i < k; i++) { var z = el('span', 'tm-z'); z.style.width = (2 + Math.round(rnd(n * 7 + i * 3) * max)) + 'ch'; o.appendChild(z); } return o; }
  var SHOPS = ['Example Cabinet Co.', 'Sample Woodworks', 'Demo Millwork'];
  function code() { C.replaceChildren(); var out = []; for (var i = 0; i < ROWS; i++) { var d = el('div', 'tm-cl' + (BAD.indexOf(i) >= 0 ? ' tm-bad' : '')); d.appendChild(el('i', '', String(i + 1))); d.appendChild(bars(i + 1, 2 + Math.floor(rnd(i + 40) * 3), 9)); C.appendChild(d); out.push(d); } return out; }
  function black(lead, n, word, cls) { var p = line([[lead, 'tm-d']]); p.appendChild(bars(n + 60, 1 + Math.floor(rnd(n + 9) * 2), 8)); var w = el('span', 'tm-st2 ' + cls, word); p.appendChild(w); follow(); return w; }
  async function play() {
    var id = ++run; L.replaceChildren(); L.style.transform = ''; var rows = code(); step(0);
    await wait(500); await cmd('ask "who makes custom cabinets near Springfield?"', id); if (id !== run) return;
    await wait(350);
    for (var i = 0; i < 3; i++) { if (id !== run) return; line([['  ' + (i + 1) + '  ', 'tm-d'], [SHOPS[i], 'tm-w']]); await wait(170); }
    await wait(450); line([['  your shop: not found', 'tm-no']]); await wait(1500); if (id !== run) return;
    step(1); await cmd('scan sample-shop.example --deep', id);
    for (i = 0; i < 26; i++) { if (id !== run) return; var ri = i % ROWS, bad = BAD.indexOf(ri) >= 0; rows.forEach(function (r, j) { r.classList.toggle('tm-hit', j === ri); }); black('  ', i, bad ? WORD[i % 3] : 'ok', bad ? 'tm-no' : 'tm-d'); await wait(88); }
    rows.forEach(function (r) { r.classList.remove('tm-hit'); }); await wait(700); if (id !== run) return; step(2); await cmd('fix --all', id);
    for (i = 0; i < BAD.length; i++) {
      if (id !== run) return; var st = black('  ', i + 30, 'working', 'tm-d'), r = rows[BAD[i]]; r.classList.add('tm-hit'); await wait(130);
      [].forEach.call(r.querySelectorAll('.tm-z'), function (z, j) { z.style.width = (4 + Math.round(rnd(i * 5 + j + 80) * 8)) + 'ch'; }); r.classList.remove('tm-bad'); r.classList.add('tm-ok'); await wait(150); r.classList.remove('tm-hit'); st.textContent = 'fixed'; st.className = 'tm-st2 tm-yes';
    }
    await wait(300); if (id !== run) return; line([['  approved by the owner', 'tm-yes']]);
    await wait(600); if (id !== run) return; step(3); await cmd('ask again', id); await wait(350); if (id !== run) return;
    var box = el('div', 'tm-rank'), it = SHOPS.concat(['Your shop']).map(function (n, j) { var d = el('div', j === 3 ? 'tm-me' : ''); d.appendChild(el('b', '', String(j + 1))); d.appendChild(el('span', '', n)); d.style.setProperty('--r', j); box.appendChild(d); return d; });
    L.appendChild(box); follow(); await wait(60); box.classList.add('tm-on'); await wait(1000);
    for (var pos = 2; pos >= 0; pos--) { if (id !== run) return; it[3].style.setProperty('--r', pos); it[3].firstChild.textContent = pos + 1; it[pos].style.setProperty('--r', pos + 1); it[pos].firstChild.textContent = pos + 2; await wait(620); }
    await wait(250); if (id !== run) return; line([['  your shop: found', 'tm-yes']]); step(4);
  }
  code(); tm.addEventListener('click', play); if ($('tmR')) $('tmR').addEventListener('click', play);
  if (!RM && 'IntersectionObserver' in window) { var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io.disconnect(); play(); } }, { threshold: .35 }); io.observe(tm); } else play();
  var secs = document.querySelectorAll('.sv-s');
  if ('IntersectionObserver' in window) { var o = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); o.unobserve(e.target); } }); }, { threshold: .2 }); [].forEach.call(secs, function (s) { o.observe(s); }); } else [].forEach.call(secs, function (s) { s.classList.add('seen'); });
})();
