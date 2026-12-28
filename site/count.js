import {PUSH_URL} from './push-config.js';
// Counts visitors for the admin page. The browser keeps a random number, so coming back is not counted as a new visitor.
// Nothing about the person is sent: only that number, the level chosen, phone or computer, and which kind of site led here. The server adds the country.
// The admin's own devices and automatic browsers are not counted.
const store = {get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }};
const counts = () => !navigator.webdriver && store.get('isAdmin') !== '1';
const send = (path, body) => fetch(PUSH_URL + path, {method: 'POST', keepalive: true, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}).then(r => r.ok);
function visitorId() {
  let id = store.get('visitor');
  if (!id) { id = crypto.randomUUID(); store.set('visitor', id); if (store.get('visitor') !== id) return null; } // storage is off: would be new every time
  return id;
}
// Read when the page opens, before the list rewrites the address.
const source = (() => {
  if (/[#&](j|job)=/.test(location.hash)) return 'shared-job';
  if (new URLSearchParams(location.search).get('s') === '1') return 'shared-site';
  let host = ''; try { host = new URL(document.referrer).hostname; } catch {}
  if (!host || host === location.hostname) return 'direct';
  for (const [name, test] of [['google', /(^|\.)google\./], ['linkedin', /linkedin|lnkd\.in/], ['facebook', /facebook|instagram|fb\./], ['whatsapp', /whatsapp|wa\.me/], ['telegram', /telegram|t\.me$/]]) if (test.test(host)) return name;
  return 'other';
})();
const kind = matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'app' : matchMedia('(pointer:coarse)').matches ? 'phone' : 'computer';

// A robot can open the page and wait, so a visit counts only after a real touch, key, mouse move or scroll.
let human = false;
const ACTIONS = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'];
function acted(e) {
  if (!e.isTrusted) return;
  human = true;
  for (const a of ACTIONS) removeEventListener(a, acted, true);
  countVisit();
}
for (const a of ACTIONS) addEventListener(a, acted, {capture: true, passive: true});
let timer;
// Once a day, and again when the level changes. Only after the page was really on screen for 3 seconds.
export function countVisit() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!human || !counts() || document.visibilityState !== 'visible') return;
    const level = new URLSearchParams(store.get('filters') || '').get('exp') || '';
    const mark = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Jerusalem'}) + ' ' + level;
    const v = store.get('counted') !== mark && visitorId();
    if (v && await send('/visit', {v, level, kind, source, human}).catch(() => false)) store.set('counted', mark);
  }, 3000);
}
export function countOpen(job) {
  const v = counts() && visitorId();
  // Someone who opens a job within the first seconds is a visitor already.
  if (v) send('/visit', {v, level: '', kind, source, human: true}).then(() => send('/open', {v, job})).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') countVisit(); });
countVisit();
