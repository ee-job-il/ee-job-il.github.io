import {markAdmin} from './admin-nav.js';
import {loadData} from './data-source.js';
import {PUSH_URL} from './push-config.js';
const $ = id => document.getElementById(id);
const status = t => { $('status').textContent = t; };
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/.test(navigator.userAgent);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// The admin field is hidden: it opens with #admin in the address, or 5 quick taps on the page title.
const showAdmin = () => { $('admin-row').hidden = false; $('admin-row').open = true; };
if (location.hash.includes('admin')) showAdmin();
let taps = 0, tapTimer;
document.querySelector('h1').addEventListener('click', () => { clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 3000); if (++taps >= 5) showAdmin(); });

const m = await loadData('meta').catch(() => ({categories: []}));
for (const c of m.categories) {
  const l = document.createElement('label'), i = document.createElement('input');
  i.type = 'checkbox'; i.value = c.id; l.append(i, ' ' + c.label); $('cats').append(l);
}
// The 20 fields stay folded; the line shows what is chosen.
const catSummary = () => { const n = $('cats').querySelectorAll('input:checked').length; $('catsum').textContent = `בחירת תחומים · כרגע: ${n ? n + ' תחומים נבחרו' : 'כל התחומים'}`; };
$('cats').addEventListener('change', catSummary);
const checked = id => [...$(id).querySelectorAll('input:checked')].map(i => i.value);
const setChecked = (id, values) => { for (const i of $(id).querySelectorAll('input')) i.checked = values.includes(i.value); catSummary(); };

async function call(path, body) {
  const r = await fetch(PUSH_URL + path, {method: body ? 'POST' : 'GET', headers: body ? {'Content-Type': 'application/json'} : {}, body: body ? JSON.stringify(body) : undefined});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'HTTP ' + r.status), {status: r.status});
  return data;
}
const b64ToBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function registration() { return navigator.serviceWorker.register('sw.js'); }
function showState(on) { $('enable').textContent = on ? '💾 שמירת הבחירה' : '🔔 הפעלת התראות'; $('test').hidden = !on; $('disable').hidden = !on;
  // Chrome on Android shows alerts without a banner until the person allows it; a site can't turn it on.
  $('android-banner').hidden = !(on && android); }

let subscribed = false;
if (!supported) { if (ios && !standalone) $('ios-howto').hidden = false; else $('unsupported').hidden = false; $('form').hidden = true; }
else {
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    // What this device chose last time, in case the alerts server can't be reached right now.
    try { const c = JSON.parse(localStorage.getItem('alertChoice')); if (c) { setChecked('levels', c.groups || []); setChecked('cats', c.cats || []); } } catch {}
    try {
      const s = await call('/status', {endpoint: sub.endpoint});
      if (s.subscribed) { subscribed = true; if (s.admin) markAdmin(); setChecked('levels', s.groups); setChecked('cats', s.cats); showState(true); status(s.admin ? 'ההתראות פעילות במכשיר הזה (כולל התראות מנהל).' : 'ההתראות פעילות במכשיר הזה.'); }
    } catch {}
  }
}

// Coming from the first-visit question: the level chosen there is already ticked.
// A device that already gets alerts keeps the choice saved for it.
const LEVELS = [...$('levels').querySelectorAll('input')].map(i => i.value);
const wanted = (new URLSearchParams(location.hash.slice(1)).get('levels') || '').split(',').filter(v => LEVELS.includes(v));
if (wanted.length && !subscribed) { setChecked('levels', wanted); $('enable').scrollIntoView({block: 'center'}); $('enable').classList.add('pulse'); }

$('enable').addEventListener('click', async () => {
  const groups = checked('levels'), cats = checked('cats'), adminPin = $('admin-pin').value.trim();
  if (!groups.length && !adminPin) { status('בחרו לפחות רמת ניסיון אחת.'); return; }
  status('מפעיל…');
  try {
    if (await Notification.requestPermission() !== 'granted') { status('ההתראות לא אושרו. אפשר לאשר אותן בהגדרות הדפדפן או הטלפון ולנסות שוב.'); return; }
    const reg = await registration();
    let sub = await reg.pushManager.getSubscription();
    const fresh = async () => { const {publicKey} = await call('/vapid'); return reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey)}); };
    sub ||= await fresh();
    const adminToken = localStorage.getItem('adminToken') || undefined;
    const subscribe = () => call('/subscribe', {subscription: sub.toJSON(), groups, cats, ...(adminPin ? {adminPin} : {adminToken})});
    const r = await subscribe().catch(async e => {
      // The browser kept an address that its push service no longer knows: get a new one and try once more.
      if (e.message !== 'unknown device') throw e;
      await sub.unsubscribe(); sub = await fresh(); return subscribe();
    });
    if (r.adminToken) localStorage.setItem('adminToken', r.adminToken);
    localStorage.setItem('alertChoice', JSON.stringify({groups, cats}));
    if (r.admin) markAdmin();
    showState(true); localStorage.setItem('alertsOn', '1'); localStorage.removeItem('wantAlerts');
    status(r.admin ? 'מעולה! ההתראות פעילות, כולל התראות מנהל.' : 'מעולה! ההתראות פעילות. אפשר ללחוץ על "התראת ניסיון" כדי לבדוק.');
  } catch (e) { status(e.status === 403 ? 'קוד המנהל שגוי.' : e.status === 429 ? (adminPin ? 'יותר מדי ניסיונות שגויים. נסו שוב בעוד שעה.' : 'יותר מדי הרשמות מאותו חיבור לאינטרנט. נסו שוב מאוחר יותר.') : 'ההפעלה נכשלה. נסו שוב בעוד דקה.'); }
});
$('test').addEventListener('click', async () => {
  status('שולח…');
  try { const sub = await (await registration()).pushManager.getSubscription(); const r = await call('/test', {endpoint: sub.endpoint}); status(r.ok ? 'נשלחה התראת ניסיון. היא אמורה להופיע תוך כמה שניות.' : 'שירות ההתראות לא קיבל את ההודעה. נסו לבטל ולהפעיל מחדש.'); }
  catch { status('השליחה נכשלה. נסו שוב בעוד דקה.'); }
});
$('disable').addEventListener('click', async () => {
  try { const sub = await (await registration()).pushManager.getSubscription(); if (sub) { await call('/unsubscribe', {endpoint: sub.endpoint}).catch(() => {}); await sub.unsubscribe(); } showState(false); status('ההתראות בוטלו במכשיר הזה.'); }
  catch { status('הביטול נכשל. נסו שוב.'); }
});
