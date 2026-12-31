// Loaded first on every staff page. Staff stay logged in only while they use staff pages:
// opening a public page (app.js), coming back after being on another site, or leaving the page
// untouched for 15 minutes means logging in again.
(function () {
  const AWAY = 15000;         // going from one staff page to the next takes far less than this
  const IDLE = 15 * 60000;
  const get = k => sessionStorage.getItem(k);
  // other websites may not show the staff pages inside their own page (WebX on this computer may)
  if (window.top !== window.self && location.hostname !== 'localhost') { document.documentElement.style.display = 'none'; window.stop(); return; }
  function end(why) {
    const token = get('staffToken');
    document.documentElement.style.display = 'none';
    ['staffToken', 'staffUntil', 'staffName', 'staffManager', 'staffLeft', 'staffPages', 'staffFailures'].forEach(k => sessionStorage.removeItem(k));
    if (why) sessionStorage.setItem('staffWhy', why);
    if (token && window.JOBS_API) fetch(window.JOBS_API + '/logout', { method: 'POST', keepalive: true, headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
    location.replace('staff.html');
  }
  function check() {
    const left = Number(get('staffLeft'));
    if (!get('staffToken')) return end();
    if (Number(get('staffUntil')) <= Date.now() || (left && Date.now() - left > AWAY)) return end('away');
    sessionStorage.removeItem('staffLeft');
  }
  check();

  // Ask the service before showing anything: is this page part of this person's position, and does the page's code
  // fit its lock (is it really our page, unchanged)?
  const file = location.pathname.split('/').pop();
  const key = { 'staff-admin.html': 'admin', 'staff-bunkadmin.html': 'bunkadmin', 'staff-bunks.html': 'bunks', 'staff-donors.html': 'donors', 'staff-accounting.html': 'accounting', 'staff-stays.html': 'stays', 'staff-alerts.html': 'alerts', 'staff-adjust.html': 'adjust', 'staff-give.html': 'give', 'staff-residents.html': 'residents', 'staff-schedule.html': 'schedule', 'staff-checkin.html': 'checkin', 'staff-remote.html': 'remote', 'staff-cameras.html': 'cameras', 'staff-connect.html': 'connect', 'staff-jobs.html': 'jobs', 'staff-reports.html': 'reports', 'staff-inventory.html': 'inventory', 'staff-reorder.html': 'reorder', 'staff-settings.html': 'settings' }[file]
    || (file === 'staff-report.html' ? (new URLSearchParams(location.search).get('kind') === 'daily' ? 'daily' : 'incident') : '');
  const root = document.documentElement, ready = new Promise(r => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r());
  root.style.visibility = 'hidden';
  async function stop(title, text, again) {
    await ready;
    const main = document.querySelector('main'), box = document.createElement('main');
    box.innerHTML = '<div class="wrap staff"><div class="card login"><h2></h2><p></p></div></div>';
    box.querySelector('h2').textContent = title; box.querySelector('p').textContent = text;
    if (again) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Try again'; b.onclick = () => location.reload(); box.querySelector('.card').append(b); }
    main.hidden = true; main.style.display = 'none'; main.before(box); root.style.visibility = '';
  }
  (async () => {
    if (!get('staffToken')) return;
    let r, d;
    try { r = await fetch(window.JOBS_API + '/staff/open?page=' + key, { headers: { Authorization: 'Bearer ' + get('staffToken') } }); d = await r.json(); }
    catch (e) { return stop('Could not check this page', 'The service did not answer. Check your connection.', true); }
    if (r.status === 401) return end('away');
    if (!r.ok) return stop('Could not check this page', 'The service could not check this page just now.', true);
    if (d.why !== 'password') { sessionStorage.setItem('staffPages', JSON.stringify(d.pages)); sessionStorage.setItem('staffFailures', d.failures || 0); }
    window.dispatchEvent(new Event('staffpages'));
    if (!d.ok && d.why === 'password') return end('pick'); // still the first password: the login page asks for an own one
    if (!d.ok && d.why === 'position') return stop('Not part of your position', 'Your position does not include this page. Ask the manager if you need it.');
    if (!d.ok) return stop('This page did not pass its check', d.state === 'unknown' ? 'The page could not be compared with its lock just now. Please try again in a moment.'
      : 'Its code does not fit its lock, so it stays closed. Please tell the manager. The manager can check it in Admin, under Security.', true);
    await ready;
    if (d.state === 'ok') { const p = document.createElement('p'); p.className = 'pagecode'; p.textContent = '✓ Checked Work House page · code ' + d.code; document.querySelector('main .wrap').append(p); }
    root.style.visibility = '';
    alerts(); setInterval(() => { if (!document.hidden) alerts(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) alerts(); });
  })();
  // Messages from the manager pop up over whatever page is open, and stay until the person says they read them
  let box = null;
  async function alerts(seen) {
    if (!get('staffToken') || get('staffManager') || (box && !seen)) return;
    let d;
    try {
      const r = await fetch(window.JOBS_API + '/staff/alerts', { method: seen ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + get('staffToken'), ...(seen && { 'Content-Type': 'application/json' }) }, body: seen && JSON.stringify({ seen }) });
      if (!r.ok) throw 0; d = await r.json();
    } catch (e) { if (seen && box) { const b = box.querySelector('button'); b.disabled = false; b.textContent = 'No connection. Try again'; } return; }
    if (box && !seen) return; // another look was faster
    if (box) { const old = box; box = null; old.close(); old.remove(); }
    const m = d.messages[0];
    if (!m) return;
    box = document.createElement('dialog'); box.className = 'alertbox'; box.setAttribute('aria-labelledby', 'alertTitle');
    box.innerHTML = '<h2 id="alertTitle">Message from the manager</h2><p class="what"></p><p class="from"></p><button type="button" class="btn wide">OK, I read it</button>';
    box.querySelector('.what').textContent = m.text;
    box.querySelector('.from').textContent = m.by_name + ', ' + new Date(m.created).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + (d.messages.length > 1 ? '. ' + (d.messages.length - 1) + ' more after this one.' : '');
    box.addEventListener('cancel', e => e.preventDefault());
    box.addEventListener('close', e => { if (box === e.target) box.showModal(); }); // a second Esc closes it anyway, so bring it back
    box.querySelector('button').onclick = e => { e.target.disabled = true; alerts(m.id); };
    document.body.append(box); box.showModal();
  }
  window.addEventListener('pagehide', () => { if (get('staffToken')) sessionStorage.setItem('staffLeft', Date.now()); });
  // the Back button can bring a page back exactly as it was, so check again
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });

  let used = Date.now();
  const idle = () => { if (get('staffToken') && Date.now() - used > IDLE) { end('idle'); return true; } };
  ['pointerdown', 'keydown', 'input', 'scroll'].forEach(n => window.addEventListener(n, () => { if (!idle()) used = Date.now(); }, { passive: true, capture: true }));
  setInterval(idle, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) idle(); });
})();
