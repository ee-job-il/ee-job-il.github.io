// eejobil-push: separate from any other worker on the account.
// Stores the devices that asked for job alerts from the site (Web Push subscriptions).
// The scanner (GitHub Actions) reads them with its GitHub identity (github.js) and sends the notifications itself.
// Each device has its own KV key (sub:<id>), so people who subscribe at the same moment never overwrite each other.
// Devices saved in the older single "subs" key are moved over the next time the scanner reads the list.
import {buildPushPayload} from '@block65/webcrypto-web-push';
import {isScanRun} from './github.js';
import {deviceExists, tooManySignups, validSubscription} from './signup.js';
import {flaggedJobs, statsRoute} from './stats.js';
export {Stats} from './stats.js';

const ORIGIN = 'https://ee-job-il.github.io';
const GROUPS = ['student', 'entry', 'oneTwo', 'threePlus', 'all'];
const cors = {'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Vary': 'Origin'};
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', ...cors}});
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function sha256(text) { return b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))); }

async function vapidKeys(env) {
  let keys = await env.SUBS.get('vapid', 'json');
  if (!keys) {
    const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    keys = {publicKey: b64u(new Uint8Array([4, ...fromB64u(jwk.x), ...fromB64u(jwk.y)])), privateKey: jwk.d, subject: 'https://ee-job-il.github.io'};
    await env.SUBS.put('vapid', JSON.stringify(keys));
  }
  return keys;
}
const subKey = id => 'sub:' + id;
const oldSubs = async env => (await env.SUBS.get('subs', 'json')) || {};
const getSub = async (env, id) => (await env.SUBS.get(subKey(id), 'json')) || (await oldSubs(env))[id] || null;
const putSub = (env, id, sub) => env.SUBS.put(subKey(id), JSON.stringify(sub));
async function removeSub(env, id) {
  await env.SUBS.delete(subKey(id));
  const old = await oldSubs(env);
  if (old[id]) { delete old[id]; await env.SUBS.put('subs', JSON.stringify(old)); }
}
async function subIds(env) {
  const ids = [];
  let cursor;
  do {
    const page = await env.SUBS.list({prefix: 'sub:', ...(cursor ? {cursor} : {})});
    ids.push(...page.keys.map(k => k.name.slice(4)));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return ids;
}
async function allSubs(env) {
  const old = await oldSubs(env), ids = await subIds(env), have = new Set(ids), subs = {};
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50), values = await Promise.all(part.map(id => env.SUBS.get(subKey(id), 'json')));
    part.forEach((id, n) => { if (values[n]) subs[id] = values[n]; });
  }
  const moving = Object.keys(old).filter(id => !have.has(id));
  for (const id of moving) { subs[id] = old[id]; await putSub(env, id, old[id]); }
  // The old copy goes only once every device in it is already listed under its own key.
  if (Object.keys(old).length && !moving.length) await env.SUBS.delete('subs');
  return subs;
}
// Attempts counted in memory too: requests sent all at once would each read the stored count before it is updated.
let pinTries = [];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, {headers: cors});
    try {
      if (url.pathname === '/vapid') return json({publicKey: (await vapidKeys(env)).publicKey});

      if (url.pathname === '/subscribe' && request.method === 'POST') {
        const body = await request.json();
        if (!validSubscription(body.subscription)) return json({error: 'bad subscription'}, 400);
        const groups = (body.groups || []).filter(g => GROUPS.includes(g)).slice(0, 5);
        const cats = (body.cats || []).filter(c => typeof c === 'string' && c.length < 80).slice(0, 40);
        const id = await sha256(body.subscription.endpoint), current = await getSub(env, id);
        let admin = !!current?.admin, adminToken;
        // A device that once entered the admin code keeps a token, so it is made admin again if its push address changes.
        const tokens = JSON.parse(await env.SUBS.get('adminTokens') || '[]');
        if (!admin && typeof body.adminToken === 'string' && tokens.includes(await sha256('tok:' + body.adminToken))) admin = true;
        if (body.adminPin) {
          // Guessing protection: after 5 wrong codes in an hour, admin sign-up is locked for that hour.
          pinTries = pinTries.filter(t => Date.now() - t < 3600000);
          if (pinTries.length >= 5) return json({error: 'locked'}, 429);
          const attempt = Date.now(); pinTries.push(attempt);
          const fails = Number(await env.SUBS.get('pinFails')) || 0;
          if (fails >= 5) return json({error: 'locked'}, 429);
          const pin = await sha256('pin:' + body.adminPin), stored = await env.SUBS.get('adminPin');
          if (!stored) await env.SUBS.put('adminPin', pin);
          else if (stored !== pin) { await env.SUBS.put('pinFails', String(fails + 1), {expirationTtl: 3600}); return json({error: 'wrong pin'}, 403); }
          pinTries.splice(pinTries.indexOf(attempt), 1); // a correct code is not a failed attempt
          admin = true;
          adminToken = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
          await env.SUBS.put('adminTokens', JSON.stringify([await sha256('tok:' + adminToken), ...tokens].slice(0, 10)));
        }
        if (!groups.length && !admin) return json({error: 'choose a level'}, 400);
        if (!current) {
          const keys = await vapidKeys(env), limit = await tooManySignups(request, env, keys.privateKey);
          if (limit.blocked) return json({error: 'too many'}, 429);
          if ((await subIds(env)).length >= 5000) return json({error: 'full'}, 503);
          if (!await deviceExists(body.subscription, keys)) return json({error: 'unknown device'}, 400);
          await limit.counted();
        }
        await putSub(env, id, {subscription: {endpoint: body.subscription.endpoint, keys: body.subscription.keys}, groups, cats, admin, at: new Date().toISOString()});
        return json({ok: true, admin, ...(adminToken ? {adminToken} : {})});
      }

      if (url.pathname === '/unsubscribe' && request.method === 'POST') {
        const body = await request.json();
        await removeSub(env, await sha256(String(body.endpoint || '')));
        return json({ok: true});
      }

      if (url.pathname === '/status' && request.method === 'POST') {
        const body = await request.json(), sub = await getSub(env, await sha256(String(body.endpoint || '')));
        return json(sub ? {subscribed: true, groups: sub.groups, cats: sub.cats, admin: sub.admin} : {subscribed: false});
      }

      if (url.pathname === '/test' && request.method === 'POST') {
        const body = await request.json(), sub = await getSub(env, await sha256(String(body.endpoint || '')));
        if (!sub) return json({error: 'not subscribed'}, 404);
        const payload = await buildPushPayload({data: JSON.stringify({title: '🔔 משרה חדשה', body: '\u200fNVIDIA\n\u200fHardware Engineer (התראת ניסיון)', url: ORIGIN + '/'}), options: {ttl: 600, urgency: 'high'}}, sub.subscription, await vapidKeys(env));
        const r = await fetch(sub.subscription.endpoint, payload);
        return json({ok: r.ok, status: r.status});
      }

      // Usage numbers for the admin page.
      const stats = await statsRoute(url.pathname, request, env, {origin: ORIGIN, sha256, allSubs});
      if (stats) return json(...stats);

      // Scanner only.
      if (url.pathname.startsWith('/admin/')) {
        if (!await isScanRun((request.headers.get('Authorization') || '').replace(/^Bearer /, ''))) return json({error: 'unauthorized'}, 401);
        if (url.pathname === '/admin/subs') return json({vapid: await vapidKeys(env), subs: await allSubs(env)});
        if (url.pathname === '/admin/reports') return json(await flaggedJobs(env));
        if (url.pathname === '/admin/remove' && request.method === 'POST') {
          const {ids = []} = await request.json();
          for (const id of ids) await removeSub(env, String(id));
          return json({removed: ids.length});
        }
      }
      return json({error: 'not found'}, 404);
    } catch (e) {
      return json({error: 'server error'}, 500);
    }
  },
};
