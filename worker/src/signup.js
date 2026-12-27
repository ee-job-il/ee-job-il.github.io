// Protects the sign-up to alerts from made-up devices, with nothing extra to fill in: a new device must have
// an address at a real push service, and that service must accept a first (welcome) notification for it.
import {buildPushPayload} from '@block65/webcrypto-web-push';

// Chrome, Edge, Samsung and Android · Firefox · Safari and iPhone · Windows.
const PUSH_SERVICES = /^(?:fcm\.googleapis\.com|android\.googleapis\.com|[\w.-]+\.push\.services\.mozilla\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
const size = s => { try { return atob(s.replace(/-/g, '+').replace(/_/g, '/')).length; } catch { return 0; } };
export function validSubscription(s) {
  try {
    const url = new URL(s.endpoint);
    return url.protocol === 'https:' && !url.port && !url.username && PUSH_SERVICES.test(url.hostname) && s.endpoint.length < 1000 && size(s.keys.p256dh) === 65 && size(s.keys.auth) === 16;
  } catch { return false; }
}

const WELCOME = {title: '🔔 ההתראות הופעלו', body: '\u200fמשרות חדשות שמתאימות לבחירה שלך יגיעו לכאן.', url: 'https://ee-job-il.github.io/'};
// False only when the push service says there is no such device; a push service that is down does not block a sign-up.
export async function deviceExists(subscription, vapid) {
  let payload;
  try { payload = await buildPushPayload({data: JSON.stringify(WELCOME), options: {ttl: 600, urgency: 'high'}}, subscription, vapid); }
  catch { return false; }
  try {
    const r = await fetch(subscription.endpoint, {...payload, redirect: 'manual', signal: AbortSignal.timeout(10000)});
    await r.body?.cancel();
    return r.ok || r.status === 429 || r.status >= 500;
  } catch { return true; }
}

const NEW_PER_DAY = 30;
// New devices from one internet connection: a few a minute and 30 a day. Only a keyed hash of the address is kept, for one day.
async function connectionKey(request, secret, now) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const network = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(new Date(now).toISOString().slice(0, 10) + '|' + network));
  return 'new:' + [...new Uint8Array(mac).slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function tooManySignups(request, env, secret, now = Date.now()) {
  const key = await connectionKey(request, secret, now);
  if (env.SIGNUPS && !(await env.SIGNUPS.limit({key})).success) return {blocked: true};
  const count = Number(await env.SUBS.get(key)) || 0;
  return {blocked: count >= NEW_PER_DAY, counted: () => env.SUBS.put(key, String(count + 1), {expirationTtl: 86400})};
}
