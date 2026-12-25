/* BeaconHer — real "Safety activity" chart.
   Planned = reminders in the Safety Schedule that fall on each weekday.
   Check-ins = times the user tapped "I'm safe — check in now" or "Done" on a reminder. Personal log only: nobody is notified. */
(() => {
  const KEY = 'safenet_checkins';
  const $ = s => document.querySelector(s);
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const MAXH = 92; // tallest bar in px
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const dayKey = d => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in the device's time zone
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  const style = document.createElement('style');
  style.textContent = `
  .chart-wrap .pair{display:flex;align-items:flex-end;justify-content:center;gap:4px;width:100%;flex:1;min-height:0}
  .chart-wrap .col{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;width:min(26px,46%)}
  .chart-wrap .col .bar{width:100%;min-height:0;animation-duration:.5s}
  .chart-wrap .col .bar.zero{height:3px!important;opacity:.35;border-radius:2px}
  .chart-wrap .val{font-size:12px;line-height:1;color:var(--muted);font-variant-numeric:tabular-nums}
  .chart-wrap .bar-group.today .bar-label{color:var(--brand);font-weight:800}
  .chart-wrap .bar-group.missed .bar-label{color:#c0561a;font-weight:800}
  #activity-missed{margin-top:10px;padding:10px 14px;border-radius:12px;border:1.5px solid #c0561a;font-size:14px;font-weight:600}`;
  document.head.appendChild(style);

  function checkins() {
    const cutoff = Date.now() - 90 * 864e5;
    const list = read(KEY, []);
    return Array.isArray(list) ? list.filter(c => c && c.t && new Date(c.t).getTime() > cutoff) : [];
  }

  function matches(day, weekday) {
    const weekend = weekday === 'Saturday' || weekday === 'Sunday';
    return day === 'Every day' || (day === 'Weekdays' && !weekend) || (day === 'Weekends' && weekend) || day === weekday;
  }

  function weekData() {
    const now = new Date(), dow = (now.getDay() + 6) % 7; // Monday = 0
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
    const schedule = read('safenet_schedule', []).filter(i => i && i.title && i.time);
    const log = checkins();
    return DAYS.map((name, i) => {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i), key = dayKey(date);
      return {
        name, short: SHORT[i], today: i === dow, future: i > dow, past: i < dow,
        planned: schedule.filter(it => matches(it.day, name)).length,
        done: log.filter(c => dayKey(new Date(c.t)) === key).length
      };
    });
  }

  function render() {
    const wrap = $('.chart-wrap');
    if (!wrap) return;
    const data = weekData().map(d => ({ ...d, missed: d.past && d.planned > d.done ? d.planned - d.done : 0 })), max = Math.max(1, ...data.map(d => Math.max(d.planned, d.done)));
    const h = v => v ? Math.max(6, Math.round(v / max * MAXH)) : 0;
    const bar = (v, cls, label) => `<div class="col"><span class="val">${v || ''}</span><div class="bar ${cls}${v ? '' : ' zero'}" style="${v ? 'height:' + h(v) + 'px' : ''}" title="${label}"></div></div>`;
    wrap.innerHTML = data.map(d => `<div class="bar-group${d.today ? ' today' : ''}${d.missed ? ' missed' : ''}" title="${d.name}: ${plural(d.done, 'check-in')}, ${d.planned} planned${d.missed ? ', ' + d.missed + ' missed' : ''}">
      <div class="pair">${bar(d.planned, 'alt', d.planned + ' planned')}${bar(d.done, '', plural(d.done, 'check-in'))}</div>
      <span class="bar-label">${d.short}${d.missed ? ' !' : ''}</span></div>`).join('');
    const done = data.reduce((a, d) => a + d.done, 0), planned = data.reduce((a, d) => a + d.planned, 0);
    const today = data.find(d => d.today);
    const summary = !done && !planned ? 'No activity yet. Add a reminder in Safety Schedule or tap “check in now”.'
      : `This week: ${plural(done, 'check-in')} · ${planned} planned reminder${planned === 1 ? '' : 's'}.`;
    wrap.setAttribute('aria-label', 'Weekly safety activity chart. ' + summary);
    const note = $('#activity-note');
    if (note) note.textContent = summary + ' Today: ' + plural(today ? today.done : 0, 'check-in') + '. Checking in does not notify anyone. If you need help, tap “I need help”.';
    const missed = data.filter(d => d.missed), box = $('#activity-missed');
    if (box) {
      box.hidden = !missed.length;
      box.textContent = missed.length ? 'Missed check-ins: ' + missed.map(d => `${d.short} (${d.done} of ${d.planned})`).join(', ') + '. A missed check-in does not mean you were unsafe, but if you are worried about someone, contact them.' : '';
    }
  }

  function log(source) {
    const list = checkins();
    list.push({ t: new Date().toISOString(), s: source || 'manual' });
    localStorage.setItem(KEY, JSON.stringify(list.slice(-400)));
    window.dispatchEvent(new Event('safenet:datachange')); // syncs to the account when signed in
    render();
  }

  $('#checkin-now')?.addEventListener('click', () => {
    log('manual');
    const m = $('#checkin-msg'); if (m) { m.textContent = 'Checked in ✓'; setTimeout(() => { m.textContent = ''; }, 2500); }
  });

  $('#help-now')?.addEventListener('click', () => { if (typeof window.sosActivate === 'function') window.sosActivate(); });
  window.BeaconHerActivity = { log, render, weekData };
  ['safenet:datachange', 'safenet:signedin', 'safenet:guest', 'safenet:signedout', 'storage'].forEach(e => window.addEventListener(e, render));
  const baseDash = window.refreshDashboard;
  if (typeof baseDash === 'function') window.refreshDashboard = function () { baseDash.apply(this, arguments); render(); };
  setInterval(render, 60000); // rolls over at midnight / new week
  render();
})();
