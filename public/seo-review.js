/* Free SEO review booking page. Shows the visitor's own score if they came from the score
   page (kept in this tab's session only, never in the address), then loads the booking
   calendar straight into a frame so it does not depend on a third-party script. */
(function () {
  try {
    var s = JSON.parse(sessionStorage.getItem('fwScore') || 'null');
    if (s && /^[a-z0-9.-]{3,120}$/.test(String(s.host)) && Number.isInteger(s.passed) && Number.isInteger(s.total) && s.total > 0 && s.total <= 50 && s.passed >= 0 && s.passed <= s.total) {
      document.getElementById('yourNum').textContent = String(s.passed);
      document.getElementById('yourOf').textContent = 'of ' + s.total;
      document.getElementById('yourHost').textContent = s.host;
      var bar = document.getElementById('yourBar');
      for (var i = 0; i < s.total; i++) { var seg = document.createElement('i'); if (i < s.passed) seg.className = 'on'; seg.style.setProperty('--d', i); bar.appendChild(seg); }
      document.getElementById('yourScore').hidden = false;
    }
  } catch (e) { /* no stored score: the page works without it */ }

  var box = document.getElementById('calBox');
  if (!box) return;
  var url;
  try { url = new URL(box.getAttribute('data-url')); } catch (e) { return; }
  if (url.protocol !== 'https:' || url.hostname !== 'calendly.com') return;
  url.searchParams.set('embed_domain', location.hostname);
  url.searchParams.set('embed_type', 'Inline');
  url.searchParams.set('hide_gdpr_banner', '1');
  url.searchParams.set('hide_event_type_details', '1');
  url.searchParams.set('primary_color', '1a82e1');
  url.searchParams.set('text_color', '0c2a4d');
  url.searchParams.set('background_color', 'ffffff');
  var wait = document.getElementById('calWait');
  var frame = document.createElement('iframe');
  frame.className = 'sc-cal-frame';
  frame.title = 'Pick a time for your free SEO review';
  frame.setAttribute('loading', 'eager');
  var loaded = false;
  /* the frame "loads" a few seconds before Calendly has drawn anything, and Calendly reports
     the calendar as viewed a moment before it paints it. Measured 2026-11-30: load at 3.3s,
     viewed at 7.7s, and on screen within about 2s of that. So the placeholder stays up until a
     little after "viewed", or a while after load if that message never comes. */
  function reveal() { if (wait) wait.hidden = true; frame.classList.add('is-in'); }
  frame.addEventListener('load', function () { loaded = true; setTimeout(reveal, 7000); });
  window.addEventListener('message', function (e) {
    if (e.origin === 'https://calendly.com' && e.data && e.data.event === 'calendly.event_type_viewed') { loaded = true; setTimeout(reveal, 1800); }
  });
  /* a blocker or a slow connection can leave the frame empty: after a few seconds, stop
     waiting and make the direct link the thing to press */
  setTimeout(function () {
    if (loaded) return;
    var direct = document.getElementById('calDirect');
    if (wait) {
      wait.textContent = '';
      var p = document.createElement('p');
      p.textContent = 'The calendar is not loading here. Open it in a new tab to pick a time.';
      wait.appendChild(p);
      if (direct) { direct.className = 'btn'; direct.textContent = 'Open the calendar'; wait.appendChild(direct); }
    }
    frame.remove();
    box.classList.add('is-fallback');
  }, 8000);
  frame.src = url.href;
  box.insertBefore(frame, box.firstChild);
  if (window.posthog) window.posthog.capture('seo_review_view');
})();
