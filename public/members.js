/* Members page: fills the group box from ?g= so a partner can share one link per group. */
(function () {
  var g = new URLSearchParams(location.search).get('g'), box = document.getElementById('notes');
  if (g && box && !box.value) box.value = g.replace(/[-_]+/g, ' ').slice(0, 200);
})();
