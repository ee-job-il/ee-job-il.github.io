// Job alerts from the site itself (Web Push): the Cloudflare Worker keeps the subscribed devices,
// this sends the notifications. Each device chose experience levels and optionally fields.
import {buildPushPayload} from '@block65/webcrypto-web-push';

export const PUSH_URL = process.env.PUSH_URL || 'https://eejobil-push.ahr795613.workers.dev';
const MAX_PER_DEVICE = 8;
// The scan holds no password: GitHub gives each run a short-lived identity token that the worker checks.
async function scanIdentity(env = process.env) {
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL) throw new Error('this run has no GitHub identity (id-token permission)');
  const r = await fetch(env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=eejobil-push', {headers: {'Authorization': 'Bearer ' + env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}, signal: AbortSignal.timeout(20000)});
  if (!r.ok) throw new Error('GitHub identity HTTP ' + r.status);
  return (await r.json()).value;
}

// "Experience required, years not stated" (unspecified) has no box of its own; it goes to "3 years and up".
export function matches(sub, job) {
  const levels = sub.groups || [];
  // A job already announced that only gained a level (onlyLevels) is not news to "all jobs" devices.
  const levelOk = (levels.includes('all') && !job.onlyLevels) || (job.g || []).some(g => levels.includes(g) || (g === 'unspecified' && levels.includes('threePlus')));
  const catOk = !(sub.cats || []).length || (job.cat || []).some(c => sub.cats.includes(c));
  return levelOk && catOk;
}

async function api(path, body) {
  const token = await scanIdentity();
  const r = await fetch(PUSH_URL + path, {method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
    headers: {'Authorization': 'Bearer ' + token, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
  if (!r.ok) throw new Error('push worker HTTP ' + r.status);
  return r.json();
}

export const readReports = () => api('/admin/reports');

// messagesFor(sub) returns the notifications for one device: [{title, body, url}].
// Messages that could not be delivered come back in `undelivered`; pass them as `retry` on the next run.
// Throws if the list of devices can't be read, so the caller keeps everything for the next run.
export async function pushAll(messagesFor, {retry = [], now = Date.now(), timeLimitMs = 180000} = {}) {
  if (!process.env.GITHUB_ACTIONS && !process.env.ACTIONS_ID_TOKEN_REQUEST_URL) return {skipped: 'not a GitHub run', undelivered: retry};
  const {vapid, subs} = await api('/admin/subs');
  const started = Date.now(), dead = [], undelivered = [];
  let sent = 0, failed = 0;
  const waiting = new Map();
  for (const r of retry) if (now - r.at < RETRY_FOR_MS && subs?.[r.id]) (waiting.get(r.id) || waiting.set(r.id, []).get(r.id)).push(r);
  const queue = Object.entries(subs || {}).map(([id, sub]) => ({id, sub, list: [...(waiting.get(id) || []), ...messagesFor(sub).map(m => ({id, m, at: now}))]})).filter(d => d.list.length);
  async function worker() {
    for (let d; (d = queue.shift());) {
      for (const item of d.list) {
        // Many slow devices must not hold up the scan itself; what is left goes out on the next run.
        if (Date.now() - started > timeLimitMs) { undelivered.push(item); continue; }
        try {
          const payload = await buildPushPayload({data: JSON.stringify(item.m), options: {ttl: 6 * 3600, urgency: 'high'}}, d.sub.subscription, vapid);
          const r = await fetch(d.sub.subscription.endpoint, {...payload, signal: AbortSignal.timeout(15000)});
          await r.body?.cancel();
          if (r.status === 404 || r.status === 410) { dead.push(d.id); break; }
          if (r.ok) sent++;
          else { failed++; if (r.status === 429 || r.status >= 500) undelivered.push(item); }
        } catch (e) { failed++; if (['TimeoutError', 'TypeError', 'AbortError'].includes(e?.name)) undelivered.push(item); }
      }
    }
  }
  await Promise.all(Array.from({length: 10}, worker));
  if (dead.length) await api('/admin/remove', {ids: dead}).catch(() => {});
  return {devices: Object.keys(subs || {}).length, sent, failed, removed: dead.length, undelivered};
}
const RETRY_FOR_MS = 6 * 3600000;

// Jobs waiting for an alert: job id -> the levels that are news, or null when the whole job is.
// `before` is the stored job from the previous run with its levels (g) and whether it was on the site (listed).
export function newsFor(job, before) {
  if (!before || !before.listed) return null;
  const audience = g => g === 'unspecified' ? 'threePlus' : g, had = (before.g || []).map(audience);
  const gained = (job.g || []).filter(g => !had.includes(audience(g)) && !['unknown', 'blocked'].includes(g));
  return gained.length ? gained : undefined;
}
export const readPending = saved => new Map((Array.isArray(saved) ? saved : []).map(x => typeof x === 'string' ? [x, null] : [x.id, x.g || null]));
export const savePending = pending => [...pending].map(([id, g]) => g ? {id, g} : id);

// One job on the phone: "new job", then the company, then the role. The invisible right-to-left mark
// keeps lines in English on the same side as the Hebrew ones.
const NEW_JOB_TITLE = '🔔 משרה חדשה', RTL = '\u200f';
const jobBody = (company, role) => `${RTL}${String(company).slice(0, 200)}\n${RTL}${String(role).slice(0, 300)}`;
export function jobMessages(sub, jobs, companyName, siteUrl = 'https://ee-job-il.github.io/') {
  const list = jobs.filter(j => matches(sub, j));
  if (list.length > MAX_PER_DEVICE) return [{title: `🔔 ${list.length} משרות חדשות`, body: list.slice(0, 6).map(j => `• ${j.t} · ${companyName(j.c)}`).join('\n'), url: siteUrl}];
  return list.map(j => ({title: NEW_JOB_TITLE, body: jobBody(companyName(j.c), j.t), url: j.u}));
}
