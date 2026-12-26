/* BeaconHer 4.2 — talks to the Supabase Edge Functions (see supabase/functions).
   Loaded after auth.js, which provides window.SafeNetCloud.call(). */
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const C = () => window.SafeNetCloud;
  const cfg = () => window.SAFENET_CONFIG || {};
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const caps = { loaded: false, telegram: false, telegramBot: null, sms: false, smsDryRun: false, push: false, pushContacts: false, chat: false, links: false };
  const SHARE_KEY = 'safenet_active_share'; // device-local, deliberately not synced

  /* ---------- capability status ---------- */
  async function loadCaps() {
    try { Object.assign(caps, await C().call('sos', { action: 'status' }), { loaded: true }); }
    catch (e) { caps.loaded = false; console.warn('BeaconHer status:', e.message); }
    renderReadiness();
    if (typeof decorateContacts === 'function') decorateContacts();
  }
  function setTag(el, text, ok) { if (!el) return; el.textContent = text; el.classList.toggle('warn', !ok); }
  function renderReadiness() {
    const chans = [caps.telegram && 'Telegram', caps.sms && (caps.smsDryRun ? 'SMS (test mode)' : 'SMS'), caps.pushContacts && 'trusted-contact push'].filter(Boolean);
    const msg = $('#sos-readiness');
    if (msg) msg.textContent = !C()?.ready() ? 'Sign in for automatic alerts. You can always send SOS from your own phone.'
      : !caps.loaded ? 'Cannot reach the BeaconHer server. You can still send SOS from your own phone.'
      : chans.length ? 'Ready: SOS messages your connected contacts via ' + chans.join(' and ') + '.'
      : 'No automatic channel is set up yet. Invite a trusted contact to enable push alerts, connect Telegram, or use “Send from my phone”.';
    setTag($('#tag-sms'), 'Auto alerts: ' + (caps.loaded && chans.length ? chans.join(' + ') : caps.loaded ? 'not set up' : 'unavailable'), caps.loaded && chans.length && !(caps.smsDryRun && !caps.telegram));
    refreshPushUi();
  }

  /* ---------- SOS dialog ---------- */
  const style = document.createElement('style');
  style.textContent = `
  #sos-dialog{border:1px solid var(--line);border-radius:var(--r);background:var(--surface);color:var(--ink);padding:24px;max-width:min(520px,94vw);width:100%}
  #sos-dialog::backdrop{background:rgba(0,0,0,.55)}
  #sos-dialog h2{margin:0 0 8px}#sos-dialog .list{margin:14px 0;display:grid;gap:8px}
  #sos-dialog .actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
  #sos-dialog .btn.solid{background:var(--sos);border-color:var(--sos);color:var(--sos-ink)}
  #sos-dialog a.btn{text-decoration:none;display:inline-block}
  #sos-dialog .linkrow,#share-box .linkrow{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
  #sos-dialog input,#share-box input{flex:1;min-width:180px;background:var(--bg);color:var(--ink);border:1.5px solid var(--line);border-radius:12px;padding:10px 12px}`;
  document.head.appendChild(style);
  const dlg = document.createElement('dialog');
  dlg.id = 'sos-dialog';
  dlg.setAttribute('aria-labelledby', 'sos-title');
  dlg.innerHTML = '<h2 id="sos-title"></h2><div id="sos-body" aria-live="polite"></div><div class="actions" id="sos-actions"></div>';
  document.body.appendChild(dlg);
  const dBody = () => $('#sos-body'), dTitle = () => $('#sos-title'), dActions = () => $('#sos-actions');
  function setActions(list) {
    dActions().innerHTML = list.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}" type="button">${esc(b.label)}</button>`).join('');
    $$('#sos-actions button').forEach(btn => btn.onclick = () => list[+btn.dataset.i].fn());
  }
  const closeDlg = () => dlg.open && dlg.close();
  const EMERGENCY = '<p class="muted" style="margin:12px 0 0">BeaconHer does not contact emergency services. In danger, call <a href="tel:112"><b>112</b></a> (India) or your local number.</p>';

  function getPosition() {
    return new Promise(res => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(p => res(p.coords), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
    });
  }
  const contactsLS = () => readLS('safenet_contacts', []);
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  // Same idea as the server: numbers without "+" get the default country code (India, 91).
  function normPhone(raw) {
    let s = String(raw || '').trim(), d = s.replace(/\D/g, ''); const cc = String(cfg().defaultCountryCode || '91');
    if (!d) return '';
    if (s.startsWith('+')) return '+' + d;
    if (s.startsWith('00')) return '+' + d.slice(2);
    if (d.length > 10 && d.startsWith(cc)) return '+' + d;
    return '+' + cc + d.replace(/^0+/, '');
  }
  let tgLinked = new Set();
  async function loadTelegramLinks() {
    if (!C()?.ready()) return;
    try {
      const { data } = await C().client.from('telegram_links').select('contact_id,linked_at').not('linked_at', 'is', null);
      tgLinked = new Set((data || []).map(d => d.contact_id));
    } catch { /* table may not exist yet */ }
    decorateContacts();
  }
  const reachable = () => contactsLS().filter(c => (caps.telegram && c.id && tgLinked.has(c.id)) || (caps.sms && c.consent === true));

  function runSOS() {
    if (!dlg.open) dlg.showModal();
    const contacts = contactsLS();
    if (!contacts.length) {
      dTitle().textContent = 'Add a trusted contact first';
      dBody().innerHTML = '<p>SOS needs at least one trusted contact.</p>' + EMERGENCY;
      return setActions([{ label: 'Add contacts', cls: 'primary', fn: () => { closeDlg(); window.go?.('contacts'); } }, { label: 'Close', fn: closeDlg }]);
    }
    const signed = !!C()?.ready(), auto = signed ? reachable() : [];
    dTitle().textContent = 'Send SOS alert?';
    dBody().innerHTML = (auto.length
      ? `<p>BeaconHer will message <b>${auto.length}</b> contact${auto.length > 1 ? 's' : ''} automatically with your live-location link (valid for 3 hours):</p><div class="list">${auto.map(c => `<div class="item"><div><strong>${esc(c.name)}</strong></div></div>`).join('')}</div>`
      : `<p>${signed ? 'No contact can be reached automatically yet. Connect a contact on Telegram (free) in Contacts.' : 'You are not signed in, so BeaconHer cannot send automatically.'} You can still send the message yourself from your phone, two taps per contact.</p>`) + EMERGENCY;
    const acts = [];
    if (auto.length) acts.push({ label: 'Send SOS now', cls: 'solid', fn: () => sendAlert('live') }, { label: 'Send a test message', fn: () => sendAlert('test') });
    acts.push({ label: 'Send from my phone', cls: auto.length ? '' : 'solid', fn: () => manualView() });
    if (signed && !auto.length) acts.push({ label: 'Connect contacts', fn: () => { closeDlg(); window.go?.('contacts'); } });
    acts.push({ label: 'Cancel', fn: closeDlg });
    setActions(acts);
  }

  /* Free fallback: pre-filled SMS / WhatsApp links. The user's own phone sends them, so no server or provider is needed. */
  async function manualView(existingUrl) {
    dTitle().textContent = 'Send from my phone';
    dBody().innerHTML = '<p>Getting your location…</p>'; setActions([]);
    const pos = await getPosition();
    let url = existingUrl || null;
    if (!url && C()?.ready() && caps.links) {
      try {
        const r = await C().call('location', { action: 'start', hours: 2, lat: pos?.latitude, lng: pos?.longitude, accuracy: pos?.accuracy });
        url = r.url; startShare({ token: r.token, url: r.url, source: 'manual', expiresAt: new Date(r.expiresAt).getTime() });
      } catch { /* fall back to a plain map link */ }
    }
    const where = url ? `Live location: ${url}` : pos ? `My location: https://maps.google.com/?q=${pos.latitude.toFixed(5)},${pos.longitude.toFixed(5)}` : 'My location is unavailable.';
    const msg = `BeaconHer SOS: I may need help. ${where} Please call me now. If you cannot reach me, call 112.`;
    const rows = contactsLS().map(c => {
      const p = normPhone(c.phone);
      return `<div class="item"><div><strong>${esc(c.name)}</strong><small>${esc(c.phone)}</small></div>` + (p.length > 8
        ? `<div class="actions" style="margin:0"><a class="btn" href="sms:${esc(p)}?&body=${encodeURIComponent(msg)}">SMS</a><a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(p.slice(1))}?text=${encodeURIComponent(msg)}">WhatsApp</a></div>`
        : '<small>Invalid number</small>') + '</div>';
    }).join('');
    dTitle().textContent = 'Send from my phone';
    dBody().innerHTML = `<p>Tap SMS or WhatsApp for each contact, then press <b>Send</b> in that app. Your phone sends it, so it works without the BeaconHer server.</p><div class="list">${rows}</div><p class="muted">${url ? 'Your live link is active while this page stays open.' : pos ? 'Your location is included as a map link.' : 'Your location could not be read.'}</p>` + EMERGENCY;
    setActions([
      { label: 'Copy message', fn: async () => { try { await navigator.clipboard.writeText(msg); } catch {} } },
      { label: 'Close', cls: 'primary', fn: closeDlg }
    ]);
  }

  const STATUS_TEXT = { queued: 'Queued', sent: 'Sent to carrier', delivered: 'Delivered', undelivered: 'Not delivered', failed: 'Failed', dry_run: 'Test mode (not sent)', accepted: 'Accepted', sending: 'Sending' };
  const chLabel = ch => ch === 'telegram' ? 'Telegram' : ch === 'push' ? 'Push notification' : 'SMS';
  const statusOf = r => !r.ok ? 'Failed' + (r.error ? ' — ' + r.error : '')
    : r.channel === 'telegram' ? 'Delivered to Telegram' : (STATUS_TEXT[r.status] || r.status);

  async function sendAlert(mode) {
    dTitle().textContent = mode === 'live' ? 'Sending SOS…' : 'Sending test…';
    dBody().innerHTML = '<p>Getting your location, then sending. Keep this window open.</p>';
    setActions([]);
    try {
      await C().flush();
      const pos = await getPosition();
      const r = await C().call('sos', { mode, lat: pos?.latitude, lng: pos?.longitude, accuracy: pos?.accuracy });
      renderResult(r, mode, !!pos);
      if (mode === 'live' && r.shareToken && !r.duplicate) startShare({ token: r.shareToken, url: r.shareUrl, source: 'sos', expiresAt: Date.now() + 3 * 3600_000 });
      pollDeliveries(r);
    } catch (e) {
      dTitle().textContent = 'Automatic alert was NOT sent';
      dBody().innerHTML = `<p><b>${esc(e.message)}</b></p><p>Send it from your own phone instead:</p>` + EMERGENCY;
      setActions([{ label: 'Send from my phone', cls: 'solid', fn: () => manualView() }, { label: 'Close', fn: closeDlg }]);
    }
  }

  function renderResult(r, mode, hadPos) {
    const res = r.results || [], sentN = res.filter(x => x.ok).length, hasSms = res.some(x => x.channel === 'sms' && x.ok && x.status !== 'dry_run');
    dTitle().textContent = r.duplicate ? 'Alert already sent' : r.dryRun ? 'Test mode — nothing was sent'
      : sentN === res.length && res.length ? (mode === 'live' ? 'SOS sent' : 'Test sent') : sentN ? 'Sent to some contacts' : 'Alert could not be sent';
    dBody().innerHTML = (r.duplicate ? `<p>${esc(r.message)}</p>` : `<div class="list">${res.map(x => `<div class="item"><div><strong>${esc(x.name)} · ${chLabel(x.channel)}</strong><small data-key="${esc(x.name)}|${esc(x.channel)}">${esc(statusOf(x))}</small></div></div>`).join('')}</div>`)
      + (r.skipped?.unreachable ? `<p class="muted">${r.skipped.unreachable} contact(s) cannot be reached automatically.</p>` : '')
      + (mode === 'live' && !hadPos ? '<p class="muted">Your location could not be read; contacts were told it is unavailable.</p>' : '')
      + (mode === 'live' && r.shareToken ? '<p>Live location is being shared while this page stays open. You can stop it in Live Location.</p>' : '')
      + (hasSms ? '<p class="muted">“Sent to carrier” means handed to the SMS network, not read. Please also call them.</p>' : '') + EMERGENCY;
    setActions(mode === 'live' && !r.dryRun
      ? [{ label: 'Also message from my phone', fn: () => manualView(r.shareUrl) }, { label: 'Close', cls: 'primary', fn: closeDlg }]
      : [{ label: 'Close', cls: 'primary', fn: closeDlg }]);
  }

  async function pollDeliveries(r) {
    if (!r.alertId || r.dryRun || !(r.results || []).some(x => x.channel === 'sms' && x.ok)) return;
    for (let n = 0; n < 6 && dlg.open; n++) {
      await new Promise(res => setTimeout(res, 4000));
      const { data } = await C().client.from('alert_deliveries').select('contact_name,channel,status,error').eq('alert_id', r.alertId);
      if (!data || !dlg.open) return;
      data.filter(d => d.channel === 'sms').forEach(d => {
        const el = $$('[data-key]').find(e => e.dataset.key === d.contact_name + '|sms');
        if (el) el.textContent = (STATUS_TEXT[d.status] || d.status) + (d.error ? ' (code ' + d.error + ')' : '');
      });
      if (data.filter(d => d.channel === 'sms').every(d => ['delivered', 'undelivered', 'failed'].includes(d.status))) return;
    }
  }

  /* ---------- Telegram contacts ---------- */
  function decorateContacts() {
    if (!C()?.ready()) return;
    const list = contactsLS();
    $$('#contact-list .item').forEach((el, i) => {
      const c = list[i], acts = el.querySelector('.actions');
      if (!c || !acts) return;
      if (caps.telegram && !acts.querySelector('[data-tg],.tg-tag')) {
        acts.insertAdjacentHTML('afterbegin', c.id && tgLinked.has(c.id) ? 'Telegram connected' : `<button class="btn" type="button" data-tg="${i}">Connect Telegram</button>`);
      }
      if (!acts.querySelector('[data-push-invite]')) {
        const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.dataset.pushInvite = String(i); b.textContent = 'Invite to push alerts'; acts.appendChild(b);
      }
    });
  }
  async function inviteTelegram(i) {
    const list = contactsLS(), c = list[i];
    if (!c) return;
    if (!c.id) { c.id = newId(); localStorage.setItem('safenet_contacts', JSON.stringify(list)); window.dispatchEvent(new Event('safenet:datachange')); }
    if (!dlg.open) dlg.showModal();
    dTitle().textContent = 'Connect ' + c.name + ' on Telegram';
    dBody().innerHTML = '<p>Creating invite…</p>'; setActions([{ label: 'Close', fn: closeDlg }]);
    try {
      await C().flush();
      const r = await C().call('sos', { action: 'tg_invite', contactId: c.id });
      if (r.linked) { tgLinked.add(c.id); dBody().innerHTML = `<p>${esc(c.name)} is already connected ✓</p>`; return decorateContacts(); }
      const text = `Hi ${c.name}, I added you as a trusted contact on BeaconHer. Please open this link and tap Start so I can alert you in an emergency: ${r.url}`;
      const wa = normPhone(c.phone);
      dBody().innerHTML = `<p>Send this link to <b>${esc(c.name)}</b>. When they open it and tap <b>Start</b> in Telegram, they are connected and agree to receive your alerts. They can send /stop any time.</p>
        <div class="linkrow"><input readonly value="${esc(r.url)}" aria-label="Telegram invite link"></div><p class="muted" id="tg-wait">Waiting for ${esc(c.name)} to tap Start…</p>`;
      setActions([
        { label: 'Copy link', cls: 'primary', fn: async () => { try { await navigator.clipboard.writeText(r.url); } catch { $('#sos-body input').select(); } } },
        ...(navigator.share ? [{ label: 'Share…', fn: () => navigator.share({ text }).catch(() => {}) }] : []),
        ...(wa.length > 8 ? [{ label: 'WhatsApp', fn: () => window.open('https://wa.me/' + wa.slice(1) + '?text=' + encodeURIComponent(text), '_blank', 'noopener') }] : []),
        { label: 'Close', fn: closeDlg }
      ]);
      for (let n = 0; n < 45 && dlg.open && dTitle().textContent.startsWith('Connect'); n++) {
        await new Promise(res => setTimeout(res, 4000));
        await loadTelegramLinks();
        if (tgLinked.has(c.id)) { dTitle().textContent = c.name + ' is connected ✓'; dBody().innerHTML = `<p>${esc(c.name)} will now receive your SOS alerts on Telegram.</p>`; setActions([{ label: 'Done', cls: 'primary', fn: closeDlg }]); return; }
      }
    } catch (e) {
      dBody().innerHTML = `<p><b>${esc(e.message)}</b></p>`;
    }
  }
  async function invitePush(i) {
    const list = contactsLS(); let contact = list[i];
    if (!contact) return;
    if (!C()?.ready()) { alert('Sign in before inviting trusted contacts.'); return; }
    if (!contact.id) { contact.id = newId(); localStorage.setItem('safenet_contacts', JSON.stringify(list)); window.dispatchEvent(new Event('safenet:datachange')); }
    if (!dlg.open) dlg.showModal();
    dTitle().textContent = 'Invite ' + contact.name + ' to BeaconHer alerts';
    dBody().textContent = 'Creating a secure invitation…'; setActions([{ label: 'Close', fn: closeDlg }]);
    try {
      await C().flush();
      const r = await C().call('sos', { action: 'push_invite', contactId: contact.id });
      const message = `Hi ${contact.name}, I added you as a trusted contact on BeaconHer. If you agree to receive emergency push alerts, open this link and tap Enable notifications: ${r.url} You can turn notifications off at any time in your device settings. This link expires in ${r.expiresInDays} days.`;
      dBody().innerHTML = `<p>Send this invitation to ${esc(contact.name)}. They must open it and explicitly enable notifications on their own device before they can receive SOS push alerts.</p><p><a href="${esc(r.url)}" target="_blank" rel="noopener">Open invitation</a></p><p class="muted">The invitation expires in ${Number(r.expiresInDays) || 30} days. SMS/WhatsApp and Telegram remain separate fallback channels.</p>`;
      const phone = normPhone(contact.phone);
      setActions([
        { label: 'Copy invitation', cls: 'primary', fn: async () => { try { await navigator.clipboard.writeText(message); } catch {} } },
        ...(phone.length > 8 ? [{ label: 'WhatsApp', fn: () => window.open('https://wa.me/' + phone.slice(1) + '?text=' + encodeURIComponent(message), '_blank', 'noopener') }] : []),
        ...(navigator.share ? [{ label: 'Share…', fn: () => navigator.share({ title: 'BeaconHer trusted-contact invitation', text: message }).catch(() => {}) }] : []),
        { label: 'Close', fn: closeDlg }
      ]);
    } catch (e) {
      dBody().textContent = e.message || 'Could not create the invitation.';
      setActions([{ label: 'Close', fn: closeDlg }]);
    }
  }
  $('#contact-list')?.addEventListener('click', e => {
    const tg = e.target.closest('[data-tg]'); if (tg) inviteTelegram(+tg.dataset.tg);
    const push = e.target.closest('[data-push-invite]'); if (push) invitePush(+push.dataset.pushInvite);
  });
  const baseRenderContacts = window.renderContacts;
  if (typeof baseRenderContacts === 'function') window.renderContacts = function () { baseRenderContacts(); decorateContacts(); };

  /* ---------- live location links ---------- */
  let share = null, lastSent = 0;
  const shareBox = () => $('#share-box');
  function renderShare() {
    const box = shareBox(); if (!box) return;
    const saved = share || readLS(SHARE_KEY, null);
    if (saved && saved.expiresAt > Date.now()) {
      const active = !!share;
      box.innerHTML = `<span class="tag${active ? '' : ' warn'}">${active ? 'Sharing a live link' : 'Link paused (page was reloaded)'}</span>
        <div class="linkrow"><input readonly value="${esc(saved.url || '')}" aria-label="Live location link"></div>
        <div class="actions" style="margin:0">${saved.url ? '<button class="btn" id="share-copy" type="button">Copy link</button>' : ''}${navigator.share && saved.url ? '<button class="btn" id="share-send" type="button">Share…</button>' : ''}${active ? '' : '<button class="btn primary" id="share-resume" type="button">Resume</button>'}<button class="btn danger" id="share-stop" type="button">Stop sharing</button></div>
        <p class="muted" style="margin-top:10px">Anyone with this link can see your position until you stop or it expires at ${new Date(saved.expiresAt).toLocaleTimeString()}.</p>`;
      $('#share-copy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(saved.url); $('#share-copy').textContent = 'Copied'; } catch { box.querySelector('input').select(); } });
      $('#share-send')?.addEventListener('click', () => navigator.share({ title: 'My live location', text: 'Follow my live location on BeaconHer:', url: saved.url }).catch(() => {}));
      $('#share-resume')?.addEventListener('click', () => startShare(saved));
      $('#share-stop')?.addEventListener('click', () => stopShare(true));
    } else {
      if (saved) localStorage.removeItem(SHARE_KEY);
      box.innerHTML = `<button class="btn primary" id="share-create" type="button">Create a live link (2 hours)</button><p class="muted" style="margin-top:10px" id="share-msg">Creates a private link you can send to someone you trust. Nothing is shared until you do this.</p>`;
      $('#share-create').addEventListener('click', createShare);
    }
  }
  async function createShare() {
    const msg = $('#share-msg');
    if (!C()?.ready()) { msg.textContent = 'Sign in to create a live link.'; return; }
    msg.textContent = 'Creating link…';
    try {
      const pos = await getPosition();
      const r = await C().call('location', { action: 'start', hours: 2, lat: pos?.latitude, lng: pos?.longitude, accuracy: pos?.accuracy });
      startShare({ token: r.token, url: r.url, source: 'manual', expiresAt: new Date(r.expiresAt).getTime() });
    } catch (e) { msg.textContent = e.message; }
  }
  function startShare(s) {
    if (share?.watch != null) navigator.geolocation.clearWatch(share.watch);
    share = { token: s.token, url: s.url, source: s.source, expiresAt: s.expiresAt, watch: null };
    localStorage.setItem(SHARE_KEY, JSON.stringify({ token: s.token, url: s.url, source: s.source, expiresAt: s.expiresAt }));
    if (navigator.geolocation) share.watch = navigator.geolocation.watchPosition(onPos, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    renderShare();
  }
  async function onPos(p) {
    if (!share) return;
    if (Date.now() > share.expiresAt) return stopShare(false);
    if (Date.now() - lastSent < 10_000) return;
    lastSent = Date.now();
    try { await C().call('location', { action: 'update', token: share.token, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed ?? undefined }); }
    catch (e) { if (e.status === 410 || e.status === 404) stopShare(false); }
  }
  async function stopShare(notifyServer) {
    const s = share || readLS(SHARE_KEY, null);
    if (share?.watch != null) navigator.geolocation.clearWatch(share.watch);
    share = null; localStorage.removeItem(SHARE_KEY);
    if (notifyServer && s?.token) { try { await C().call('location', { action: 'stop', token: s.token }); } catch {} }
    renderShare();
  }
  // Called by auth.js before sign-out so a link never outlives the session.
  window.addEventListener('DOMContentLoaded', () => { if (C()) C().beforeSignOut = () => stopShare(true); });
  if (C()) C().beforeSignOut = () => stopShare(true);

  /* ---------- push notifications (schedule reminders) ---------- */
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const b64 = k => { const p = '='.repeat((4 - k.length % 4) % 4), r = atob((k + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
  const vapid = () => { const k = cfg().vapidPublicKey; return k && !k.includes('YOUR_') ? k : null; };
  let pushOn = false;
  async function currentSub() { if (!pushSupported()) return null; const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; }
  const notifSupported = () => 'Notification' in window;
  async function refreshPushUi() {
    const tag = $('#push-tag'), btn = $('#push-btn'), note = $('#push-note'), test = $('#push-test-btn');
    if (!tag) return;
    const signed = !!C()?.ready(), canPush = signed && pushSupported() && !!vapid();
    pushOn = false;
    const granted = notifSupported() && Notification.permission === 'granted';
    if (!notifSupported()) { setTag(tag, 'On-screen only', false); btn.hidden = true; note.textContent = 'This browser cannot show notifications. Reminders appear on screen while this page is open.'; }
    else if (Notification.permission === 'denied') { setTag(tag, 'Blocked', false); btn.hidden = true; note.textContent = 'Notifications are blocked in your browser settings. Reminders still appear on screen while this page is open.'; }
    else {
      const sub = canPush ? await currentSub() : null;
      pushOn = !!sub && granted;
      setTag(tag, pushOn ? 'Background push on' : granted ? 'On while page is open' : 'On-screen only', pushOn || granted);
      btn.hidden = false; btn.disabled = granted && !canPush && !pushOn;
      btn.textContent = pushOn ? 'Turn off background push' : granted ? (canPush ? 'Enable background push' : 'Notifications allowed') : 'Allow notifications';
      note.textContent = pushOn ? (caps.push ? '' : 'The server has no push keys yet, so background reminders will not arrive.')
        : !signed ? 'Reminders appear while this page is open. Sign in to also get them when it is closed.'
        : !vapid() ? 'Background push needs vapidPublicKey in config.js.' : '';
    }
    if (test) test.hidden = !pushOn;
    setTag($('#tag-push'), pushOn ? 'Notifications: background' : granted ? 'Notifications: page open' : 'Notifications: on-screen', pushOn || granted);
  }
  async function togglePush() {
    const note = $('#push-note');
    try {
      if (pushOn) {
        const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription();
        if (sub) { await C().client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
      } else {
        if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') { note.textContent = 'Permission was not granted.'; return refreshPushUi(); }
        if (C()?.ready() && pushSupported() && vapid()) {
          const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
          const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(vapid()) });
          const j = sub.toJSON();
          const { error } = await C().client.from('push_subscriptions').upsert({
            user_id: C().user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth,
            tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata', user_agent: navigator.userAgent.slice(0, 200)
          }, { onConflict: 'endpoint' });
          if (error) throw error;
        }
      }
    } catch (e) { note.textContent = 'Could not change notifications: ' + e.message; }
    refreshPushUi();
  }

  /* ---------- on-screen reminders: work without any server, while this page is open ---------- */
  const FIRED_KEY = 'safenet_fired'; // device-local, not synced
  const dayMatches = (day, wd) => { const we = wd === 'Saturday' || wd === 'Sunday'; return day === 'Every day' || (day === 'Weekdays' && !we) || (day === 'Weekends' && we) || day === wd; };
  function showToast(text) {
    let box = $('#bh-toasts');
    if (!box) {
      box = document.createElement('div'); box.id = 'bh-toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'assertive');
      box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:80;display:grid;gap:8px;width:min(440px,92vw)';
      document.body.appendChild(box);
    }
    const t = document.createElement('div');
    t.style.cssText = 'display:flex;gap:12px;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:14px;background:var(--surface,#fff);color:var(--ink,#111);border:2px solid var(--brand,#1e7b63);box-shadow:0 10px 30px #0004;font-weight:600';
    t.innerHTML = '<span>⏰ ' + esc(text) + '</span>';
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Done'; b.onclick = () => { try { window.BeaconHerActivity?.log('reminder'); } catch {} t.remove(); };
    t.appendChild(b); box.appendChild(t); setTimeout(() => t.remove(), 120000);
    try { navigator.vibrate?.([200, 100, 200]); } catch {}
  }
  async function osNotify(title, key) {
    if (!notifSupported() || Notification.permission !== 'granted') return;
    const opts = { body: title, tag: 'reminder-' + key, icon: 'assets/icons/icon-192.png', data: { url: './' } };
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) return await reg.showNotification('BeaconHer check-in', opts); } catch {}
    try { new Notification('BeaconHer check-in', opts); } catch {}
  }
  function checkReminders() {
    const items = readLS('safenet_schedule', []);
    if (!items.length) return;
    const now = new Date(), wd = now.toLocaleDateString('en-US', { weekday: 'long' }), mins = now.getHours() * 60 + now.getMinutes(), today = now.toLocaleDateString('en-CA');
    let fired = readLS(FIRED_KEY, {}); if (fired.day !== today) fired = { day: today, keys: [] };
    let changed = false;
    for (const it of items) {
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(it.time || ''); if (!m || !it.title) continue;
      const diff = mins - (Number(m[1]) * 60 + Number(m[2])), key = `${it.title}|${it.day}|${it.time}`;
      if (diff >= 0 && diff <= 2 && dayMatches(it.day, wd) && !fired.keys.includes(key)) { fired.keys.push(key); changed = true; showToast(it.title); osNotify(it.title, key); }
    }
    if (changed) localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
  }
  setInterval(checkReminders, 20000);
  document.addEventListener('visibilitychange', checkReminders);

  $('#push-btn')?.addEventListener('click', togglePush);
  $('#push-test-btn')?.addEventListener('click', async () => {
    const note = $('#push-note');
    try { const r = await C().call('sos', { action: 'test_push' }); note.textContent = r.sent ? 'Test sent — it should appear in a moment.' : 'The server has no subscription for this device. Turn notifications off and on again.'; }
    catch (e) { note.textContent = e.message; }
  });

  /* ---------- assistant: AI when connected, basic offline tips otherwise ---------- */
  const TIPS = [
    { k: /danger|emergency|attack|help me|in trouble|threat/, t: 'If you may be in danger now: call 112, move toward a lit place with people (a shop, petrol pump or a family home), and call or message someone you trust. Use the SOS button to alert your contacts. Women’s helpline: 1091.' },
    { k: /follow|stalk|chas/, t: 'If someone is following you: do not go home. Walk to a busy, lit place (shop, hospital, police booth) and call 112. Stay on a call with someone you trust. Note what they look like and the time. Afterwards, report it and keep any messages or photos as evidence.' },
    { k: /cab|taxi|ola|uber|rickshaw|auto|ride|driver/, t: 'Cab or auto: check the number plate and driver photo before you get in, share the trip details or a live link, sit in the back seat, and stay on a call if you feel uneasy. Ask to stop in a busy place if the route changes.' },
    { k: /online|harass|cyber|blackmail|troll|instagram|whatsapp|fake/, t: 'Online harassment: do not reply, take dated screenshots, block and report on the platform, and report serious cases at cybercrime.gov.in. If someone threatens to share private photos, do not pay; save the evidence and tell someone you trust.' },
    { k: /date|meet|stranger|first time/, t: 'Meeting someone new: choose a public place, arrive and leave on your own, tell a friend where you are and who you are with, share a live link, and keep your drink with you. Leave if you feel uncomfortable.' },
    { k: /walk|night|alone|late|home|route|travel/, t: 'Walking alone: take lit, busy routes; keep your phone charged and one earphone out; tell someone your route and arrival time; share a live link from the Live Location tab; trust your instincts and enter a shop or change direction if something feels wrong.' },
    { k: /contacts?|telegram|sos|alerts?|set ?up/, t: 'To set up alerts: add trusted contacts, then connect them on Telegram (Contacts tab) for automatic alerts, or use “Send from my phone” in SOS. Send a test message first.' }
  ];
  const localTips = text => (TIPS.find(x => x.k.test(text.toLowerCase())) || { t: 'I can share basic tips on walking alone, cabs and autos, being followed, online harassment, meeting someone new, and setting up SOS. If you are in danger right now, call 112.' }).t;

  const history = [];
  async function chat(form) {
    const input = form.elements.message, btn = form.querySelector('button'), log = $('#chat-log');
    const text = input.value.trim(); if (!text) return;
    const item = (who, body, id = '') => `<div class="item"${id ? ` id="${id}"` : ''}><div><strong>${who}</strong><small>${body}</small></div></div>`;
    log.insertAdjacentHTML('beforeend', item('You', esc(text)) + item('BeaconHer assistant', 'Thinking…', 'chat-pending'));
    input.value = ''; btn.disabled = true;
    const done = html => { const el = $('#chat-pending'); if (el) { el.querySelector('small').innerHTML = html; el.removeAttribute('id'); } btn.disabled = false; el?.scrollIntoView({ block: 'nearest' }); };
    const tips = why => done('<em>' + esc(why) + '</em><br>' + esc(localTips(text)));
    if (!C()?.ready()) return tips('Basic tips (sign in to use the AI assistant):');
    history.push({ role: 'user', content: text });
    try {
      const r = await C().call('safety-chat', { messages: history.slice(-10) });
      history.push({ role: 'assistant', content: r.reply });
      done(esc(r.reply).replace(/\n/g, '<br>'));
    } catch (e) {
      history.pop();
      if (e.status === 429) return done(esc(e.message));
      if (e.code === 'network' || [404, 502, 503].includes(e.status)) return tips('Basic tips (the AI assistant is not connected yet):');
      done(esc(e.message) + ' If you may be in danger, call 112 or contact a trusted person now.');
    }
  }

  /* ---------- wiring ---------- */
  window.SafeNetCloud && Object.assign(window.SafeNetCloud, { runSOS, chat, checkReminders });
  window.addEventListener('safenet:signedin', async () => { await loadCaps(); await loadTelegramLinks(); renderShare(); refreshPushUi(); });
  window.addEventListener('safenet:signedout', () => { Object.assign(caps, { loaded: false }); tgLinked = new Set(); renderReadiness(); });
  renderReadiness(); renderShare(); refreshPushUi(); checkReminders();
})();
