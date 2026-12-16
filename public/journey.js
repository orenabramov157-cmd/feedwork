document.querySelectorAll('.mobile-menu').forEach(function(menu){menu.addEventListener('keydown',function(e){if(e.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}});menu.querySelectorAll('a').forEach(function(link){link.addEventListener('click',function(){menu.open=false;});});});

/* the free homepage promo card (promo.js decides where and when) */
(function(){var s=document.createElement("script");s.src="/promo.js?v=8";s.defer=true;document.head.appendChild(s);})();
