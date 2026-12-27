import {PUSH_URL} from './push-config.js';
// Only on the device where the admin code was entered: a badge in the menu that links to the alert log,
// and a check on every visit that this device still gets the admin alerts (re-registering it if needed).
let link;
export function addAdminLink() {
  const nav = document.querySelector('header.top nav');
  if (!nav || link || localStorage.getItem('isAdmin') !== '1') return;
  link = document.createElement('a');
  link.href = 'admin.html'; link.className = 'admin-link'; link.textContent = '🛡️ מנהל · נתונים ותקלות';
  if (location.pathname.endsWith('/admin.html')) link.setAttribute('aria-current', 'page');
  nav.append(link);
}
function setState(ok) {
  if (!link) return;
  link.classList.toggle('ok', ok); link.classList.toggle('off', !ok);
  link.textContent = ok ? '🛡️ מנהל ✓ · נתונים ותקלות' : '⚠️ מנהל: התראות כבויות';
  link.title = ok ? 'המכשיר הזה מקבל התראות מנהל' : 'המכשיר הזה לא מקבל כרגע התראות מנהל. לחצו להפעלה מחדש.';
  if (!ok) link.href = 'alerts.html#admin';
}
async function call(path, body) {
  const r = await fetch(PUSH_URL + path, {method: body ? 'POST' : 'GET', headers: body ? {'Content-Type': 'application/json'} : {}, body: body ? JSON.stringify(body) : undefined});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const b64ToBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
export async function checkAdmin() {
  if (!link || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    let sub = await reg.pushManager.getSubscription();
    if (!sub && Notification.permission === 'granted' && localStorage.getItem('adminToken')) {
      const {publicKey} = await call('/vapid');
      sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey)});
    }
    if (!sub) return setState(false);
    let s = await call('/status', {endpoint: sub.endpoint});
    const token = localStorage.getItem('adminToken');
    if (!(s.subscribed && s.admin) && token) {
      const choice = JSON.parse(localStorage.getItem('alertChoice') || '{}');
      s = await call('/subscribe', {subscription: sub.toJSON(), groups: s.groups || choice.groups || [], cats: s.cats || choice.cats || [], adminToken: token});
    }
    setState(!!s.admin);
  } catch {}
}
export function rememberAdmin() { localStorage.setItem('isAdmin', '1'); addAdminLink(); checkAdmin(); }
export function markAdmin() { localStorage.setItem('isAdmin', '1'); addAdminLink(); setState(true); }
addAdminLink();
checkAdmin();
