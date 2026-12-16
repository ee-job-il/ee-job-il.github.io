import {loadData} from './data-source.js';
import {PUSH_URL} from './push-config.js';
const $ = id => document.getElementById(id);
const status = t => { $('status').textContent = t; };
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if (location.hash.includes('admin')) $('admin-row').hidden = false;

const m = await loadData('meta').catch(() => ({categories: []}));
for (const c of m.categories) {
  const l = document.createElement('label'), i = document.createElement('input');
  i.type = 'checkbox'; i.value = c.id; l.append(i, ' ' + c.label); $('cats').append(l);
}
const checked = id => [...$(id).querySelectorAll('input:checked')].map(i => i.value);
const setChecked = (id, values) => { for (const i of $(id).querySelectorAll('input')) i.checked = values.includes(i.value); };

async function call(path, body) {
  const r = await fetch(PUSH_URL + path, {method: body ? 'POST' : 'GET', headers: body ? {'Content-Type': 'application/json'} : {}, body: body ? JSON.stringify(body) : undefined});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'HTTP ' + r.status), {status: r.status});
  return data;
}
const b64ToBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function registration() { return navigator.serviceWorker.register('sw.js'); }
function showState(on) { $('enable').textContent = on ? '💾 שמירת הבחירה' : '🔔 הפעלת התראות'; $('test').hidden = !on; $('disable').hidden = !on; }

if (!supported) { if (ios && !standalone) $('ios-howto').hidden = false; else $('unsupported').hidden = false; $('form').hidden = true; }
else {
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    try {
      const s = await call('/status', {endpoint: sub.endpoint});
      if (s.subscribed) { setChecked('levels', s.groups); setChecked('cats', s.cats); showState(true); status(s.admin ? 'ההתראות פעילות במכשיר הזה (כולל התראות מנהל).' : 'ההתראות פעילות במכשיר הזה.'); }
    } catch {}
  }
}

$('enable').addEventListener('click', async () => {
  const groups = checked('levels'), cats = checked('cats'), adminPin = $('admin-pin').value.trim();
  if (!groups.length && !adminPin) { status('בחרו לפחות רמת ניסיון אחת.'); return; }
  status('מפעיל…');
  try {
    if (await Notification.requestPermission() !== 'granted') { status('ההתראות לא אושרו. אפשר לאשר אותן בהגדרות הדפדפן או הטלפון ולנסות שוב.'); return; }
    const reg = await registration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const {publicKey} = await call('/vapid');
      sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey)});
    }
    const r = await call('/subscribe', {subscription: sub.toJSON(), groups, cats, ...(adminPin ? {adminPin} : {})});
    showState(true);
    status(r.admin ? 'מעולה! ההתראות פעילות, כולל התראות מנהל.' : 'מעולה! ההתראות פעילות. אפשר ללחוץ על "התראת ניסיון" כדי לבדוק.');
  } catch (e) { status(e.status === 403 ? 'קוד המנהל שגוי.' : 'ההפעלה נכשלה. נסו שוב בעוד דקה.'); }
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
