// eejobil-push: separate from any other worker on the account.
// Stores the devices that asked for job alerts from the site (Web Push subscriptions).
// The scanner (GitHub Actions) reads them with SEND_TOKEN and sends the notifications itself.
// Free Cloudflare Workers plan: one KV key holds all subscriptions, written only when someone subscribes.
import {buildPushPayload} from '@block65/webcrypto-web-push';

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
const loadSubs = async env => (await env.SUBS.get('subs', 'json')) || {};
const saveSubs = (env, subs) => env.SUBS.put('subs', JSON.stringify(subs));

function validSubscription(s) {
  try { return s && new URL(s.endpoint).protocol === 'https:' && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string' && s.endpoint.length < 1000; }
  catch { return false; }
}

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
        const subs = await loadSubs(env), id = await sha256(body.subscription.endpoint);
        let admin = !!subs[id]?.admin, adminToken;
        // A device that once entered the admin code keeps a token, so it is made admin again if its push address changes.
        const tokens = JSON.parse(await env.SUBS.get('adminTokens') || '[]');
        if (!admin && typeof body.adminToken === 'string' && tokens.includes(await sha256('tok:' + body.adminToken))) admin = true;
        if (body.adminPin) {
          // Guessing protection: after 5 wrong codes in an hour, admin sign-up is locked for that hour.
          const fails = Number(await env.SUBS.get('pinFails')) || 0;
          if (fails >= 5) return json({error: 'locked'}, 429);
          const pin = await sha256('pin:' + body.adminPin), stored = await env.SUBS.get('adminPin');
          if (!stored) await env.SUBS.put('adminPin', pin);
          else if (stored !== pin) { await env.SUBS.put('pinFails', String(fails + 1), {expirationTtl: 3600}); return json({error: 'wrong pin'}, 403); }
          admin = true;
          adminToken = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
          await env.SUBS.put('adminTokens', JSON.stringify([await sha256('tok:' + adminToken), ...tokens].slice(0, 10)));
        }
        if (!groups.length && !admin) return json({error: 'choose a level'}, 400);
        if (!subs[id] && Object.keys(subs).length >= 5000) return json({error: 'full'}, 503);
        subs[id] = {subscription: {endpoint: body.subscription.endpoint, keys: body.subscription.keys}, groups, cats, admin, at: new Date().toISOString()};
        await saveSubs(env, subs);
        return json({ok: true, admin, ...(adminToken ? {adminToken} : {})});
      }

      if (url.pathname === '/unsubscribe' && request.method === 'POST') {
        const body = await request.json(), subs = await loadSubs(env), id = await sha256(String(body.endpoint || ''));
        if (subs[id]) { delete subs[id]; await saveSubs(env, subs); }
        return json({ok: true});
      }

      if (url.pathname === '/status' && request.method === 'POST') {
        const body = await request.json(), sub = (await loadSubs(env))[await sha256(String(body.endpoint || ''))];
        return json(sub ? {subscribed: true, groups: sub.groups, cats: sub.cats, admin: sub.admin} : {subscribed: false});
      }

      if (url.pathname === '/test' && request.method === 'POST') {
        const body = await request.json(), sub = (await loadSubs(env))[await sha256(String(body.endpoint || ''))];
        if (!sub) return json({error: 'not subscribed'}, 404);
        const payload = await buildPushPayload({data: JSON.stringify({title: 'NVIDIA', body: 'Hardware Engineer (התראת ניסיון)', url: ORIGIN + '/'}), options: {ttl: 600, urgency: 'high'}}, sub.subscription, await vapidKeys(env));
        const r = await fetch(sub.subscription.endpoint, payload);
        return json({ok: r.ok, status: r.status});
      }

      // Scanner only.
      if (url.pathname.startsWith('/admin/')) {
        if (request.headers.get('Authorization') !== 'Bearer ' + env.SEND_TOKEN || !env.SEND_TOKEN) return json({error: 'unauthorized'}, 401);
        if (url.pathname === '/admin/subs') return json({vapid: await vapidKeys(env), subs: await loadSubs(env)});
        if (url.pathname === '/admin/remove' && request.method === 'POST') {
          const {ids = []} = await request.json(), subs = await loadSubs(env);
          let n = 0; for (const id of ids) if (subs[id]) { delete subs[id]; n++; }
          if (n) await saveSubs(env, subs);
          return json({removed: n});
        }
      }
      return json({error: 'not found'}, 404);
    } catch (e) {
      return json({error: 'server error'}, 500);
    }
  },
};
