/* Booking and technical rider share the public site's locale preference. */
(() => {
  const supported = ['en', 'es', 'ja', 'de'];
  const key = 'ncc-language-v1';
  const translations = window.NCCPortalTranslations || {};
  const originals = new WeakMap();
  const originalAttributes = new WeakMap();
  function defaultLanguage() {
    let zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
    if (/^(America\/|Brazil\/|Mexico\/|Chile\/|Canada\/|US\/)/i.test(zone) || /^(Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)$/i.test(zone)) return 'en';
    if (/^Asia\/Tokyo$/i.test(zone)) return 'ja';
    if (/^Europe\/(Berlin|Busingen|Vienna|Vaduz)$/i.test(zone)) return 'de';
    const primary = (navigator.language || '').toLowerCase().split(/[-_]/)[0];
    return ['ja','de'].includes(primary) ? primary : 'en';
  }
  let stored;
  try { stored = localStorage.getItem(key); } catch {}
  const incoming = new URLSearchParams(location.search).get('lang');
  let language = supported.includes(incoming) ? incoming : supported.includes(stored) ? stored : defaultLanguage();
  const t = source => translations[source]?.[supported.indexOf(language) - 1] ?? source;
  const save = () => { try { localStorage.setItem(key, language); } catch {} };
  function apply() {
    document.documentElement.lang = language;
    document.documentElement.dataset.language = language;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement?.closest('script,style,textarea,input,[data-lang]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!originals.has(node)) originals.set(node, node.textContent);
      const original = originals.get(node);
      const source = original.trim();
      if (source && Object.hasOwn(translations, source)) node.textContent = original.replace(source, t(source));
    }
    document.querySelectorAll('[placeholder],[aria-label],img[alt]').forEach(node => {
      if (!originalAttributes.has(node)) originalAttributes.set(node, {});
      const values = originalAttributes.get(node);
      for (const name of ['placeholder','aria-label','alt']) {
        if (!node.hasAttribute(name)) continue;
        if (!(name in values)) values[name] = node.getAttribute(name);
        if (Object.hasOwn(translations, values[name])) node.setAttribute(name,t(values[name]));
      }
    });
    document.querySelectorAll('[data-lang]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lang === language)));
    document.querySelectorAll('[data-bio-download]').forEach(a => a.href = language === 'en' ? 'bio.txt' : 'bio-' + language + '.txt');
    document.querySelectorAll('a[href]').forEach(a => {
      if (a.getAttribute('href').startsWith('#') || a.hasAttribute('download')) return;
      let url; try { url = new URL(a.href); } catch { return; }
      if (url.hostname === 'rider.ncc.ar' || (url.hostname === 'ncc.ar' && /^\/(booking|rider)\//.test(url.pathname) && !/\.(png|jpg|pdf|txt)$/i.test(url.pathname))) {
        url.searchParams.set('lang', language);
      } else if (url.hostname === 'ncc.ar' && (url.pathname === '/' || url.pathname.startsWith('/set/'))) {
        url.searchParams.set('ncc-lang', language);
      } else return;
      a.href = url.href;
    });
    document.title = document.querySelector('#artist-name') ? 'CARDÚ — ' + t('Artist booking & press') : 'CARDÚ — ' + t('Technical rider');
  }
  window.NCCPortalLanguage = { t, apply };
  save();
  apply();
  document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => {
    if (!supported.includes(button.dataset.lang)) return;
    language = button.dataset.lang;
    save();
    const url = new URL(location.href);
    url.searchParams.set('lang',language);
    history.replaceState(history.state,'',url);
    apply();
  }));
})();
