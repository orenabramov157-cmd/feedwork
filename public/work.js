/* Websites and Ad creative pages: the moving strip, the before/after slider, and the buttons
   that switch between the two sample brands. Without this script each page still shows its
   first sample. */
(function () {
  var strip = document.getElementById('tk');
  if (strip) strip.innerHTML = strip.innerHTML + strip.innerHTML + strip.innerHTML + strip.innerHTML;
  function press(group, on) { [].forEach.call(group.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', b === on ? 'true' : 'false'); }); }

  var frame = document.getElementById('fr'), range = document.getElementById('rg');
  if (frame && range) {
    var set = function (v) { frame.style.setProperty('--p', v + '%'); };
    range.addEventListener('input', function () { set(range.value); });
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) {
      /* one slow sweep on arrival, so a visitor sees that the picture moves */
      var a = 0, id = setInterval(function () { a += 1.2; var v = 38 + Math.sin(a / 14) * 24; range.value = v; set(v); if (a > 88) clearInterval(id); }, 30);
      ['pointerdown', 'keydown'].forEach(function (e) { range.addEventListener(e, function () { clearInterval(id); }); });
    }
    var before = document.getElementById('bf'), after = document.getElementById('af'), oldL = document.getElementById('oldL'), newL = document.getElementById('newL');
    [].forEach.call(document.querySelectorAll('#baPick button'), function (b) {
      b.addEventListener('click', function () {
        press(b.parentNode, b); var k = b.getAttribute('data-k');
        before.src = '/websites/' + k + '-before.jpg'; after.src = '/websites/' + k + '-after.jpg';
        oldL.href = '/samples/' + k + '-before.html'; newL.href = '/samples/' + k + '-after.html';
      });
    });
  }

  var sets = document.querySelectorAll('.flow[data-k]');
  [].forEach.call(document.querySelectorAll('#adPick button'), function (b) {
    b.addEventListener('click', function () {
      press(b.parentNode, b);
      [].forEach.call(sets, function (s) { s.hidden = s.getAttribute('data-k') !== b.getAttribute('data-k'); });
    });
  });
})();
