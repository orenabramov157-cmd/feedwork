/* AI search: the four-assistant visuals and the sample report. Examples only, labelled on the page. */
(function () {
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, $ = function (i) { return document.getElementById(i); };
  function wait(ms) { return new Promise(function (r) { setTimeout(r, RM ? 0 : ms); }); }
  function seen(e, t, f) { if (RM || !('IntersectionObserver' in window)) return f(); var io = new IntersectionObserver(function (x) { if (x[0].isIntersecting) { io.disconnect(); f(); } }, { threshold: t }); io.observe(e); }
  if ($('sh')) seen($('sh'), .4, function () { $('sh').classList.add('sh-on'); });

  /* The field: a site as blacked-out lines. Each assistant lights different ones, then the lines resolve into "Your shop". */
  var cv = $('xfrC'); if (cv) (function () {
    var g = cv.getContext('2d'), cap = $('xfrT'), keys = [].slice.call($('xfr').querySelectorAll('.xfr-i')), LINES = cap.getAttribute('data-l').split('|'), END = cap.textContent;
    var COL = [[12, 42, 77], [217, 119, 87], [120, 116, 222], [32, 128, 141]], BASE = [196, 204, 214], BLUE = [26, 130, 225], W, H, B = [], pitch, bh, run = 0, raf = 0, busy = false;
    var S = { grow: 0, k: -1, beam: 0, lit: [0, 0, 0, 0], end: 0 };
    function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function ease(t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3); }
    function build() {
      W = cv.clientWidth; H = cv.clientHeight; var d = Math.min(2, devicePixelRatio || 1), small = W < 640; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      pitch = small ? 5 : 7; bh = small ? 3.3 : 4.8;
      var m = document.createElement('canvas'); m.width = W; m.height = H; var q = m.getContext('2d', { willReadFrequently: true }), L = small ? ['Your', 'shop'] : ['Your shop'], fs = 100;
      q.font = '800 100px Switzer, system-ui, sans-serif'; var w = Math.max.apply(0, L.map(function (x) { return q.measureText(x).width; })); fs = Math.min(100 * W * (small ? .94 : .97) / w, H / L.length * (small ? 1.06 : .98));
      q.font = '800 ' + fs + 'px Switzer, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; L.forEach(function (x, i) { q.fillText(x, W / 2, H * (i + .5) / L.length - fs * .03); });
      var px = q.getImageData(0, 0, W, H).data; B = []; var n = 0;
      for (var y = 0; y + bh <= H; y += pitch) { var row = Math.min(H - 1, Math.round(y + bh / 2)), x = 0; while (x < W) { var len = 6 + rnd(++n) * (small ? 20 : 36), ink = px[(row * W + Math.min(W - 1, Math.round(x + 1))) * 4 + 3] > 120, e = x + 1; while (e < Math.min(W, x + len) && (px[(row * W + Math.round(e)) * 4 + 3] > 120) === ink) e++; if (e - x > 1.5) B.push({ x: x, y: y, w: e - x, ink: ink, r: rnd(n + .3), a: [0, 1, 2, 3].map(function (k) { var v = Math.sin(x * (.006 + k * .003) + y * (.021 - k * .004) + k * 2.1) + rnd(n * (k + 2)) * 1.25; return v > 1.22; }) }); x = e + (small ? 3 : 4.5); } }
    }
    function draw() {
      g.clearRect(0, 0, W, H); var bw = W * .16, bx = -bw + S.beam * (W + 2 * bw);
      for (var i = 0; i < B.length; i++) {
        var b = B[i], gr = ease(S.grow * 1.9 - (b.x / W) * .6 - b.r * .3); if (gr <= 0) continue;
        var c = BASE, m = 0, al = 1, ww = b.w * gr, k, cx = b.x + b.w / 2;
        for (k = 0; k < 4; k++) if (b.a[k] && S.lit[k] > 0) { var t = k === S.k ? (cx < bx ? 1 : 0) : 1; if (t * S.lit[k] >= m && t) { m = S.lit[k]; c = COL[k]; } }
        var r = BASE[0] + (c[0] - BASE[0]) * m, gg = BASE[1] + (c[1] - BASE[1]) * m, bl = BASE[2] + (c[2] - BASE[2]) * m;
        if (S.k >= 0) { var dd = Math.abs(cx - bx) / bw; if (dd < 1) { var h = (1 - dd) * (1 - dd) * .85, C = COL[S.k]; r += (C[0] - r) * h; gg += (C[1] - gg) * h; bl += (C[2] - bl) * h; } }
        if (S.end > 0) { var ee = ease(S.end * 1.9 - Math.abs(cx - W / 2) / W * 1.1 - b.r * .3); if (b.ink) { r += (BLUE[0] - r) * ee; gg += (BLUE[1] - gg) * ee; bl += (BLUE[2] - bl) * ee; ww += 2 * ee; } else al = 1 - .8 * ee; }
        g.globalAlpha = al; g.fillStyle = 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (bl | 0) + ')'; g.fillRect(b.x, b.y, ww, bh);
      }
      g.globalAlpha = 1;
    }
    function anim(ms, f, id) { return new Promise(function (ok) { if (RM) { f(1); draw(); return ok(); } var t0; function st(t) { if (id !== run) return ok(); if (!t0) t0 = t; var k = Math.min(1, (t - t0) / ms); f(k); draw(); if (k < 1) requestAnimationFrame(st); else ok(); } requestAnimationFrame(st); }); }
    function io(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
    function say(x, k) { keys.forEach(function (e, i) { e.classList.toggle('xfr-on', k === i || k === 9); }); cap.classList.add('xfr-off'); setTimeout(function () { cap.textContent = x; cap.classList.toggle('xfr-end', k === 9); cap.classList.remove('xfr-off'); }, RM ? 0 : 220); }
    async function read(k, id) { say(LINES[k], k); S.k = k; S.lit[k] = 1; var o = S.lit.slice(); await anim(1900, function (t) { S.beam = io(t); for (var j = 0; j < 4; j++) if (j !== k) S.lit[j] = o[j] * (1 - .55 * t); }, id); }
    async function finish(id) { say(END, 9); S.k = -1; var o = S.lit.slice(); await anim(2100, function (t) { S.end = t; S.lit = o.map(function (v) { return v * (1 - ease(t * 1.4)); }); }, id); }
    async function play() { var id = ++run; S = { grow: 0, k: -1, beam: 0, lit: [0, 0, 0, 0], end: 0 }; cap.classList.add('xfr-off'); await anim(1300, function (t) { S.grow = t; }, id); for (var k = 0; k < 4; k++) { if (id !== run) return; await read(k, id); await wait(250); } if (id === run) await finish(id); }
    async function one(k) { var id = ++run; S = { grow: 1, k: -1, beam: 0, lit: [0, 0, 0, 0], end: 0 }; await read(k, id); await wait(1400); if (id === run) await finish(id); }
    keys.forEach(function (e, k) { e.addEventListener('click', function () { one(k); }); });
    (document.fonts ? document.fonts.load('800 100px Switzer').then(function () { return document.fonts.ready; }) : Promise.resolve()).then(function () { build(); if (RM) { S.grow = S.end = 1; draw(); say(END, 9); } else { cap.classList.add('xfr-off'); seen(cv, .35, play); } var lw = cv.clientWidth; addEventListener('resize', function () { if (cv.clientWidth !== lw) { lw = cv.clientWidth; run++; build(); S = { grow: 1, k: -1, beam: 0, lit: [0, 0, 0, 0], end: 1 }; draw(); say(END, 9); } }); });
  })();

  /* sample report: before, then after. A lit logo means that assistant named the shop. */
  var vr = $('vluR'); if (vr) (function () {
    var btn = [].slice.call(vr.querySelectorAll('.vlu-w button')), num = $('vluN'), id = 0;
    async function set(a) { var me = ++id, to = +vr.getAttribute(a ? 'data-a' : 'data-b'), v = +num.textContent; vr.classList.toggle('vlu-after', a); btn.forEach(function (x) { x.setAttribute('aria-pressed', String((x.getAttribute('data-s') === 'a') === a)); }); while (v !== to) { v += v < to ? 1 : -1; await wait(95); if (me !== id) return; num.textContent = v; } }
    btn.forEach(function (x) { x.addEventListener('click', function () { set(x.getAttribute('data-s') === 'a'); }); });
    seen(vr, .55, async function () { var me = id; await wait(1700); if (me === id) set(true); });
  })();
})();
