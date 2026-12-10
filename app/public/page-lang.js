// ES / EN switch for a static page with one <section lang> per language. Shares the app's
// saved choice (src/lib/i18n.js). An external file: the CSP blocks inline scripts.
(function () {
  var KEY = 'lvprime.lang';
  var buttons = document.querySelectorAll('.lang-option');

  function show(lang) {
    document.documentElement.lang = lang;
    document.querySelectorAll('main > section').forEach(function (s) { s.hidden = s.lang !== lang; });
    document.querySelectorAll('[data-es]').forEach(function (el) { el.textContent = el.getAttribute('data-' + lang); });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.lang === lang)); });
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      try { localStorage.setItem(KEY, b.lang); } catch (e) { /* storage blocked */ }
      history.replaceState(null, '', '#' + b.lang);
      show(b.lang);
    });
  });

  var lang = location.hash.slice(1);
  if (lang !== 'es' && lang !== 'en') {
    try { lang = localStorage.getItem(KEY); } catch (e) { lang = null; }
  }
  show(lang === 'en' ? 'en' : 'es');
})();
