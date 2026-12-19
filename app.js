// App-style navigation for phones and tablets: bottom tab bar + "More" sheet.
(function () {
  const TEL = 'tel:+12108367736';
  const T = {
    en: { home: 'Home', beds: 'Beds', call: 'Call', jobs: 'Jobs', more: 'More', menu: 'Menu', close: 'Close',
          help: 'Get Help', help2: 'Social workers, veterans, food, crisis lines', post: 'Post a Job', post2: 'For employers',
          involved: 'Get Involved', involved2: 'Volunteer, partner, give items', donate: 'Donate', donate2: 'No government help, every gift counts',
          mission: 'Our Mission', dir: 'Directions', dir2: '1000 Fredericksburg Rd', share: 'Share this app', lang: 'Español', policy: 'Policies & privacy', policy2: 'Terms, belongings, privacy',
          install: 'Add to home screen', install2: 'Open it like an app' },
    es: { home: 'Inicio', beds: 'Camas', call: 'Llamar', jobs: 'Trabajos', more: 'Más', menu: 'Menú', close: 'Cerrar',
          help: 'Obtener ayuda', help2: 'Trabajadores sociales, veteranos, comida, crisis', post: 'Publicar trabajo', post2: 'Para empleadores',
          involved: 'Participe', involved2: 'Voluntarios, colaboradores, artículos', donate: 'Donar', donate2: 'Sin ayuda del gobierno, todo cuenta',
          mission: 'Nuestra misión', dir: 'Cómo llegar', dir2: '1000 Fredericksburg Rd', share: 'Compartir', lang: 'English', policy: 'Reglas y privacidad', policy2: 'Términos, pertenencias, privacidad',
          install: 'Agregar a la pantalla', install2: 'Ábrala como una app' }
  };
  const I = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M9 20v-6h6v6"/>',
    beds: '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M2 17h20"/>',
    call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    help: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5A6.5 6.5 0 0 1 21.5 20"/>',
    post: '<path d="M12 5v14M5 12h14"/>',
    involved: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L6 14"/>',
    donate: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    mission: '<path d="M12 2l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 14.4 7.2 16.9l.9-5.4L4.2 7.7l5.4-.8z"/>',
    dir: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
    lang: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    install: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3"/>',
    policy: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const svg = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[k] + '</svg>';
  const page = (location.pathname.split('/').pop() || 'index.html');
  const onHome = page === 'index.html' || page === '';
  const L = () => T[document.documentElement.lang === 'es' ? 'es' : 'en'];
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; render(); });

  const bar = document.createElement('nav');
  bar.className = 'tabbar'; bar.setAttribute('aria-label', 'App');
  const sheet = document.createElement('div');
  sheet.className = 'sheet'; sheet.hidden = true;
  (document.querySelector('header.top') || document.body).append(bar);
  document.body.append(sheet);

  function active(tab) {
    if (tab === 'home') return onHome && location.hash !== '#prices';
    if (tab === 'beds') return onHome && location.hash === '#prices';
    if (tab === 'jobs') return page === 'jobs.html';
    if (tab === 'more') return !onHome && page !== 'jobs.html';
    return false;
  }
  function tab(key, href, extra) {
    return '<a class="tab-i' + (active(key) ? ' on' : '') + (extra || '') + '" href="' + href + '"' + (active(key) ? ' aria-current="page"' : '') + (key === 'more' ? ' data-more role="button" aria-haspopup="dialog"' : '') + '>'
      + (key === 'call' ? '<span class="fab">' + svg('call') + '</span>' : svg(key)) + '<span>' + L()[key] + '</span></a>';
  }
  function item(key, href, sub, attrs) {
    return '<a class="sh-i sh-' + key + '" href="' + href + '"' + (attrs || '') + '><span class="sh-ic">' + svg(key) + '</span><span><b>' + L()[key] + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></a>';
  }
  function render() {
    const t = L();
    bar.innerHTML = tab('beds', 'index.html#prices') + tab('jobs', 'jobs.html') + tab('more', '#more');
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    sheet.innerHTML = '<div class="sh-back" data-close></div><div class="sh-panel" role="dialog" aria-modal="true" aria-label="' + t.menu + '">'
      + '<div class="sh-grip"></div><div class="sh-head"><b>' + t.menu + '</b><button type="button" class="sh-x" data-close aria-label="' + t.close + '">' + svg('close') + '</button></div>'
      + '<div class="sh-list">'
      + item('help', 'help.html', t.help2)
      + item('donate', 'involved.html?why=donate#reach', t.donate2)
      + item('post', 'post-job.html', t.post2)
      + item('involved', 'involved.html', t.involved2)
      + item('mission', 'index.html#mission')
      + item('dir', 'https://www.google.com/maps/dir/?api=1&destination=1000+Fredericksburg+Rd,+San+Antonio,+TX+78201', t.dir2, ' target="_blank" rel="noopener"')
      + item('policy', 'policies.html', t.policy2)
      + item('share', '#share', '', ' data-share')
      + item('lang', '#', '', ' data-lang')
      + (!standalone && deferredInstall ? item('install', '#', t.install2, ' data-install') : '')
      + '</div></div>';
  }
  function openSheet() { sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('open')); document.body.style.overflow = 'hidden'; }
  function closeSheet() { sheet.classList.remove('open'); document.body.style.overflow = ''; setTimeout(() => { sheet.hidden = true; }, 200); }

  bar.addEventListener('click', e => {
    const m = e.target.closest('[data-more]'); if (m) { e.preventDefault(); openSheet(); }
  });
  sheet.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    if (e.target.closest('[data-share]')) {
      e.preventDefault();
      const url = location.href.split('#')[0].replace(/[^/]*$/, '');
      if (navigator.share) navigator.share({ title: 'The Work House of San Antonio', url }).catch(() => {});
      else location.href = 'index.html#share';
      closeSheet(); return;
    }
    if (e.target.closest('[data-lang]')) { e.preventDefault(); const b = document.getElementById('lang'); if (b) b.click(); closeSheet(); return; }
    if (e.target.closest('[data-install]')) { e.preventDefault(); deferredInstall.prompt(); deferredInstall = null; closeSheet(); render(); return; }
    if (e.target.closest('a')) closeSheet();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
  window.addEventListener('hashchange', render);
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
