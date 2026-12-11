/* "We checked" section: the balls drift like they are floating in water. One animation loop moves
   them with transforms only, and every value eases toward its target, so scrolling never steps. */
(function () {
  var dv = document.getElementById('dv'); if (!dv) return;
  var bbs = dv.querySelector('.bbs'); if (!bbs) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]still/.test(location.search)) return;
  var balls = [].map.call(bbs.querySelectorAll('.bb'), function (el, i) {
    return { el: el, ph: i * 1.7 + 0.4, sx: 0.23 + (i % 3) * 0.05, sy: 0.19 + (i % 4) * 0.04, depth: (i % 2 ? -1 : 1) * (0.6 + (i % 3) * 0.25), x: 0, y: 0, s: 1 };
  });
  var target = 0.5, eased = 0.5, mx = 0, my = 0, emx = 0, emy = 0, on = false, raf = 0, last = 0;
  function read() { var r = bbs.getBoundingClientRect(); target = Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight + r.height))); }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    var k = 1 - Math.pow(0.0015, dt);            /* frame-rate independent easing */
    eased += (target - eased) * k * 0.55; emx += (mx - emx) * k * 0.5; emy += (my - emy) * k * 0.5;
    var t = ts / 1000, small = innerWidth < 820, amp = small ? 5 : 11, par = small ? 26 : 62;
    for (var i = 0; i < balls.length; i++) { var b = balls[i];
      var x = Math.sin(t * b.sx + b.ph) * amp + Math.sin(t * b.sx * 0.37 + b.ph * 2) * amp * 0.5 + emx * 16 * b.depth;
      var y = Math.cos(t * b.sy + b.ph) * amp + (0.5 - eased) * par * b.depth + emy * 12 * b.depth;
      var s = 1 + Math.sin(t * 0.31 + b.ph) * 0.022 + (eased - 0.5) * 0.1;
      b.el.style.translate = x.toFixed(2) + 'px ' + y.toFixed(2) + 'px'; b.el.style.scale = s.toFixed(4);
    }
  }
  function start() { if (!on) { on = true; last = 0; read(); raf = requestAnimationFrame(frame); } }
  function stop() { on = false; cancelAnimationFrame(raf); }
  addEventListener('scroll', read, { passive: true }); addEventListener('resize', read);
  bbs.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse') return; var r = bbs.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; });
  bbs.addEventListener('pointerleave', function () { mx = 0; my = 0; });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es[0].isIntersecting ? start() : stop(); }, { rootMargin: '200px' }).observe(bbs); else start();
  /* each number counts up as its ball arrives */
  var done = false;
  function count() { if (done) return; done = true;
    [].forEach.call(bbs.querySelectorAll('.bb b'), function (b, i) { var to = parseInt(b.textContent, 10); if (!to) return; var t0 = null; b.textContent = '0%';
      setTimeout(function () { requestAnimationFrame(function step(ts) { if (!t0) t0 = ts; var q = Math.min(1, (ts - t0) / 1100), e = 1 - Math.pow(1 - q, 4); b.textContent = Math.round(to * e) + '%'; if (q < 1) requestAnimationFrame(step); }); }, 90 * i); }); }
  new MutationObserver(function () { if (dv.classList.contains('inv')) count(); }).observe(dv, { attributes: true, attributeFilter: ['class'] });
  if (dv.classList.contains('inv')) count();
})();
