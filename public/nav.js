/* Site menu: the button next to the logo opens every page in one panel, no prices.
   Closes with the button, Escape, a click outside, or tabbing out of it. */
(function () {
  var b = document.getElementById('nvb'), p = document.getElementById('nvp');
  if (!b || !p) return;
  var nav = b.closest('header');
  function set(open, focusBack) {
    p.hidden = !open;
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    b.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (!open && focusBack) b.focus();
  }
  b.addEventListener('click', function (e) { e.stopPropagation(); set(p.hidden); });
  document.addEventListener('click', function (e) { if (!p.hidden && !p.contains(e.target)) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !p.hidden) set(false, true); });
  nav.addEventListener('focusout', function (e) { if (!p.hidden && e.relatedTarget && !nav.contains(e.relatedTarget)) set(false); });
  [].forEach.call(p.querySelectorAll('a'), function (a) {
    if (a.getAttribute('href') === location.pathname.replace(/\.html$/, '')) a.setAttribute('aria-current', 'page');
  });
})();
