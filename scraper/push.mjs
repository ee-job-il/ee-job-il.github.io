// Job alerts from the site itself (Web Push): the Cloudflare Worker keeps the subscribed devices,
// this sends the notifications. Each device chose experience levels and optionally fields.
import {createHash} from 'node:crypto';
import {buildPushPayload} from '@block65/webcrypto-web-push';

export const PUSH_URL = process.env.PUSH_URL || 'https://eejobil-push.ahr795613.workers.dev';
const MAX_PER_DEVICE = 8;
export const sendToken = cfToken => createHash('sha256').update('eejobil-push:' + cfToken).digest('base64url');

export function matches(sub, job) {
  const levels = sub.groups || [];
  const levelOk = levels.includes('all') || (job.g || []).some(g => levels.includes(g));
  const catOk = !(sub.cats || []).length || (job.cat || []).some(c => sub.cats.includes(c));
  return levelOk && catOk;
}

async function api(path, token, body) {
  const r = await fetch(PUSH_URL + path, {method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
    headers: {'Authorization': 'Bearer ' + token, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
  if (!r.ok) throw new Error('push worker HTTP ' + r.status);
  return r.json();
}

// messagesFor(sub) returns the notifications for one device: [{title, body, url}]
export async function pushAll(cfToken, messagesFor) {
  if (!cfToken) return {skipped: 'no token'};
  const token = sendToken(cfToken);
  const {vapid, subs} = await api('/admin/subs', token);
  let sent = 0, failed = 0;
  const dead = [];
  for (const [id, sub] of Object.entries(subs || {})) {
    for (const m of messagesFor(sub)) {
      try {
        const payload = await buildPushPayload({data: JSON.stringify(m), options: {ttl: 6 * 3600, urgency: 'high'}}, sub.subscription, vapid);
        const r = await fetch(sub.subscription.endpoint, {...payload, signal: AbortSignal.timeout(15000)});
        await r.body?.cancel();
        if (r.status === 404 || r.status === 410) { dead.push(id); break; }
        r.ok ? sent++ : failed++;
      } catch { failed++; }
    }
  }
  if (dead.length) await api('/admin/remove', token, {ids: dead}).catch(() => {});
  return {devices: Object.keys(subs || {}).length, sent, failed, removed: dead.length};
}

export function jobMessages(sub, jobs, companyName, siteUrl = 'https://ee-job-il.github.io/') {
  const list = jobs.filter(j => matches(sub, j));
  if (list.length > MAX_PER_DEVICE) return [{title: `${list.length} משרות חדשות`, body: list.slice(0, 6).map(j => `• ${j.t} · ${companyName(j.c)}`).join('\n'), url: siteUrl}];
  return list.map(j => ({title: String(companyName(j.c)).slice(0, 200), body: String(j.t).slice(0, 300), url: j.u}));
}
