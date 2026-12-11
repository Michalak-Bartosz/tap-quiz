// 404 page language: the saved app language, else the browser's (Polish or English). External for the CSP.
try {
  var settings = JSON.parse(localStorage.getItem('tapquiz_settings_v1') || '{}');
  var lang = settings.locale === 'pl' || settings.locale === 'en' ? settings.locale : /^pl/i.test(navigator.language || '') ? 'pl' : 'en';
  document.documentElement.lang = lang;
} catch (e) { document.documentElement.lang = 'en'; }
