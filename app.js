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
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const svg = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[k] + '</svg>';
  const page = (location.pathname.split('/').pop() || 'index.html');
  const onHome = page === 'index.html' || page === '';
  const L = () => T[document.documentElement.lang === 'es' ? 'es' : 'en'];
  // Staff who are logged in get their own navigation on the staff pages
  const kept = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  const staff = /^staff-/.test(page) && kept('staffToken') && Number(kept('staffUntil')) > Date.now();
  // Opening any public page ends the staff login (staff.html is the login page itself)
  // and tells the service, so the old ticket stops working there too
  async function endOnService(token) {
    if (!token) return;
    if (!window.JOBS_API) await new Promise(done => { const s = document.createElement('script'); s.src = 'api.js'; s.onload = s.onerror = done; document.head.append(s); });
    await fetch(window.JOBS_API + '/logout', { method: 'POST', keepalive: true, headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
  }
  if (!/^staff[-.]/.test(page)) try { endOnService(kept('staffToken')); ['staffToken', 'staffUntil', 'staffName', 'staffManager', 'staffLeft', 'staffPages'].forEach(k => sessionStorage.removeItem(k)); } catch (e) {}
  const kind = new URLSearchParams(location.search).get('kind') === 'daily' ? 'daily' : 'incident';
  // Staff pages have their own panel instead of the public header: every option in a list on the left, Settings and
  // Log out below it. On phones and small windows a Menu button in a bar at the top slides the panel in.
  // It comes from the service: the pages this person's position has. Only our own staff pages can be in it.
  const S = {
    en: { donors: 'Donors and owner', accounting: 'Accounting', alerts: 'Notifications', adjust: 'Adjustments', give: 'Take a donation', stays: 'Check-ins and outs', jobs: 'Job posts', incident: 'Incident report', daily: 'Daily report', reports: 'Reports', residents: 'Residents', bunks: 'Bunks', checkin: 'Check-in', bunkadmin: 'Bunks', remote: 'Remote', cameras: 'Cameras', connect: 'Connections', inventory: 'Inventory', reorder: 'Reorder list', settings: 'Settings', out: 'Log out', menu: 'Staff menu', open: 'Menu', close: 'Close', gadmin: 'Admin', gstaff: 'Staff pages',
          schedule: 'Schedule', over: 'Overview', ajobs: 'Job board', groups: 'Jobs and positions', safe: 'Security' },
    es: { donors: 'Donantes y dueño', accounting: 'Contabilidad', alerts: 'Avisos', adjust: 'Ajustes', give: 'Recibir donación', stays: 'Entradas y salidas', jobs: 'Trabajos', incident: 'Reporte de incidente', daily: 'Reporte diario', reports: 'Reportes', residents: 'Residentes', bunks: 'Literas', checkin: 'Registro', bunkadmin: 'Literas', remote: 'Remoto', cameras: 'Cámaras', connect: 'Conexiones', inventory: 'Inventario', reorder: 'Lista de pedidos', settings: 'Ajustes', out: 'Cerrar sesión', menu: 'Menú del personal', open: 'Menú', close: 'Cerrar', gadmin: 'Administración', gstaff: 'Páginas del personal',
          schedule: 'Horario', over: 'Resumen', ajobs: 'Bolsa de trabajo', groups: 'Trabajos y puestos', safe: 'Seguridad' }
  };
  const ADMIN = [['over', 'over'], ['jobs', 'ajobs'], ['groups', 'groups'], ['safe', 'safe']]; // the parts of the Admin page
  const MANAGE = ['admin', 'alerts', 'adjust', 'remote', 'donors', 'accounting', 'cameras', 'connect']; // pages listed under Admin, the others under Staff pages
  function links() {
    let list = []; try { list = JSON.parse(kept('staffPages')) || []; } catch (e) {}
    const tab = location.hash.slice(5).split('/')[0], part = ADMIN.some(a => a[0] === tab) ? tab : 'over';
    return list.filter(p => /^staff-[a-z]+\.html(\?kind=(incident|daily))?$/.test(p.file) && /^[a-z]+$/.test(p.key)).flatMap(p => {
      const [file, q] = p.file.split('?'), here = page === file && (!q || q === 'kind=' + kind);
      return p.key === 'admin' ? ADMIN.map(([tab, name]) => ({ name, admin: true, href: p.file + '#tab-' + tab, on: here && part === tab })) : [{ name: p.key, admin: MANAGE.includes(p.key), href: p.file, on: here }];
    });
  }
  let menuOpen = false; // only matters on phones and small windows; on computers the panel is always there
  function staffBar() {
    const head = document.querySelector('header.top'), t = S[document.documentElement.lang === 'es' ? 'es' : 'en'], list = links();
    const old = head.querySelector('.snav'), was = old ? old.scrollTop : 0, now = list.find(l => l.on);
    const own = list.find(l => l.name === 'settings'); // stays in sight next to Log out
    const link = l => '<a href="' + l.href + '"' + (l.on ? ' class="on" aria-current="page"' : '') + '>' + t[l.name] + (l.name === 'alerts' && Number(kept('staffFailures')) ? '<b class="nbad">' + Number(kept('staffFailures')) + '</b>' : '') + '</a>';
    const group = (title, some) => some.length ? (title ? '<p class="sgroup">' + title + '</p>' : '') + some.map(link).join('') : '';
    const rest = list.filter(l => l !== own), admin = rest.filter(l => l.admin), daily = rest.filter(l => !l.admin);
    document.body.classList.add('staffpage');
    head.innerHTML = '<div class="sbar"><button class="sopen" type="button" aria-controls="spanel" aria-expanded="false">' + svg('menu') + t.open + '</button><b class="snow">' + (now ? t[now.name] : '') + '</b></div>'
      + '<div class="sback"></div><div class="spanel" id="spanel">'
      + '<div class="stop"><a class="shome" href="' + (list.length ? list[0].href : 'staff.html') + '">' + svg('home') + '<span>The Work House</span></a><button class="sclose" type="button" aria-label="' + t.close + '">' + svg('close') + '</button></div>'
      + '<nav class="snav" aria-label="' + t.menu + '">' + group(admin.length && t.gadmin, admin) + group(admin.length && t.gstaff, daily) + '</nav>'
      + '<div class="send">' + (own ? link(own) : '') + '<button class="sout" type="button" data-logout>' + t.out + '</button></div></div>';
    head.querySelector('.sopen').onclick = () => showMenu(true);
    head.querySelector('.sclose').onclick = head.querySelector('.sback').onclick = () => showMenu(false);
    head.querySelector('.spanel').onclick = e => { if (e.target.closest('a') && menuOpen) showMenu(false); };
    if (menuOpen) { menuOpen = false; showMenu(true); }
    // a long list scrolls; keep the page you are on in sight
    const nav = head.querySelector('.snav'), on = nav.querySelector('.on');
    nav.scrollTop = was;
    if (on && (on.offsetTop < nav.scrollTop || on.offsetTop + on.offsetHeight > nav.scrollTop + nav.clientHeight)) nav.scrollTop = on.offsetTop - (nav.clientHeight - on.offsetHeight) / 2;
  }
  function showMenu(open) {
    if (open === menuOpen) return;
    menuOpen = open;
    const head = document.querySelector('header.top'), b = head.querySelector('.sopen');
    document.body.classList.toggle('smenu', open); b.setAttribute('aria-expanded', open);
    (open ? head.querySelector('.sclose') : b).focus();
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-logout]')) return;
    e.preventDefault(); endOnService(kept('staffToken')); sessionStorage.clear(); location.replace('staff.html');
  });
  let deferredInstall = null;

  // Prices must not stay in the address, or the phone remembers it and opens the site there next time.
  // Links inside the site still go to the prices; a visit from outside starts at the top.
  let atPrices = onHome && location.hash === '#prices';
  const dropHash = () => history.replaceState(history.state, '', location.pathname + location.search);
  if (atPrices) {
    const inside = document.referrer.startsWith(location.origin + '/');
    if (!inside) { atPrices = false; dropHash(); }
    window.addEventListener('load', () => setTimeout(() => {
      if (inside) { if (location.hash === '#prices') dropHash(); }
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }, 0));
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; render(); });

  const bar = document.createElement('nav');
  bar.className = 'tabbar'; bar.setAttribute('aria-label', 'App');
  const sheet = document.createElement('div');
  sheet.className = 'sheet'; sheet.hidden = true;
  if (!staff) { (document.querySelector('header.top') || document.body).append(bar); document.body.append(sheet); }

  function active(tab) {
    if (tab === 'home') return onHome && !atPrices;
    if (tab === 'beds') return atPrices;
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
    if (staff) return staffBar();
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
  if (staff) {
    window.addEventListener('staffpages', render);
    document.addEventListener('keydown', e => {
      if (!menuOpen) return;
      if (e.key === 'Escape') return showMenu(false);
      if (e.key !== 'Tab') return; // while it is open, Tab stays inside the panel
      const all = [...document.querySelectorAll('.spanel a, .spanel button')], first = all.indexOf(document.activeElement);
      const to = e.shiftKey ? (first <= 0 ? all.length - 1 : -1) : (first === all.length - 1 || first < 0 ? 0 : -1);
      if (to >= 0) { e.preventDefault(); all[to].focus(); }
    });
    matchMedia('(min-width: 800px)').addEventListener('change', () => showMenu(false)); // same width as in official.css
  }
  window.addEventListener('hashchange', () => {
    atPrices = onHome && location.hash === '#prices';
    if (atPrices) dropHash();
    render();
  });
  const logo = document.querySelector('header.top .logo');
  if (logo && onHome) logo.addEventListener('click', () => { atPrices = false; render(); });
  // how visitors can tell this is the real site: the address, which nobody else can have
  const REAL = 'workhousesa.github.io', foot = /^staff[-.]/.test(page) ? null : document.querySelector('footer .wrap');
  if (foot) {
    const p = document.createElement('p'), say = () => { p.textContent = document.documentElement.lang === 'es' ? 'Nuestra página verdadera siempre empieza con ' + REAL + '. Si la dirección es otra, no es nuestra. Llame al (210) 836-7736.' : 'Our real site always starts with ' + REAL + '. If the address is different, it is not ours. Call (210) 836-7736.'; };
    p.className = 'realsite'; p.style.cssText = 'margin:10px 0 0'; say(); foot.append(p);
    new MutationObserver(say).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();

  // Count this page view: only the page and whether it is the first one of this visit. Nothing about the visitor.
  if (!/^staff/.test(page) && location.protocol === 'https:') (async () => {
    let first = false; try { first = !sessionStorage.getItem('seen'); sessionStorage.setItem('seen', '1'); } catch (e) {}
    if (!window.JOBS_API) await new Promise(done => { const s = document.createElement('script'); s.src = 'api.js'; s.onload = s.onerror = done; document.head.append(s); });
    fetch(window.JOBS_API + '/visit', { method: 'POST', keepalive: true, body: JSON.stringify({ page: page || 'index.html', first }) }).catch(() => {});
  })();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
