/* Homepage: the moving strip, the sample-result dots, and the score box, which carries the
   address a visitor types over to the score page. */
(function () {
  var strip = document.getElementById('tk');
  if (strip) strip.innerHTML = strip.innerHTML + strip.innerHTML + strip.innerHTML + strip.innerHTML;
  var dots = document.getElementById('dots'), count = document.getElementById('cnt');
  if (dots && count) {
    for (var i = 0; i < 24; i++) dots.appendChild(document.createElement('i'));
    var fill = function (n) { [].forEach.call(dots.children, function (d, k) { d.className = k < n ? 'on' : ''; }); count.textContent = 'Example: ' + n + ' of 24 checks passed'; };
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) fill(15);
    else { var n = 0, t = setInterval(function () { fill(++n); if (n >= 15) clearInterval(t); }, 110); }
  }
})();
