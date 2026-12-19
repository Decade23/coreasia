(function () {
  var root = document.documentElement;
  var btn = document.getElementById('toggleTheme');
  var lbl = document.getElementById('themeLabel');
  if (!btn || !lbl) return;
  function isDark() {
    var cur = root.getAttribute('data-theme');
    if (cur === 'dark') return true;
    if (cur === 'light') return false;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function sync() {
    lbl.textContent = isDark() ? 'Mode Terang' : 'Mode Gelap';
  }
  btn.addEventListener('click', function () {
    root.setAttribute('data-theme', isDark() ? 'light' : 'dark');
    sync();
  });
  sync();
})();
