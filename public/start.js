/* Start a project: shows the form one question at a time. The form itself, its checks on
   send and the request to the server all live in req.js; this only moves between steps, and
   stops at step two until there is a business name and a way to reply. */
(function () {
  var form = document.getElementById('reqForm');
  if (!form) return;
  var steps = [].slice.call(form.querySelectorAll('.stp')), bars = form.querySelectorAll('.pg i'), label = document.getElementById('pgt');
  var EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  function field(name) { return form.querySelector('[name="' + name + '"]'); }
  function error(name, message) {
    field(name).setAttribute('aria-invalid', message ? 'true' : 'false');
    document.getElementById(name + '-error').textContent = message;
  }
  function show(n, focus) {
    steps.forEach(function (s, i) { s.hidden = i !== n; });
    [].forEach.call(bars, function (b, i) { b.className = i <= n ? 'on' : ''; });
    label.textContent = 'Question ' + (n + 1) + ' of ' + steps.length;
    if (focus) { var first = steps[n].querySelector('input:not([type=radio]),textarea,input:checked'); if (first) first.focus(); }
  }
  function contactOk() {
    var company = field('company').value.trim(), email = field('email').value.trim(), phone = field('phone').value.trim(), first = '';
    ['company', 'email', 'phone'].forEach(function (n) { error(n, ''); });
    if (!company) { error('company', 'Enter your business name.'); first = 'company'; }
    if (!email && !phone) { error('email', 'Add an email or phone number so we can reply.'); error('phone', 'An email or phone number is required.'); first = first || 'email'; }
    else if (email && !EMAIL.test(email)) { error('email', 'Enter a valid email address.'); first = first || 'email'; }
    if (first) field(first).focus();
    return !first;
  }
  [].forEach.call(form.querySelectorAll('[name="need"]'), function (radio) {
    radio.addEventListener('click', function () { setTimeout(function () { show(1, true); }, 160); });
  });
  form.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go]') : null;
    if (!t) return;
    var to = Number(t.getAttribute('data-go'));
    if (to === 2 && !contactOk()) return;
    show(to, true);
  });
  /* Enter inside step two moves on instead of sending a half-filled form */
  steps[1].addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (contactOk()) show(2, true); }
  });
  show(0, false);
})();
