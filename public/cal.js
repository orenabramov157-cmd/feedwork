/* The HTML contains usable contact options even without JavaScript or a scheduler. */
(function () {
  var mount = document.getElementById('calMount');
  if (!mount) return;
  var url;
  try { url = new URL((window.FW_CALENDLY || '').trim()); } catch (_) { return; }
  if (url.protocol !== 'https:' || url.hostname !== 'calendly.com' || !/^\/[A-Za-z0-9._~-]+\/[A-Za-z0-9._~-]+\/?$/.test(url.pathname)) return;
  var fallback = mount.innerHTML;
  var direct = document.createElement('p');
  direct.className = 'scheduler-direct';
  var link = document.createElement('a');
  link.href = url.href; link.textContent = 'Open the booking calendar';
  link.target = '_blank'; link.rel = 'noopener'; direct.appendChild(link);
  url.searchParams.set('primary_color', '1775d0');
  url.searchParams.set('background_color', 'FFFFFF');
  url.searchParams.set('text_color', '0c2a4d');
  /* the page already says what the call is, so the widget shows only the calendar */
  url.searchParams.set('hide_event_type_details', '1');
  var box = document.createElement('div');
  box.className = 'calendly-inline-widget';
  box.setAttribute('data-url', url.href);
  /* on a phone the box keeps the height call.css gives it, so the page never scrolls */
  var phone = typeof window.matchMedia === 'function' && window.matchMedia('(max-width:820px)').matches;
  if (!phone) box.setAttribute('data-resize', 'true');
  box.style.minWidth = '280px'; /* height comes from call.css so the phone can fit one screen */
  mount.replaceChildren(direct, box);
  var script = document.createElement('script');
  script.src = 'https://assets.calendly.com/assets/external/widget.js'; script.async = true;
  /* the plain-HTML fallback already carries the booking link, so restoring it is enough */
  script.onerror = function () { mount.innerHTML = fallback; };
  /* the widget script only builds calendars on its own if it is on the page before the page
     finishes loading; added late, as here, it has to be told to build this one */
  script.onload = function () {
    if (window.Calendly && typeof window.Calendly.initInlineWidget === 'function' && !box.querySelector('iframe')) {
      box.removeAttribute('data-url');
      window.Calendly.initInlineWidget({ url: url.href, parentElement: box });
    }
  };
  document.head.appendChild(script);
  if (window.posthog) window.posthog.capture('book_call_view');
})();
