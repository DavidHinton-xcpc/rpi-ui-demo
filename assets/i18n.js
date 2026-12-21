/* Shared demo language state. localStorage key: rpi-demo-lang (zh | en). */
(function () {
  var stored = localStorage.getItem('rpi-demo-lang');
  var lang = stored === 'en' || stored === 'zh' ? stored : 'zh';
  window.rpiDemoLang = function () { return lang; };
  window.rpiDemoSetLang = function (next, reload) {
    lang = next === 'en' ? 'en' : 'zh';
    localStorage.setItem('rpi-demo-lang', lang);
    if (reload !== false) location.reload();
  };
  document.documentElement.dataset.lang = lang;
})();
