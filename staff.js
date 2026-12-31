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
      if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong.'), { data: d });
      return d;
    },
    today: () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), // YYYY-MM-DD in San Antonio
    // Whose paid time is up and has to pay again, and whose ends in the next 3 days. Used on Check-in and both Bunks pages.
    // list: people with a bunk {guest, name, number, place, paid_until, plan, waiting}. A press opens their payment on Check-in.
    due(box, list) {
      list = list.filter(b => !b.staff); // employees are not charged
      const now = Date.parse(S.today()), left = b => b.paid_until ? Math.round((Date.parse(b.paid_until) - now) / 864e5) : -Infinity;
      const known = list.filter(b => b.guest).map(b => ({ ...b, left: left(b) })).sort((a, b) => a.left - b.left || a.number - b.number);
      const up = known.filter(b => b.left <= 0), soon = known.filter(b => b.left > 0 && b.left <= 3), loose = list.filter(b => !b.guest);
      let pay = false; try { pay = JSON.parse(get('staffPages')).some(p => p.key === 'checkin'); } catch (e) {}
      const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      const says = b => !b.paid_until ? 'Not paid yet' : b.left < 0 ? 'Ended ' + day(b.paid_until) + ', ' + (b.left === -1 ? '1 day ago' : -b.left + ' days ago') : b.left === 0 ? 'Ends today' : b.left === 1 ? 'Ends tomorrow' : 'Ends ' + day(b.paid_until);
      const plans = { night: 'Last paid by the day', week: 'Last paid by the week', month: 'Last paid by the month', other: 'Last paid another amount' };
      const row = b => { const tag = pay ? 'a' : 'div'; return '<' + tag + (pay ? ' href="staff-checkin.html#' + S.esc(b.guest) + '"' : '') + '><b class="no">' + b.number + '</b><span class="man"><b>' + S.esc(b.name) + '</b><small>' + [b.place && S.esc(b.place), plans[b.plan] || (/^m\d+$/.test(b.plan) ? 'Last paid ' + b.plan.slice(1) + ' months' : '')].filter(Boolean).join(', ') + '</small>' + (b.owes ? '<small class="owe">Fines to pay: ' + S.money(b.owes) + '</small>' : '') + '</span><span class="ends' + (b.left <= 0 ? ' over' : '') + '">' + (b.waiting ? 'Payment waiting' : says(b)) + '</span>' + (pay ? '<span class="act' + (b.left <= 0 ? '' : ' alt') + '">Take payment</span>' : '') + '</' + tag + '>'; };
      const rows = l => '<div class="due">' + l.map(row).join('') + '</div>';
      box.innerHTML = '<h2>Time is up, needs to pay again <span class="count">' + up.length + '</span></h2>' + (up.length ? rows(up) : '<p class="none">Nobody. Everyone who checked in is paid up.</p>')
        + (soon.length ? '<h2>Ends in the next 3 days <span class="count">' + soon.length + '</span></h2>' + rows(soon) : '')
        + (loose.length ? '<p class="secp" style="margin-top:12px">No paid day is known for bunk ' + loose.map(b => b.number + (b.place ? ' (' + S.esc(b.place) + ')' : '')).join(', ') + ', because these people were not checked in on the Check-in page.</p>' : '');
    },
    money: c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }),
    // one button per fine the manager made. A press charges the person in bunk b {id, since, name, number}; done(text) after it
    fineBox(b, types, done) {
      const box = document.createElement('dialog'), key = crypto.randomUUID(); box.className = 'alertbox finebox';
      box.innerHTML = '<h2>Fine ' + S.esc(b.name) + ', bunk ' + b.number + '</h2><p class="from">' + (types.length ? 'Press a fine to charge it. It must be paid before or together with the next rent.' : 'There are no fines yet. The manager adds them on the Bunks page, under Bunk options.') + '</p><p class="msg err" role="alert" hidden></p>'
        + types.map(t => '<button type="button" class="act no" data-type="' + S.esc(t.id) + '"><span>' + S.esc(t.name) + '</span><b>' + S.money(t.cents) + '</b></button>').join('') + '<button type="button" class="act alt" data-x>Cancel</button>';
      box.addEventListener('close', () => box.remove());
      box.addEventListener('click', async e => {
        if (e.target.closest('[data-x]')) return box.close();
        const el = e.target.closest('[data-type]'), t = el && types.find(t => t.id === el.dataset.type), all = box.querySelectorAll('button'), err = box.querySelector('.err'); if (!t) return;
        all.forEach(x => { x.disabled = true; }); err.hidden = true;
        try { await S.call('/staff/residents', { action: 'fine', id: b.id, since: b.since, fine: t.id, cents: t.cents, key }); box.close(); done(b.name + ' has to pay ' + S.money(t.cents) + ' for: ' + t.name + '. It goes with the next rent payment.'); }
        catch (x) { err.textContent = x.message; err.hidden = false; all.forEach(x => { x.disabled = false; }); }
      });
      document.body.append(box); box.showModal();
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
