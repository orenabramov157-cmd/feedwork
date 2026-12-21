/* Receptionist page. The hero is one night call, told in big type the way you would hear it: the phone
   rings, the receptionist answers, the caller explains, your phone rings. It is an example call and is
   labelled as one. The only real proof on the page is the phone number. */
(function () {
  var win = document.getElementById('rcWin'); if (!win) return;
  var roll = document.getElementById('rcRoll'), clock = document.getElementById('rcClock'), mm = document.getElementById('rcM'), ss = document.getElementById('rcS'), replay = document.getElementById('rcReplay');
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }

  var CALL = [
    ['ring', '', 'Ring.', 1500],
    ['r', 'Receptionist', 'Thanks for calling. This is the shop\u2019s automated receptionist. What is going on?', 1100],
    ['c', 'Caller', 'My basement is flooding.', 900],
    ['r', 'Receptionist', 'What is the address?', 800],
    ['c', 'Caller', '48 Sample Street. It is the water heater.', 900],
    ['r', 'Receptionist', 'That is urgent. I am ringing the on-call tech now. Stay with me.', 1000],
    ['e', '', 'Your phone rings.', 2000, 15, true],
    ['g', '', 'You pick up. The caller never heard a voicemail.', 1700],
    ['c', '', 'Summary sent to you: flooding, water heater, 48 Sample Street.', 4200, 16]
  ];
  var lines = CALL.map(function (c) {
    var p = el('p', 'rc-ln ' + c[0]); if (c[1]) p.appendChild(el('small', '', c[1]));
    p._w = c[2].split(' ').map(function (w, i) { var s = el('span', 'w', w); if (i) p.appendChild(document.createTextNode(' ')); p.appendChild(s); return s; });
    roll.appendChild(p); return p;
  });
  function show(n) { lines.forEach(function (l, i) { l.classList.toggle('now', i === n); l.classList.toggle('past', i < n); }); var l = lines[n]; roll.style.transform = 'translateY(' + (win.clientHeight - l.offsetTop - l.offsetHeight - 22) + 'px)'; }
  var sec = 0, min = 14, tick = 0;
  function paint() { mm.textContent = '2:' + min; ss.textContent = ':' + (sec < 10 ? '0' : '') + sec; }
  var tok = { dead: false }, on = false;
  async function play() {
    var me = tok = { dead: false };
    while (!me.dead) {
      lines.forEach(function (l) { l.classList.remove('now', 'past'); l._w.forEach(function (w) { w.classList.remove('on'); }); });
      min = 14; sec = 0; paint(); clearInterval(tick); tick = setInterval(function () { sec = (sec + 1) % 60; paint(); }, 1000);
      await wait(700);
      for (var n = 0; n < CALL.length; n++) {
        if (me.dead) return; var c = CALL[n];
        if (c[4]) { min = c[4]; sec = n === CALL.length - 1 ? 2 : 31; paint(); }
        show(n); if (c[5]) { clock.classList.remove('buzz'); void clock.offsetWidth; clock.classList.add('buzz'); }
        for (var k = 0; k < lines[n]._w.length; k++) { if (me.dead) return; lines[n]._w[k].classList.add('on'); await wait(c[0] === 'ring' ? 0 : 75); }
        await wait(c[3]);
      }
      clearInterval(tick);
    }
  }
  if (RM) { lines.forEach(function (l) { l._w.forEach(function (w) { w.classList.add('on'); }); }); show(CALL.length - 1); min = 16; sec = 2; paint(); }
  else if ('IntersectionObserver' in window) { new IntersectionObserver(function (e) { if (e[0].isIntersecting && !on) { on = true; play(); } else if (!e[0].isIntersecting && on) { on = false; tok.dead = true; clearInterval(tick); } }, { threshold: 0.35 }).observe(win); } else play();
  replay.addEventListener('click', function () { tok.dead = true; clearInterval(tick); on = true; play(); });
  window.addEventListener('resize', function () { var n = lines.findIndex(function (l) { return l.classList.contains('now'); }); if (n >= 0) show(n); });

  /* ---- sections ease in as they arrive ---- */
  var secs = document.querySelectorAll('.sv-s,.sv-end');
  if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); if (e.target.id === 'rxFork') flow('u'); } }); }, { threshold: 0.28 }); [].forEach.call(secs, function (s) { io.observe(s); }); }
  else [].forEach.call(secs, function (s) { s.classList.add('seen'); });

  /* ---- the number, digit by digit ---- */
  var num = document.getElementById('rxNum');
  if (num) { var txt = num.getAttribute('data-n'); num.setAttribute('aria-label', 'Call ' + txt); [].forEach.call(txt, function (ch, k) { var s = el('i', k < 5 ? 'oc' : '', ch === ' ' ? ' ' : ch); s.style.setProperty('--d', (k * 45) + 'ms'); s.setAttribute('aria-hidden', 'true'); num.appendChild(s); }); }

  /* ---- urgent or morning ---- */
  var steps = document.querySelectorAll('#rxFlow li'), end = document.getElementById('rxEnd'), picks = document.querySelectorAll('.rx-pick button'), det = document.getElementById('rxDet'), run = 0;
  var IC = { bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>', cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/><path d="m9 15 2 2 4-4"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><path d="M7.5 8h.01"/>', pers: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>' };
  var ENDS = { u: ['Rings you first', 'Your phone rings before anything else happens. The caller stays on the line.', '#1f9d6b', 'Name, address, and that water is on the floor right now.', 'bell'],
               b: ['Books the visit', 'Thursday at 9 goes on your calendar, in a slot you left open. The caller hears it confirmed, and can get it by text once texting is set up.', '#1775d0', 'Name, address, and what is wrong.', 'cal'],
               p: ['Says your price', 'Only the prices you gave it, in your words. It never makes up a number.', '#1775d0', 'Which job they are asking about.', 'tag'],
               h: ['Passes the call to you', 'In the hours you set, your phone rings. Outside them it takes a message.', '#1f9d6b', 'Who is calling and what it is about.', 'pers'],
               w: ['Waits for morning', 'Nobody wakes you. It is at the top of your summary when you get up.', '#1775d0', 'Name, number, and what they want quoted.', 'sun'] };
  function flow(k) {
    var id = ++run, e = ENDS[k];
    [].forEach.call(picks, function (p) { p.setAttribute('aria-pressed', String(p.getAttribute('data-k') === k)); });
    [].forEach.call(steps, function (s) { s.classList.remove('on'); });
    setTimeout(function () { if (id !== run) return; end.querySelector('b').textContent = e[0]; end.querySelector('span').textContent = e[1]; end.style.setProperty('--lc', e[2]); det.textContent = e[3]; end.querySelector('svg').innerHTML = IC[e[4]]; }, 260);
    [].forEach.call(steps, function (s, n) { setTimeout(function () { if (id === run) s.classList.add('on'); }, RM ? 0 : 420 + n * 520); });
  }
  [].forEach.call(picks, function (p) { p.addEventListener('click', function () { flow(p.getAttribute('data-k')); }); });

  /* ---- the bill, worked out in front of them ---- */
  var sl = document.getElementById('rxMin'), big = document.getElementById('rxBig'), math = document.getElementById('rxMath'), mins = document.getElementById('rxMins');
  function bill() {
    var m = Number(sl.value), extra = Math.max(0, m - 500), total = 449 + extra * 0.35;
    sl.style.setProperty('--p', (m / 10) + '%'); mins.textContent = m + ' minutes';
    big.firstChild.nodeValue = '$' + (extra ? total.toFixed(2) : '449');
    math.replaceChildren();
    if (extra) { math.appendChild(document.createTextNode('$449 + ' + extra + ' extra minutes × $0.35 = ')); math.appendChild(el('b', '', '$' + total.toFixed(2))); }
    else math.appendChild(document.createTextNode(m + ' of your 500 included minutes. Nothing extra.'));
  }
  if (sl) { sl.addEventListener('input', bill); bill(); }
  /* ---- the others' prices climb up from ours ---- */
  var vs = document.getElementById('rxVs');
  if (vs && !RM && 'IntersectionObserver' in window) {
    var ns = vs.querySelectorAll('.rx-them span');
    [].forEach.call(ns, function (n) { n.textContent = '$486'; });
    var vo = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return; vo.disconnect();
      [].forEach.call(ns, function (n, i) {
        var to = Number(n.getAttribute('data-v')), t0 = null, dur = 900 + i * 260;
        setTimeout(function () { requestAnimationFrame(function step(t) { if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); n.textContent = '$' + Math.round(486 + (to - 486) * e).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(step); }); }, 350 + i * 120);
      });
    }, { threshold: 0.35 });
    vo.observe(vs.querySelector('.rx-them'));
  }
})();
/* phone: rings, you answer, you hear the job, then the caller is put through */
(function () {
  var ph = document.getElementById('rxPh'); if (!ph) return;
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var w = document.getElementById('rxPhW'), t = document.getElementById('rxPhT'), inn = ph.querySelector('.ph-in');
  var MSG = 'Urgent job. Burst pipe at 48 Sample Street, water on the floor. Pat wants someone tonight.'.split(' ');
  var run = 0;
  function play() {
    var id = ++run; ph.classList.remove('on', 'done'); inn.classList.add('ring'); w.textContent = ''; t.textContent = '0:01';
    if (RM) { inn.classList.remove('ring'); ph.classList.add('on', 'done'); w.textContent = MSG.join(' '); return; }
    setTimeout(function () {
      if (id !== run) return; inn.classList.remove('ring'); ph.classList.add('on');
      var n = 0, sec = 1;
      var tick = setInterval(function () { if (id !== run) return clearInterval(tick); sec++; t.textContent = '0:0' + Math.min(sec, 9); }, 1000);
      (function word() { if (id !== run) return; if (n < MSG.length) { w.textContent += (n ? ' ' : '') + MSG[n++]; setTimeout(word, 230); } else { ph.classList.add('done'); setTimeout(function () { clearInterval(tick); }, 1200); } })();
    }, 2600);
  }
  ph.addEventListener('click', play);
  if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); play(); } }, { threshold: .5 }); io.observe(ph); } else play();
})();
