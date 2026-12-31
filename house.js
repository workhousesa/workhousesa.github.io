(function () {
  if (window.top !== window.self && location.hostname !== 'localhost') { document.documentElement.style.display = 'none'; return; }
  // donors.html and owner.html share this. The service only sends the owner's part (d.owner) to an owner's login
  const OWNER = document.body.dataset.page === 'owner';
  const $ = id => document.getElementById(id), esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const IN = '#005ea2', OUT = '#d97706', still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const usd = c => (c < 0 ? '-' : '') + '$' + Math.round(Math.abs(c) / 100).toLocaleString('en-US'), num = n => n.toLocaleString('en-US');
  const mon = (m, long) => new Date(m + '-15T12:00:00').toLocaleDateString('en-US', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
  const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  // the manager's preview opens in a copy of the staff tab: the staff login does not belong here
  ['staffToken', 'staffUntil', 'staffName', 'staffManager', 'staffLeft', 'staffPages'].forEach(k => sessionStorage.removeItem(k));
  let token = sessionStorage.getItem('donorToken'), drawn = false;
  function door(text) { sessionStorage.removeItem('donorToken'); token = null; $('page').hidden = true; $('login').hidden = false; $('err').textContent = text || ''; $('err').hidden = !text; }
  function count(el, to, show) { // numbers run up once
    if (still || drawn) { el.textContent = show(to); return; }
    const t0 = performance.now(), step = t => { const p = Math.min(1, (t - t0) / 1100); el.textContent = show(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
    el.textContent = show(0); requestAnimationFrame(step); setTimeout(() => { el.textContent = show(to); }, 1300);
  }
  function windows(d) {
    $('house').hidden = !d.bunks; if (!d.bunks) return;
    const n = Math.min(d.bunks, 120), lit = d.bunks > 120 ? Math.round(d.tonight / d.bunks * n) : d.tonight, cols = n <= 12 ? Math.min(n, 6) : n <= 40 ? 8 : n <= 80 ? 10 : 15;
    const mix = i => { let x = (i + 1) * 2654435761 >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ x >>> 13) >>> 0; };
    // the lights are spread over the house, the same way every time
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => mix(a) - mix(b)), on = new Set(order.slice(0, lit));
    $('wins').style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)'; $('wins').innerHTML = Array.from({ length: n }, (_, i) => '<i' + (on.has(i) ? ' class="on" style="animation-delay:' + (drawn ? 0 : 200 + Math.round(order.indexOf(i) * Math.min(18, 900 / Math.max(1, lit)))) + 'ms"' : '') + '></i>').join('');
    $('wins').setAttribute('aria-label', d.tonight + ' of ' + d.bunks + ' bunks are taken tonight'); $('wcap').textContent = d.tonight + ' of ' + d.bunks;
  }
  function axis(top) {
    const raw = Math.max(1, top / 100 / 4), p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw), ticks = Math.ceil(top / 100 / step);
    const short = v => v >= 1000 ? '$' + +(v / 1000).toFixed(1) + 'K' : '$' + v;
    return { max: step * ticks * 100, grid: Array.from({ length: ticks + 1 }, (_, i) => '<div class="grid" style="bottom:' + i / ticks * 100 + '%"><span>' + short(step * i) + '</span></div>').join('') };
  }
  const line = (c, name, v) => '<div><span><i style="background:' + c + '"></i>' + name + '</span><strong>' + v + '</strong></div>';
  function hover(plot, text) {
    const tip = plot.querySelector('.tip'), show = e => {
      const c = e.target.closest('.col'); if (!c) return; tip.innerHTML = text(c.dataset.i); tip.hidden = false;
      const box = plot.getBoundingClientRect(), r = c.getBoundingClientRect(); tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, r.left - box.left + r.width / 2 - tip.offsetWidth / 2)) + 'px'; tip.style.top = '-34px';
    };
    plot.onpointerover = plot.onfocusin = plot.onclick = show; plot.onpointerleave = plot.onfocusout = () => { tip.hidden = true; };
  }
  // ---- only for the owner
  function weeks(W) {
    const top = Math.max(0, ...W.map(w => w.cents)), short = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), now = W[W.length - 1], last = W[W.length - 2], span = w => short(w.from) + ' to ' + short(w.to);
    $('weekSub').textContent = !now ? 'No weeks are counted yet.' : usd(now.cents) + ' so far this week, which started Monday ' + short(now.from) + '.' + (last ? ' Last week closed at ' + usd(last.cents) + '.' : '');
    $('weekPlot').hidden = $('weekMore').hidden = !top; if (!top) return;
    const { max, grid } = axis(top); $('weekPlot').classList.toggle('many', W.length > 6);
    $('weekPlot').innerHTML = '<div class="area">' + grid + '<div class="cols">' + W.map((w, i) => '<button type="button" class="col" data-i="' + i + '" aria-label="' + span(w) + ': ' + usd(w.cents) + '"><i class="one" style="height:' + Math.max(0, w.cents) / max * 100 + '%;background:' + IN + ';animation-delay:' + i * 40 + 'ms"></i><span>' + short(w.from) + '</span></button>').join('') + '</div></div><div class="tip" hidden></div>';
    hover($('weekPlot'), i => '<b>' + span(W[i]) + '</b>' + line(IN, i == W.length - 1 ? 'So far' : 'Revenue', usd(W[i].cents)));
    $('weekT').innerHTML = '<thead><tr><th>Week</th><th class="n">Revenue</th></tr></thead><tbody>' + [...W].reverse().map(w => '<tr><td>' + span(w) + '</td><td class="n">' + usd(w.cents) + '</td></tr>').join('') + '</tbody>';
  }
  function papers(id, list, none, first) { // the reports themselves; open ones stay open when the page looks again
    const was = new Set([...$(id).querySelectorAll('details[open]')].map(x => x.dataset.at));
    $(id).innerHTML = list.map((r, i) => { const get = n => (r.lines.find(l => l[0] === n) || [])[1] || ''; return '<details class="paper" data-at="' + r.at + '"' + (was.has(String(r.at)) || (!drawn && first && !i) ? ' open' : '') + '><summary><b>' + new Date(r.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</b><span>' + esc(r.by) + (r.changed ? ', corrected by the manager' : '') + '</span><em>' + esc(first ? [get('Shift'), get('Men staying tonight') && get('Men staying tonight') + ' men staying', get('Problems or repairs needed') && 'problems written down'].filter(Boolean).join(', ') : [get('What kind'), get('Where')].filter(Boolean).join(', ')) + '</em></summary><dl>' + r.lines.map(l => '<dt>' + esc(l[0]) + '</dt><dd>' + esc(l[1]) + '</dd>').join('') + '</dl></details>'; }).join('') || '<p class="nothing">' + none + '</p>';
  }
  function owner(d) {
    const o = d.owner, today = new Date().toDateString(), n = o.daily.filter(r => new Date(r.at).toDateString() === today).length;
    $('hi').textContent = d.preview ? 'Welcome, owner' : 'Welcome, ' + d.name;
    $('head').innerHTML = o.today === null ? 'The house, right now.' : 'The house made <em>' + usd(o.today) + '</em> today.';
    $('lead').textContent = d.tonight + ' of ' + d.bunks + ' bunks are taken. ' + (o.late ? o.late + (o.late === 1 ? ' man has' : ' men have') + ' to pay again now. ' : 'Nobody is behind on rent. ') + (n ? n + (n === 1 ? ' daily report' : ' daily reports') + ' came in today.' : 'No daily report has come in yet today.') + (o.problem ? ' ' + o.problem : '');
    weeks(o.weeks);
    papers('daily', o.daily, 'No daily reports yet.', true); papers('incidents', o.incidents, 'No incidents were reported.');
    $('incSub').textContent = o.incidents30 + (o.incidents30 === 1 ? ' incident' : ' incidents') + ' in the last 30 days. Press one to read it.';
    $('crew').innerHTML = !o.working ? '<li><span>' + (o.square ? 'Square did not say who is clocked in.' : 'Square is not connected, so this is not known.') + '</span></li>' : o.working.map(w => '<li><b>' + esc(w.name) + '</b><span>' + (w.job ? esc(w.job) + ', ' : '') + 'since ' + new Date(w.since).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + '</span></li>').join('') || '<li><span>Nobody is clocked in.</span></li>';
  }
  function flow(d) {
    const M = d.months, known = M.filter(m => m.in !== null), top = Math.max(0, ...M.map(m => Math.max(m.in || 0, m.out)));
    $('flow').hidden = !top; if (!top) return;
    const { max, grid } = axis(top);
    $('plot').classList.toggle('many', M.length > 7);
    $('plot').innerHTML = '<div class="area">' + grid
      + '<div class="cols">' + M.map((m, i) => { const bar = (v, c) => '<i style="height:' + Math.max(0, v || 0) / max * 100 + '%;background:' + c + ';animation-delay:' + i * 40 + 'ms"></i>'; return '<button type="button" class="col" data-i="' + i + '" aria-label="' + mon(m.m, true) + ': money in ' + (m.in === null ? 'not counted yet' : usd(m.in)) + ', money out ' + usd(m.out) + '">' + bar(m.in, IN) + bar(m.out, OUT) + '<span>' + mon(m.m) + '</span></button>'; }).join('') + '</div></div><div class="tip" hidden></div>';
    hover($('plot'), i => '<b>' + mon(M[i].m, true) + '</b>' + line(IN, 'Money in', M[i].in === null ? 'being counted' : usd(M[i].in)) + line(OUT, 'Money out', usd(M[i].out)));
    const inn = known.reduce((t, m) => t + m.in, 0), out = known.reduce((t, m) => t + m.out, 0);
    $('flowSub').textContent = (M.length > 1 ? 'Since ' + mon(M[0].m, true) : 'This month') + ' the house took in ' + usd(inn) + (out ? ' and paid ' + usd(out) + ' in expenses.' + (inn >= out ? ' That leaves ' + usd(inn - out) + '.' : ' That is ' + usd(out - inn) + ' more than came in.') : '.') + ' Rent paid by the men is part of money in.' + (d.counting ? ' Older months are still being counted.' : '');
    $('flowT').innerHTML = '<thead><tr><th>Month</th><th class="n">Money in</th><th class="n">Money out</th></tr></thead><tbody>' + M.map(m => '<tr><td>' + mon(m.m, true) + '</td><td class="n">' + (m.in === null ? 'being counted' : usd(m.in)) + '</td><td class="n">' + usd(m.out) + '</td></tr>').join('') + '</tbody>';
  }
  function draw(d) {
    if (!!d.owner !== OWNER) return location.replace(d.owner ? 'owner.html' : 'donors.html'); // each login has its own page
    const now = d.months[d.months.length - 1], open = d.repairs.filter(r => r.state !== 'done'), done = d.repairs.filter(r => r.state === 'done'), needs = open.reduce((t, r) => t + Math.max(0, r.cost - r.have), 0);
    $('login').hidden = true; $('page').hidden = false; $('pre').hidden = !d.preview;
    $('hi').textContent = d.preview ? 'Welcome, donor' : 'Welcome, ' + d.name;
    $('head').innerHTML = d.tonight ? 'Tonight, <em>' + num(d.tonight) + (d.tonight === 1 ? ' man' : ' men') + '</em> ' + (d.tonight === 1 ? 'has' : 'have') + ' a bed because this house is open.' : 'A bed, a hot shower and a way back.';
    $('lead').textContent = 'The Work House is a men’s dormitory for San Antonio men who are working to get back on their feet. This is our real situation, good and bad.';
    if (OWNER) owner(d);
    windows(d);
    const W = OWNER ? d.owner.weeks : [], tiles = (OWNER ? [W.length && [W[W.length - 1].cents, usd, 'revenue this week so far'], W.length > 1 && [W[W.length - 2].cents, usd, 'revenue last week'], [d.owner.late, num, 'have to pay again now' + (d.owner.fines ? ', and ' + usd(d.owner.fines) + ' in fines is open' : '')], [d.owner.incidents30, num, d.owner.incidents30 === 1 ? 'incident in 30 days' : 'incidents in 30 days']] : [d.nights && [d.nights, num, 'nights of shelter given' + (d.since ? ' since ' + new Date(d.since).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '')], d.men && [d.men, num, d.men === 1 ? 'man has stayed here' : 'men have stayed here'], now.in !== null && (now.in || now.out) && [now.in, usd, 'came in this month'], d.gifts && [d.gifts, usd, 'given by donors in 12 months'], needs && [needs, usd, 'still needed for repairs']]).filter(Boolean).slice(-4);
    $('nums').hidden = !tiles.length; $('nums').style.gridTemplateColumns = tiles.length < 4 && innerWidth > 860 ? 'repeat(' + tiles.length + ', 1fr)' : '';
    $('nums').innerHTML = tiles.map(t => '<div><b></b><span>' + t[2] + '</span></div>').join(''); tiles.forEach((t, i) => count($('nums').children[i].firstChild, t[0], t[1]));
    flow(d);
    const big = Math.max(1, ...d.cats.map(c => c.cents)); $('costs').hidden = !d.cats.length; $('recentBox').hidden = !d.recent.length; $('costs').firstChild.classList.toggle('one', !d.recent.length);
    $('cats').innerHTML = d.cats.map(c => '<div class="cat"><p><span>' + esc(c.name) + '</span><b>' + usd(c.cents) + '</b></p><i style="width:' + c.cents / big * 100 + '%"></i></div>').join('');
    $('recent').innerHTML = '<tbody>' + d.recent.map(r => '<tr><td>' + esc(r.what) + '<br><small style="color:#565c65">' + esc(r.cat) + ', ' + day(r.day) + '</small></td><td class="n">' + usd(r.cents) + '</td></tr>').join('') + '</tbody>';
    $('reps').hidden = !d.repairs.length; $('repSub').textContent = open.length ? open.length + (open.length === 1 ? ' repair is' : ' repairs are') + ' open. We still need ' + usd(needs) + ' to finish ' + (open.length === 1 ? 'it.' : 'them all.') : 'Everything on the list is fixed.';
    $('need').innerHTML = open.map(r => { const pct = Math.min(100, Math.round(r.have / r.cost * 100)); return '<div class="job"><div>' + (r.state === 'working' ? '<span class="tag">Being repaired now</span>' : r.urgent ? '<span class="tag now">Urgent</span>' : '<span class="tag">Needed</span>') + '<h3>' + esc(r.title) + '</h3><p>' + esc(r.about) + '</p></div><div class="goal"><b>' + (r.have >= r.cost ? 'Fully paid for' : usd(r.cost - r.have) + ' to go') + '</b><div class="meter" role="img" aria-label="' + pct + ' percent paid for"><i style="width:' + pct + '%"></i></div><small>' + usd(r.have) + ' of ' + usd(r.cost) + '</small></div></div>'; }).join('');
    $('fixed').innerHTML = done.length ? '<h3>Already fixed</h3><ul>' + done.map(r => '<li><b>' + esc(r.title) + '</b>, ' + usd(r.cost) + (r.done ? ', ' + new Date(r.done).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '') + '</li>').join('') + '</ul>' : '';
    $('news').hidden = !d.updates.length; $('ups').innerHTML = d.updates.map(u => '<article><time datetime="' + esc(u.day) + '">' + day(u.day) + '</time><div><h3>' + esc(u.title) + '</h3><p>' + esc(u.text) + '</p></div></article>').join('');
    $('src').textContent = (d.square ? 'Money in comes straight from our Square account' + (d.at ? ', read ' + new Date(d.at).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') + ', plus gifts that came another way.' : 'Money in is what was written down at check-in, plus gifts.') + ' Expenses, repairs and updates are written by ' + (OWNER ? 'the manager.' : 'our manager. We never show the names of the men who stay here.');
    drawn = true;
  }
  async function load() {
    let r, d; try { r = await fetch(window.JOBS_API + '/donors/stats', { headers: { Authorization: 'Bearer ' + token } }); d = await r.json(); }
    catch (e) { if (!drawn) door('We could not reach the page just now. Please try again.'); return; }
    if (r.status === 401) return door('Please log in again.');
    if (!r.ok) { if (!drawn) door(d.error || 'Something went wrong. Please try again.'); return; }
    draw(d);
  }
  $('f').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target.elements, b = e.submitter || e.target.querySelector('button'); b.disabled = true; $('err').hidden = true;
    try {
      const r = await fetch(window.JOBS_API + '/donors/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: f.user.value, passcode: f.passcode.value }) }), d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Something went wrong.'); token = d.token; sessionStorage.setItem('donorToken', token); f.passcode.value = ''; await load();
    } catch (x) { $('err').textContent = x instanceof TypeError ? 'We could not reach the service. Check your connection and try again.' : x.message; $('err').hidden = false; }
    b.disabled = false;
  });
  $('out').addEventListener('click', () => { drawn = false; if (OWNER) ['daily', 'incidents', 'crew'].forEach(k => { $(k).innerHTML = ''; }); door(''); window.scrollTo(0, 0); });
  // the owner's page has names on it: 20 minutes without a touch closes it
  let used = Date.now(); if (OWNER) { ['pointerdown', 'keydown', 'scroll'].forEach(n => addEventListener(n, () => { used = Date.now(); }, { passive: true, capture: true })); setInterval(() => { if (token && Date.now() - used > 1200000) { drawn = false; ['daily', 'incidents', 'crew'].forEach(k => { $(k).innerHTML = ''; }); door('This page was closed because it was not used for 20 minutes.'); } }, 20000); }
  if (token) load(); else door('');
  setInterval(() => { if (token && !document.hidden) load(); }, 300000);
})();
