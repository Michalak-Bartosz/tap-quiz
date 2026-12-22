// Apply the saved (or system) theme before first paint so dark mode never flashes light.
// External (not inline) so the production Content-Security-Policy can stay free of 'unsafe-inline' for scripts.
try {
  var settings = JSON.parse(localStorage.getItem('tapquiz_settings_v1') || '{}');
  var saved = settings.theme;
  if (settings.locale === 'pl' || settings.locale === 'en') document.documentElement.lang = settings.locale;
  // Fetch the language table of the visitor's language now, in parallel with the main script (see build/localePreloadPlugin.ts).
  var locale = settings.locale === 'pl' || settings.locale === 'en' ? settings.locale : String(navigator.language).toLowerCase().indexOf('pl') === 0 ? 'pl' : 'en';
  var chunks = document.querySelector('meta[name="tapquiz-locale-chunks"]');
  if (chunks && JSON.parse(chunks.content)[locale]) {
    var preload = document.createElement('link');
    preload.rel = 'modulepreload';
    preload.href = JSON.parse(chunks.content)[locale];
    document.head.appendChild(preload);
  }
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (dark) document.querySelector('meta[name="theme-color"]').setAttribute('content', '#121413');
} catch (e) { /* default light theme */ }
