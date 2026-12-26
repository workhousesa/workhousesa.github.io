// Shared by the staff report pages: who is logged in, and talking to the service.
(function () {
  const get = k => sessionStorage.getItem(k);
  let token = get('staffToken');
  const S = window.Staff = {
    ok: !!token && Number(get('staffUntil')) > Date.now(), name: get('staffName') || '', manager: !!get('staffManager'),
    $: id => document.getElementById(id),
    esc: t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    ago: t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; },
    // when a login runs out, half-written reports stay in this tab; pressing Log out (app.js) clears them
    leave() {
      ['staffToken', 'staffUntil', 'staffName', 'staffManager', 'staffPages'].forEach(k => sessionStorage.removeItem(k));
      location.replace('staff.html');
    },
    renew(t) { token = t; }, // after picking a new password
    async call(path, body) {
      let r;
      try {
        r = await fetch(window.JOBS_API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }
                                                     : { headers: { Authorization: 'Bearer ' + token } });
      } catch (e) { throw new Error('Could not reach the service. Check your connection and try again.'); }
      if (r.status === 401) { S.leave(); throw new Error('Please log in again.'); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Something went wrong.');
      return d;
    },
    fail(e) { S.$('err').textContent = e.message; S.$('err').hidden = false; }
  };
  if (!S.ok) S.leave();
  S.$('year').textContent = new Date().getFullYear();
  const btn = S.$('lang');
  btn.addEventListener('click', () => {
    const lang = document.documentElement.lang === 'es' ? 'en' : 'es';
    document.documentElement.lang = lang; btn.textContent = lang === 'es' ? 'English' : 'Español';
    try { localStorage.setItem('lang', lang); } catch (e) {}
  });
})();
