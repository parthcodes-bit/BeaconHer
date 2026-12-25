(() => {
  const $ = id => document.getElementById(id);
  const loginForm = $('login-form'), registerForm = $('register-form');
  const errorBox = $('auth-error');
  let mode = 'login', client = null, currentUser = null;
  // Helper used by cloud.js (SOS, live location, reminders, assistant).
  window.SafeNetCloud = {
    get client() { return client; },
    get user() { return currentUser; },
    ready() { return !!(client && currentUser); },
    flush() { return saveCloudData(); },
    async call(name, body = {}) {
      const cfg = window.SAFENET_CONFIG || {};
      const { data: { session } } = await client.auth.getSession();
      const headers = { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey };
      if (session) headers.Authorization = 'Bearer ' + session.access_token;
      let res;
      try { res = await fetch(cfg.supabaseUrl + '/functions/v1/' + name, { method: 'POST', headers, body: JSON.stringify(body) }); }
      catch { const e = new Error('Cannot reach the BeaconHer server. Check your connection.'); e.code = 'network'; throw e; }
      let out = {}; try { out = await res.json(); } catch {}
      if (!res.ok) { const e = new Error(out.message || out.error || 'Request failed (' + res.status + ')'); e.code = out.error; e.status = res.status; e.body = out; throw e; }
      return out;
    }
  };
  const STORE_KEYS = ['safenet_contacts','safenet_schedule','safenet_profile','safenet_theme','safenet_checkins'];
  function showError(message) { errorBox.textContent = message; errorBox.classList.add('show'); }
  function clearError() { errorBox.textContent = ''; errorBox.classList.remove('show'); }
  function setMode(next) {
    mode = next; clearError();
    loginForm.hidden = mode !== 'login'; registerForm.hidden = mode !== 'register';
    $('tab-login').classList.toggle('active', mode === 'login'); $('tab-register').classList.toggle('active', mode === 'register');
    $('auth-title').textContent = mode === 'login' ? 'Welcome back' : 'Create your account';
    $('auth-subtitle').textContent = mode === 'login' ? 'Sign in to continue to your safety dashboard.' : 'Set up your private BeaconHer account.';
  }
  $('tab-login').addEventListener('click', () => setMode('login'));
  $('tab-register').addEventListener('click', () => setMode('register'));
  function configReady() {
    const c = window.SAFENET_CONFIG || {};
    return c.supabaseUrl?.startsWith('https://') && !c.supabaseUrl.includes('YOUR-PROJECT') && c.supabaseAnonKey && !c.supabaseAnonKey.includes('YOUR_');
  }
  // Visible save status (errors used to appear only in the browser console).
  function friendly(err) {
    const m = err?.message || String(err);
    if (err?.code === '42P01' || /does not exist|schema cache/i.test(m)) return 'database table missing. Run supabase/schema.sql in the Supabase SQL Editor.';
    if (err?.code === '42501' || /row-level security|permission denied/i.test(m)) return 'permission denied. Re-run supabase/schema.sql.';
    if (err?.code === 'PGRST301' || /JWT|expired/i.test(m)) return 'session expired. Sign out and sign in again.';
    if (/fetch|network/i.test(m)) return 'no connection to the server.';
    return m;
  }
  function syncStatus(ok, err) {
    let el = $('sync-pill');
    if (!el) {
      el = document.createElement('div'); el.id = 'sync-pill'; el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:60;max-width:min(420px,90vw);padding:9px 14px;border-radius:12px;font:600 13px/1.4 system-ui,sans-serif;background:var(--surface,#fff);color:var(--ink,#111);border:1.5px solid var(--line,#ccc);box-shadow:0 6px 20px #0003';
      document.body.appendChild(el);
    }
    clearTimeout(el._t);
    if (ok) { el.textContent = 'Saved to your account ✓'; el.style.borderColor = 'var(--brand,#1e7b63)'; el._t = setTimeout(() => el.remove(), 2500); }
    else { el.textContent = 'Not saved: ' + friendly(err); el.style.borderColor = 'var(--sos,#c0392b)'; }
  }
  async function syncFromCloud() {
    if (!currentUser) return;
    const { data, error } = await client.from('user_data').select('data').eq('user_id', currentUser.id).maybeSingle();
    if (error) throw new Error(friendly(error));
    if (data?.data) for (const key of STORE_KEYS) if (Object.hasOwn(data.data,key)) localStorage.setItem(key, JSON.stringify(data.data[key]));
    await saveCloudData();
  }
  let saveTimer;
  async function saveCloudData() {
    if (!client || !currentUser) return true;
    const data = {};
    for (const key of STORE_KEYS) { try { const raw=localStorage.getItem(key); if(raw!==null) data[key]=JSON.parse(raw); } catch {} }
    const { error } = await client.from('user_data').upsert({user_id:currentUser.id,data,updated_at:new Date().toISOString()},{onConflict:'user_id'});
    if (error) { console.error('BeaconHer cloud sync:', error); syncStatus(false, error); return false; }
    syncStatus(true); return true;
  }
  window.addEventListener('safenet:datachange', () => { clearTimeout(saveTimer); saveTimer=setTimeout(saveCloudData,500); });
  // ---- Guest mode: the app opens without an account; data stays in this browser only. ----
  function setGuestUi(on) {
    const lb = $('logout-button'); if (lb) lb.textContent = on ? 'Sign in' : 'Sign out';
    const banner = $('guest-banner'); if (banner) banner.hidden = !on;
    const small = document.querySelector('.userchip small'); if (small) small.textContent = on ? 'Guest mode · this device only' : 'Personal safety space';
  }
  function startGuest() {
    currentUser = null;
    document.body.classList.add('authenticated', 'guest');
    setGuestUi(true);
    const sideName = $('side-name'); if (sideName) sideName.textContent = 'Guest';
    const avatar = $('side-avatar'); if (avatar) avatar.textContent = 'G';
    const profileAvatar = $('profile-avatar'); if (profileAvatar) profileAvatar.textContent = 'G';
    const email = document.querySelector('#profile-form [name="email"]'); if (email) email.value = '';
    if (typeof window.applyTheme==='function') window.applyTheme(localStorage.getItem('safenet_theme')||'daylight');
    if (typeof window.refreshDashboard==='function') window.refreshDashboard();
    if (typeof window.renderContacts==='function') window.renderContacts();
    if (typeof window.renderSchedule==='function') window.renderSchedule();
    window.dispatchEvent(new Event('safenet:guest'));
  }
  function showAuthScreen() { clearError(); setMode('login'); document.body.classList.remove('authenticated'); }
  $('guest-button')?.addEventListener('click', startGuest);
  $('guest-signin')?.addEventListener('click', showAuthScreen);
  async function enterApp(user) {
    currentUser=user; document.body.classList.add('authenticated'); document.body.classList.remove('guest'); setGuestUi(false);
    const name = user.user_metadata?.full_name || user.email?.split('@')[0] || 'My Account';
    const sideName=$('side-name'); if(sideName) sideName.textContent=name;
    const avatar=$('side-avatar'); if(avatar) avatar.textContent=name.trim().charAt(0).toUpperCase();
    const profileName=document.querySelector('#profile-form [name="name"]');
    const profileEmail=document.querySelector('#profile-form [name="email"]');
    if(profileName && !profileName.value) profileName.value=name;
    if(profileEmail) profileEmail.value=user.email || '';
    const profileAvatar=$('profile-avatar'); if(profileAvatar) profileAvatar.textContent=name.trim().charAt(0).toUpperCase();
    await syncFromCloud();
    if (typeof window.applyTheme==='function') window.applyTheme(localStorage.getItem('safenet_theme')||'daylight');
    if (typeof window.refreshDashboard==='function') window.refreshDashboard();
    if (typeof window.renderContacts==='function') window.renderContacts();
    if (typeof window.renderSchedule==='function') window.renderSchedule();
    window.dispatchEvent(new Event('safenet:signedin'));
  }
  async function init() {
    if (!configReady()) { startGuest(); return; }
    if (!window.supabase?.createClient) { startGuest(); return; }
    client=window.supabase.createClient(window.SAFENET_CONFIG.supabaseUrl,window.SAFENET_CONFIG.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const {data:{session},error}=await client.auth.getSession();
    if(error) { console.warn(error.message); startGuest(); return; }
    if(session?.user) { try { await enterApp(session.user); } catch(e) { showError('Signed in, but cloud data could not load: '+e.message); } }
    else startGuest();
    client.auth.onAuthStateChange(async (_event,sessionNow)=>{
      if(sessionNow?.user && !currentUser) { try { await enterApp(sessionNow.user); } catch(e) { showError('Cloud sync error: '+e.message); } }
      if(_event==='SIGNED_OUT') { currentUser=null; window.dispatchEvent(new Event('safenet:signedout')); startGuest(); }
    });
  }
  loginForm.addEventListener('submit',async e=>{
    e.preventDefault(); clearError(); if(!client) return showError('Cloud setup is not finished. See SETUP_GUIDE.md.');
    const button=loginForm.querySelector('button[type="submit"]'); button.disabled=true; button.textContent='Signing in…';
    try { const {data,error}=await client.auth.signInWithPassword({email:loginForm.email.value.trim(),password:loginForm.password.value}); if(error) throw error; await enterApp(data.user); }
    catch(err){showError(err.message || 'Unable to sign in.');}
    finally{button.disabled=false;button.textContent='Sign in';}
  });
  registerForm.addEventListener('submit',async e=>{
    e.preventDefault(); clearError(); if(!client) return showError('Cloud setup is not finished. See SETUP_GUIDE.md.');
    const password=registerForm.password.value;
    if(password!==registerForm.confirm.value) return showError('The passwords do not match.');
    if(password.length<8) return showError('Use a password with at least 8 characters.');
    const button=registerForm.querySelector('button[type="submit"]'); button.disabled=true; button.textContent='Creating account…';
    try {
      const {data,error}=await client.auth.signUp({email:registerForm.email.value.trim(),password,options:{data:{full_name:registerForm.name.value.trim()}}});
      if(error) throw error;
      if(data.session && data.user) await enterApp(data.user);
      else { showError('Account created. Check your email and confirm your address, then return here to sign in.'); setMode('login'); }
    } catch(err){showError(err.message || 'Unable to create account.');}
    finally{button.disabled=false;button.textContent='Create account';}
  });
  $('logout-button')?.addEventListener('click', async () => {
    if (document.body.classList.contains('guest')) return showAuthScreen();
    try { await window.SafeNetCloud.beforeSignOut?.(); } catch {}
    const saved = await saveCloudData();
    if (saved === false && !confirm('Your latest changes could not be saved to your account. Sign out anyway? They will be lost on this device.')) return;
    if (client) await client.auth.signOut();
    STORE_KEYS.forEach(k => localStorage.removeItem(k)); // do not leave this account's data in the browser
    currentUser = null;
    window.dispatchEvent(new Event('safenet:signedout'));
    document.getElementById('profile-form')?.reset();
    startGuest(); setMode('login'); loginForm.reset();
  });
  window.addEventListener('storage',()=>{});
  init().catch(e=>showError(e.message));
})();
