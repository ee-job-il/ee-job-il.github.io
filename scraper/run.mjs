// Scan every employer source once, merge with the previous state and write
// the public data files for the static site.
//
// Usage: node scraper/run.mjs [--state <dir>] [--site <dir>] [--only id1,id2] [--budget-min 9]
//
// Rules kept from the original project:
//  * the employer's own careers page is the source of truth;
//  * a failed or partial scan never deletes jobs; only a complete scan marks
//    a job as "missing", and a job not observed for 14 days leaves the board;
//  * official publication date, first-seen date and last-seen date are kept apart;
//  * experience is classified conservatively, with the evidence shown.
import {mkdirSync, readFileSync, writeFileSync, existsSync, renameSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {sources, scanSource} from './lib/sources.mjs';
import {withCollectionBudget} from './lib/collection-budget.mjs';
import {jobExcerpt, classify, experienceGroups, experienceLabel} from './lib/matching.mjs';
import {preservePublication, publicationTime} from './lib/job-dates.mjs';
import {collectionPolicy, deferredCollection, failureKind} from './lib/source-policy.mjs';
import {locationWithCity, englishLocation} from './lib/city.mjs';
import {markDuplicates} from './lib/job-tools.mjs';
import {categories} from './lib/categories.mjs';
import {quietNow} from './notify.mjs';
import {pushAll, jobMessages, matches, newsFor, readReports, readPending, savePending} from './push.mjs';
import {collectorSignature, boardWasKnown, newlyOpened, reopenedJobs, oldDate} from './lib/opened.mjs';
import {openReports, reportsForAdmin} from './lib/reports.mjs';
import {workdayGraduateIds} from './lib/workday-graduate.mjs';
import {isWorkday} from './lib/workday.mjs';
import {runWorkdayLane, workdayOrder, workdayRetryAt} from './lib/workday-lane.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const STATE_DIR = resolve(args.state || 'state');
const SITE_DIR = resolve(args.site || 'site');
const ONLY = typeof args.only === 'string' ? new Set(args.only.split(',')) : null;
const RUN_BUDGET_MS = Number(args['budget-min'] || 9) * 60000;
const CONCURRENCY = Number(args.concurrency || 6);
const DAY = 86400000;
const now = Date.now();
const nowIso = new Date(now).toISOString();

function readJSON(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}
function writeJSON(path, value, pretty = false) {
  mkdirSync(join(path, '..'), {recursive: true});
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(value, null, pretty ? 1 : 0));
  renameSync(tmp, path); // atomic replace: a crash never leaves a half-written file
}
function safeUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}
const clip = (s, n) => (typeof s === 'string' ? s.slice(0, n) : s ?? null);

// ---------- previous state ----------
const prevJobs = new Map((readJSON(join(STATE_DIR, 'jobs.json'), []) || []).map(j => [j.id, j]));
const prevSources = readJSON(join(STATE_DIR, 'sources.json'), {}) || {};
// first-seen dates carried over from the previous site, so old jobs are not shown as new
const seedFirstSeen = readJSON(new URL('./data/seed-first-seen.json', import.meta.url), {}) || {};

// ---------- choose what to scan ----------
const queue = sources
  .filter(s => !s.linkOnly && (!ONLY || ONLY.has(s.id)))
  // the least recently checked first, so a time-limited run is fair to everyone
  .sort((a, b) => (Date.parse(prevSources[a.id]?.checkedAt || 0) || 0) - (Date.parse(prevSources[b.id]?.checkedAt || 0) || 0));

const results = new Map();
const levelUpdates = new Map(); // employer level tags read outside a full scan
const QUICK_CHECK = new Set(['nvidia']);
async function newestEightfold(source) {
  const c = source.resolved;
  if (c?.kind !== 'eightfold') return null;
  try {
    const r = await fetch(c.host + '/api/pcsx/search?domain=' + c.domain + '&query=&location=Israel&start=0&sort_by=timestamp', {headers: {'User-Agent': 'EEJobsIL job index (+links to employer career sites)'}, signal: AbortSignal.timeout(20000)});
    if (!r.ok) return null;
    const ids = (await r.json())?.data?.positions?.map(p => String(p.id));
    return Array.isArray(ids) && ids.length ? ids : null;
  } catch { return null; }
}
function configSig(source) {
  return createHash('sha1').update(JSON.stringify([source.type, source.url, source.resolved || null])).digest('hex').slice(0, 12);
}
const COLLECTOR_SIG = collectorSignature();
const started = Date.now();
let cursor = 0;
async function scanNow(source, quickSeen = null) {
  const existingJobs = [...prevJobs.values()].filter(j => j.sourceId === source.id);
  const t0 = Date.now();
  let result;
  try {
    result = await withCollectionBudget(() => scanSource({...source, existingJobs, workdayHint: prevSources[source.id]?.workdayHint}), 150000);
    if (quickSeen) result.quickSeen = quickSeen;
  } catch (e) {
    result = {sourceId: source.id, state: 'error', message: String(e?.message || e), jobs: [], complete: false};
  }
  result.durationMs = Date.now() - t0;
  results.set(source.id, result);
  process.stdout.write(`${source.id.padEnd(22)} ${String(result.state).padEnd(8)} ${String(result.jobs?.length ?? '').padStart(4)}  ${(result.message || '').slice(0, 90)}\n`);
  return result;
}
// Workday boards are read one after another, next to the other sites.
const workdayQueue = queue.filter(isWorkday), otherQueue = queue.filter(s => !isWorkday(s));
async function workdayLane() {
  // A board whose connection settings changed is due right away.
  const previous = Object.fromEntries(workdayQueue.map(s => [s.id, prevSources[s.id]?.configSig === configSig(s) ? prevSources[s.id] : {}]));
  const openJobs = id => [...prevJobs.values()].some(j => j.sourceId === id && j.status === 'open');
  await runWorkdayLane(workdayOrder(workdayQueue, previous, openJobs, now), s => scanNow(s), {stop: () => Date.now() - started > RUN_BUDGET_MS});
  for (const s of workdayQueue) if (!results.has(s.id)) results.set(s.id, {sourceId: s.id, state: 'deferred', message: 'ממתין לתורו: מערכת Workday מגבילה את קצב הבדיקות.'});
}
async function worker() {
  while (cursor < otherQueue.length) {
    const source = otherQueue[cursor++];
    const previous = prevSources[source.id] || {};
    // A source whose connection settings changed since its last failure is tried right away, not after the backoff.
    const deferred = previous.configSig === configSig(source) ? deferredCollection(source.id, previous, now) : null;
    if (deferred) { results.set(source.id, deferred); continue; }
    const gapMin = scanGapMin(source);
    let quickSeen = null;
    // The hourly gap is for successful visits; after a refusal Qualcomm waits only until its retry time, checked above.
    const retryDue = source.id === 'qualcomm' && previous.state === 'error';
    if (gapMin && !retryDue && now - (Date.parse(previous.checkedAt || 0) || 0) < gapMin * 60000) {
      // Between full scans, an Eightfold board is checked with a single request for its newest postings;
      // only an unknown posting there triggers a full scan now.
      // Microsoft's board answers 429 to a request every 5 minutes, so only NVIDIA gets the quick check.
      quickSeen = QUICK_CHECK.has(source.id) && previous.state === 'ok' ? await newestEightfold(source) : null;
      const known = new Set(previous.quickSeen || []);
      // NVIDIA's graduate tag sits on Workday, which often answers 429. Jobs whose tag could not be read yet
      // get a retry of just that lookup about every 30 minutes (it answers 429 to more), instead of waiting for the next full scan.
      const unchecked = [...prevJobs.values()].filter(j => j.sourceId === source.id && j.status === 'open' && j.requisitionId && !j.levelChecked);
      if (unchecked.length && source.resolved?.kind === 'eightfold' && Math.floor(now / 600000) % 3 === 0) {
        const ids = await workdayGraduateIds(source);
        if (ids) for (const j of unchecked) levelUpdates.set(j.id, {careerLevel: ids.has(j.requisitionId) ? 'graduate' : null, levelChecked: true});
      }
      if (!quickSeen || quickSeen.every(id => known.has(id) || prevJobs.has(source.id + ':' + id))) {
        results.set(source.id, {sourceId: source.id, state: 'deferred', message: 'נבדק בתדירות נמוכה יותר כדי לא להעמיס על האתר.', ...(quickSeen ? {quickSeen} : {})});
        continue;
      }
    }
    if (Date.now() - started > RUN_BUDGET_MS) {
      results.set(source.id, {sourceId: source.id, state: 'skipped', message: 'לא נסרק בריצה זו בגלל מגבלת זמן; ייסרק בריצה הבאה.'});
      continue;
    }
    await scanNow(source, quickSeen);
  }
}
await Promise.all([workdayLane(), ...Array.from({length: CONCURRENCY}, worker)]);

// ---------- merge ----------
// When several unrelated sites that worked last time refuse us (403/captcha) in the same run, the block is on
// this run's GitHub server address, not on us at each site. Those sites are simply tried again on a later run.
const runnerBlocked = new Set([...results].filter(([id, r]) => r.state === 'error' && failureKind(r.message) === 'access'
  && ['ok', 'partial'].includes(prevSources[id]?.state)).map(([id]) => id));
if (runnerBlocked.size < 4) runnerBlocked.clear();
else console.log('runner-wide access block', [...runnerBlocked].join(','));
const jobs = new Map(prevJobs);
for (const [id, u] of levelUpdates) if (jobs.has(id)) jobs.set(id, {...jobs.get(id), ...u});
const sourceState = {...prevSources};
for (const source of sources) {
  const r = results.get(source.id);
  const prev = prevSources[source.id] || {};
  if (!r) continue;
  if (r.state === 'deferred' || r.state === 'skipped') {
    sourceState[source.id] = {...prev, lastAttempt: r.state, lastAttemptMessage: r.message, ...(r.quickSeen ? {quickSeen: r.quickSeen} : {})};
    continue;
  }
  const ok = r.state === 'ok' || r.state === 'partial';
  const policy = collectionPolicy(r, prev, now);
  if (runnerBlocked.has(source.id)) policy.nextRetryAt = new Date(now + 20 * 60000).toISOString();
  // These refusals are short and usually caused by other visitors on the shared GitHub addresses, so half an hour is
  // enough (longer when the site asks for it). The lane keeps the total number of requests lower than before.
  // Qualcomm answers about half of our visits.
  if (r.state === 'error' && policy.failureKind === 'rate_limit' && (isWorkday(source) || source.id === 'qualcomm')) policy.nextRetryAt = workdayRetryAt(r, now);
  sourceState[source.id] = {
    ...prev, ...policy,
    state: r.state,
    message: clip(r.message, 400),
    checkedAt: nowIso,
    lastSuccessAt: ok ? nowIso : prev.lastSuccessAt || null,
    lastCompleteAt: r.state === 'ok' ? nowIso : prev.lastCompleteAt || null,
    found: ok ? (r.jobs || []).length : prev.found ?? null,
    durationMs: r.durationMs,
    lastAttempt: 'scanned',
    configSig: configSig(source),
    ...(ok ? {collectorSig: COLLECTOR_SIG} : {}),
    ...(r.quickSeen ? {quickSeen: r.quickSeen} : {}),
    ...(isWorkday(source) && ok ? {workdayHint: r.workdayHint || null, pendingDetails: !!r.pendingDetails} : {}),
  };
  if (!ok) continue; // errors never touch stored jobs

  const seen = new Set(), arrivals = [];
  const stored = [...prevJobs.values()].filter(job => job.sourceId === source.id);
  const reopenedIds = reopenedJobs({ids: new Set((r.jobs || []).map(j => j?.id)), stored, sameCode: prev.collectorSig === COLLECTOR_SIG && prev.configSig === configSig(source), now});
  for (const raw of r.jobs || []) {
    if (!raw || !raw.id || !raw.title) continue;
    const url = safeUrl(raw.url);
    if (!url) continue;
    seen.add(raw.id);
    const before = jobs.get(raw.id) || {};
    // A job that closed and is published again is a new opening: first in the list, with the NEW badge and an alert.
    const reopened = reopenedIds.has(raw.id);
    const merged = preservePublication({
      ...before,
      ...raw,
      url,
      title: clip(String(raw.title).replace(/\\\//g, '/'), 300),
      location: clip(raw.location, 300),
      description: clip(raw.description, 20000),
      requirements: clip(raw.requirements, 8000),
      sourceId: source.id,
      status: 'open',
      missingSince: null,
      missedScans: 0,
      firstSeenAt: reopened ? nowIso : before.firstSeenAt || seedFirstSeen[raw.id] || nowIso,
      ...(reopened ? {reopenedAt: nowIso, openedAt: nowIso, originalFirstSeenAt: before.originalFirstSeenAt || before.firstSeenAt} : {}),
      lastSeenAt: nowIso,
    }, reopened ? {...before, publishedAt: null} : before, nowIso);
    if (!before.id) arrivals.push(merged);
    jobs.set(raw.id, {...merged, ...classify(merged)});
  }
  for (const id of r.seenIds || []) seen.add(id);
  const known = boardWasKnown(prev, COLLECTOR_SIG, configSig(source), now);
  for (const id of newlyOpened({arrivals, stored, seen, known, now})) jobs.set(id, {...jobs.get(id), openedAt: nowIso, firstSeenAt: nowIso});
  // A job still listed on the company board counts as seen, even when its detail page was not re-read this time.
  if (r.state === 'ok' || r.state === 'partial') {
    for (const id of seen) {
      const job = jobs.get(id);
      if (job && job.sourceId === source.id && job.status === 'open') jobs.set(id, {...job, lastSeenAt: nowIso});
    }
  }
  // Only a complete, successful scan may say that a job has disappeared.
  if (r.state === 'ok' && r.complete !== false) {
    const open = [...jobs.values()].filter(job => job.sourceId === source.id && job.status === 'open');
    const gone = open.filter(job => !seen.has(job.id));
    // Some small boards now and then serve a cut-down page (Yael Group, Matrix). When most of a board's
    // jobs vanish at once, they are removed only if the next scans, an hour later, still don't list them.
    const bigDrop = gone.length >= 5 && gone.length > open.length / 2;
    const since = Date.parse(prev.shrinkSince || '') || 0;
    if (bigDrop && (!since || now - since < 3600000)) {
      sourceState[source.id].shrinkSince = prev.shrinkSince || nowIso;
      console.log('big drop held back', source.id, gone.length, 'of', open.length);
    } else {
      sourceState[source.id].shrinkSince = null;
      for (const job of gone) jobs.set(job.id, {...job, status: 'missing', missingSince: nowIso, missedScans: 1});
    }
    // Every full scan that still doesn't list a closed job confirms that it closed.
    for (const job of stored) if (job.status === 'missing' && !seen.has(job.id)) jobs.set(job.id, {...jobs.get(job.id), missedScans: (job.missedScans ?? 3) + 1});
  }
}

// Rafael and IAI do not allow automated collection, and job boards that carry their ads forbid copying them.
// They are not read at all: visitors get a link to the company's own careers page.
for (const s of sources) if (s.linkOnly) sourceState[s.id] = {state: 'link', message: 'החברה לא מאפשרת איסוף אוטומטי. המשרות נמצאות באתר הקריירה שלה, בלחיצה על השם.'};
const linkOnly = new Set(sources.filter(s => s.linkOnly).map(s => s.id));
for (const [id, job] of jobs) if (linkOnly.has(job.sourceId)) jobs.delete(id);

// forget jobs that have been gone for a long time
for (const [id, job] of jobs) {
  const last = Date.parse(job.lastSeenAt || 0) || 0;
  if (now - last > 45 * DAY) jobs.delete(id);
  else if (!sources.some(s => s.id === job.sourceId)) jobs.delete(id);
}

// Every stored job is classified with the current rules, so a rule fix applies at once, also to companies that are blocked right now.
for (const [id, j] of jobs) if (j.title) jobs.set(id, {...j, ...classify(j)});
const all = markDuplicates([...jobs.values()]);
writeJSON(join(STATE_DIR, 'jobs.json'), all);
// ---------- health watch: tell the site owner when a working company stops being scanned ----------
const healthMessages = [];
if (args.notify && !quietNow()) {
  for (const source of sources) {
    const st = sourceState[source.id], prev = prevSources[source.id] || {};
    if (!st || source.aliasOf) continue;
    const r = results.get(source.id);
    const brokenFor = now - (Date.parse(st.incidentStartedAt || '') || now);
    // Workday-style rate limits come and go during the day; only a full day without a scan is worth a message.
    const alertAfter = st.failureKind === 'rate_limit' ? 24 * 3600000 : 2 * 3600000;
    if (st.state === 'error' && st.lastSuccessAt && !st.healthAlertAt && brokenFor > alertAfter && (st.consecutiveFailures || 0) >= 3) {
      healthMessages.push(`⚠️ ${source.name} לא נסרקת מאז ${new Date(st.lastSuccessAt).toLocaleString('he-IL', {timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'})}: ${clip(st.message, 120)}`);
      st.healthAlertAt = nowIso;
    } else if (['ok', 'partial'].includes(st.state) && st.healthAlertAt) {
      healthMessages.push(`✅ ${source.name} חזרה להיסרק`);
      delete st.healthAlertAt;
    }
    // a sudden drop in a complete scan usually means the company changed its site (a partial scan keeps the jobs it missed)
    if (r && r.state === 'ok' && (prev.found || 0) >= 6 && (st.found || 0) < prev.found * 0.4)
      healthMessages.push(`📉 ${source.name}: מספר המשרות ירד מ-${prev.found} ל-${st.found}. ייתכן שהאתר שלהם השתנה.`);
  }
}
writeJSON(join(STATE_DIR, 'sources.json'), sourceState, true);

// ---------- public files ----------
const byId = new Map(sources.map(s => [s.id, s]));
// A job is shown only while it is confirmed on the company's own board:
//  * a complete scan that no longer lists it marks it missing (hidden at once);
//  * for a source with no complete scan in the last day, a partial scan that keeps succeeding without listing it for 12 hours hides it;
//  * if the source cannot be read at all (blocked), its jobs are hidden 2 days after they were last confirmed.
const listed = all.filter(j => {
  if (j.status !== 'open' || j.duplicateOf || j.fit === 'irrelevant') return false;
  const last = Date.parse(j.lastSeenAt || 0) || 0;
  const st = sourceState[j.sourceId] || {};
  // A board that only rate-limits us (HTTP 429, e.g. Workday) keeps its jobs for 4 days, marked as not recently confirmed;
  // any other unreadable source hides them after 2 days.
  if (now - last > (st.failureKind === 'rate_limit' ? 4 : 2) * DAY) return false;
  // Sources with a recent complete scan already mark closed jobs as missing.
  if (now - (Date.parse(st.lastCompleteAt || 0) || 0) <= DAY) return true;
  const sourceOk = Date.parse(st.lastSuccessAt || 0) || 0;
  return sourceOk - last <= 12 * 3600000;
});
const publicJobs = listed.map(j => {
  const s = byId.get(j.sourceId) || {};
  const last = Date.parse(j.lastSeenAt) || now;
  return {
    id: j.id,
    c: j.sourceId,
    t: j.title,
    l: englishLocation(locationWithCity(readableLocation(j.location), j.description)),
    u: j.url,
    p: publicationTime(j.publishedAt) ? j.publishedAt : null,
    pp: j.publicationPrecision || null,
    f: j.firstSeenAt,
    // newly opened on the company's board on this date, although the company dates it earlier
    ...(j.openedAt && oldDate(j.publishedAt, j.publishedAge, Date.parse(j.openedAt)) ? {o: j.openedAt} : {}),
    s: j.lastSeenAt,
    fit: j.fit,
    g: experienceGroups(j),
    y: experienceLabel(j) || null,
    r: j.reason || '',
    e: (j.classificationEvidence || j.evidence || []).slice(0, 3).map(x => clip(x, 300)),
    cat: j.fields || [],
    st: now - last > 12 * 3600000 ? 'stale' : 'fresh',
    d: clip(jobExcerpt(j).replace(/\s+/g, ' ').trim(), 600),
    sector: s.sector || '',
  };
});
// Some boards give the location as structured JSON; show only the place names.
function readableLocation(raw) {
  const text = String(raw || '');
  if (!/^\s*[\[{]/.test(text)) return text;
  try {
    const names = [];
    const walk = v => { if (!v) return; if (Array.isArray(v)) return v.forEach(walk);
      if (typeof v === 'object') { const a = v.address || v;
        const place = [a.addressLocality, a.addressRegion].filter(x => typeof x === 'string' && x && !/^\d/.test(x)).join(', ');
        if (place) names.push(place); else Object.values(v).forEach(x => typeof x === 'object' && walk(x)); } };
    walk(JSON.parse(text));
    return [...new Set(names)].join(' · ') || 'ישראל';
  } catch { return 'ישראל'; }
}
function scanGapMin(source) {
  // Sites that limit automated traffic (Workday) are checked at most once an hour.
  const kind = source.resolved?.kind || source.type;
  // Qualcomm's Eightfold site answers 429 when visited every 30 minutes, so it is checked hourly.
  const slow = isWorkday(source) || source.id === 'qualcomm';
  // Eightfold sites rate-limit frequent visitors, so they are checked every ~30 minutes.
  // Small company websites (not a recruiting platform) block frequent visits, so every ~30 minutes too.
  const FAST = new Set(['greenhouse', 'lever', 'ashby', 'comeet-public', 'comeet', 'smartrecruiters', 'workable', 'phenom', 'breezy', 'apple', 'amazon', 'elbit', 'google', 'microsoft']);
  return slow ? 55 : kind === 'eightfold' ? 25 : FAST.has(kind) || FAST.has(source.id) ? 0 : 25;
}
// Companies with no careers board are not shown at all; they are still checked daily and appear once a board exists.
const publicSources = sources.filter(s => sourceState[s.id]?.state !== 'noboard').map(s => {
  const st = sourceState[s.id] || {};
  return {
    id: s.id, name: s.name, sector: s.sector || '', url: safeUrl(s.url), color: s.color || null,
    // a short rate-limit pause after a recent success is not a broken connection
    ...(st.state === 'error' && ['rate_limit', 'temporary'].includes(st.failureKind) && now - (Date.parse(st.lastSuccessAt || 0) || 0) < 3 * 3600000
      ? {state: 'ok', message: 'נאסף בהצלחה; הבדיקה האחרונה נדחתה זמנית על ידי האתר וננסה שוב בקרוב.'}
      // Rate-limited for longer, but it worked within the last day and its jobs are still listed: limited, not broken.
      : st.state === 'error' && st.failureKind === 'rate_limit' && now - (Date.parse(st.lastSuccessAt || 0) || 0) < 24 * 3600000
      ? {state: 'limited', message: 'האתר מגביל כרגע את קצב הבדיקות (HTTP 429). המשרות מהסריקה המוצלחת האחרונה ממשיכות להופיע, וננסה שוב בזמן שהאתר מבקש.'}
      : {state: st.state || 'new', message: st.message || ''}), checkedAt: st.checkedAt || null,
    lastSuccessAt: st.lastSuccessAt || null, nextRetryAt: st.nextRetryAt || null,
    // minutes between scans; 0 = every run (about every 5 minutes)
    every: scanGapMin(s),
    // Eightfold boards also get a one-request check for new postings on every run
    quick: QUICK_CHECK.has(s.id),
    jobs: publicJobs.filter(j => j.c === s.id).length,
  };
});
const counts = publicSources.reduce((a, s) => (a[s.state] = (a[s.state] || 0) + 1, a), {});
const meta = {
  generatedAt: nowIso,
  scanned: [...results.values()].filter(r => !['deferred', 'skipped'].includes(r.state)).length,
  jobs: publicJobs.length,
  companies: new Set(publicJobs.map(j => j.c)).size,
  sourceStates: counts,
  categories: categories.map(c => ({id: c.id, label: c.label, short: c.short})),
};
// The list loads first without the long texts; excerpts and evidence come in a second file so the page shows jobs sooner.
writeJSON(join(SITE_DIR, 'data', 'jobs.json'), publicJobs.map(({d, e, ...rest}) => rest));
writeJSON(join(SITE_DIR, 'data', 'details.json'), Object.fromEntries(publicJobs.map(j => [j.id, [j.d || '', j.e || []]])));
writeJSON(join(SITE_DIR, 'data', 'sources.json'), publicSources);
writeJSON(join(SITE_DIR, 'data', 'meta.json'), meta, true);
console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)}s. listed=${publicJobs.length} stored=${all.length}`, counts);

// ---------- visitors' reports about jobs, for the daily check ----------
if (args.notify) {
  const adminPath = join(SITE_DIR, 'data', 'reports.json');
  try {
    const handled = readJSON(new URL('./data/reports-handled.json', import.meta.url), {}), reported = await readReports();
    writeJSON(join(STATE_DIR, 'reports.json'), openReports(reported, publicJobs, jobs, handled), true);
    writeJSON(adminPath, reportsForAdmin(reported, publicJobs, jobs, handled));
  } catch (e) {
    console.log('reports not read, will try again on the next run', String(e));
    const last = readJSON(join(STATE_DIR, 'public', 'reports.json'), null);
    if (last) writeJSON(adminPath, last);
  }
}

// ---------- phone alerts (Web Push from the site) ----------
if (args.notify) {
  const pendingPath = join(STATE_DIR, 'notify-pending.json');
  const pending = readPending(readJSON(pendingPath, []));
  // Messages that did not go out on the last run (the alerts server or a phone's push service was unavailable).
  const unsentPath = join(STATE_DIR, 'notify-unsent.json');
  const unsent = readJSON(unsentPath, {}) || {};
  // a fresh state would make every job look new; never alert on the first run
  // Only genuinely new openings: a job the company published days ago and we only now
  // found (e.g. after fixing a connector) is not news and would flood the phone.
  // j.o says that the job did newly open on the board, whatever its date.
  const oldPost = j => !j.o && oldDate(j.p, jobs.get(j.id)?.publishedAge, now);
  const wasListed = new Set((readJSON(join(STATE_DIR, 'public', 'jobs.json'), []) || []).map(j => j.id));
  if (prevJobs.size) for (const j of publicJobs) {
    // A recent job that only now became readable, or moved to another level, is news for the levels it gained.
    if (now - Date.parse(j.f) >= 3 * DAY || oldPost(j)) continue;
    // The first successful scan of a newly added company finds all its open jobs at once: they are on the site, but they are not news.
    if (j.f === nowIso && !prevSources[j.c]?.lastSuccessAt) continue;
    const old = prevJobs.get(j.id);
    const news = newsFor(j, old && j.f !== nowIso ? {listed: wasListed.has(j.id), g: experienceGroups(old)} : null);
    if (news === null && old && j.f !== nowIso && old.fit !== 'irrelevant') continue; // only its listing lapsed for a while
    if (news === null) pending.set(j.id, null);
    else if (news && pending.get(j.id) !== null) pending.set(j.id, [...new Set([...(pending.get(j.id) || []), ...news])]);
  }
  const companyName = id => byId.get(id)?.name || id;
  const ready = quietNow() ? [] : publicJobs.filter(j => pending.has(j.id)).map(j => pending.get(j.id) ? {...j, g: pending.get(j.id), onlyLevels: true} : j);
  // Admin alert history, shown on admin.html. Kept for 30 days, newest first.
  const adminLog = (readJSON(join(STATE_DIR, 'public', 'admin-log.json'), []) || []).filter(x => now - Date.parse(x.t) < 30 * DAY);
  if (healthMessages.length) adminLog.unshift({t: nowIso, m: healthMessages});
  writeJSON(join(SITE_DIR, 'data', 'admin-log.json'), adminLog.slice(0, 500));
  // Weekly summary: on Sunday morning (Israel time), each level gets the number of new jobs from the past week.
  const weeklyPath = join(STATE_DIR, 'weekly.json');
  const weekly = readJSON(weeklyPath, {}) || {};
  const il = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(now);
  const part = t => il.find(x => x.type === t)?.value;
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  const weeklyDue = part('weekday') === 'Sun' && Number(part('hour')) >= 9 && weekly.lastSent !== today;
  const week = weeklyDue ? publicJobs.filter(j => now - Date.parse(j.f) < 7 * DAY && (j.o || !j.p || now - Date.parse(j.p) < 10 * DAY)) : [];
  const topCompanies = list => Object.entries(list.reduce((a, j) => (a[j.c] = (a[j.c] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([c, n]) => `${companyName(c)} (${n})`).join(', ');
  // Notifications from the site itself, for devices that subscribed on the alerts page.
  const health = [...(unsent.health || []), ...healthMessages], retry = unsent.messages || [];
  let delivered = true;
  if (!quietNow() && (ready.length || health.length || weeklyDue || retry.length)) {
    try {
      const result = await pushAll(sub => {
        const out = jobMessages(sub, ready, companyName);
        if (sub.admin && health.length) out.push({title: 'מצב הסריקה', body: health.slice(0, 12).join('\n'), url: 'https://ee-job-il.github.io/admin.html'});
        if (weeklyDue) {
          const list = week.filter(j => matches(sub, j));
          if (list.length) out.push({title: 'סיכום שבועי', body: `השבוע נוספו ${list.length} משרות שמתאימות להתראות שלך.\nהכי הרבה: ${topCompanies(list)}`, url: 'https://ee-job-il.github.io/#age=7'});
        }
        return out;
      }, {retry});
      const {undelivered, ...summary} = result;
      console.log('site push', {...summary, waiting: undelivered.length});
      if (weeklyDue) writeJSON(weeklyPath, {lastSent: today});
      writeJSON(unsentPath, {health: [], messages: undelivered});
    } catch (e) {
      // Nothing went out: jobs stay pending, and so do admin messages and earlier retries.
      delivered = false;
      writeJSON(unsentPath, {health: health.slice(-50), messages: retry});
      console.log('site push failed, will try again on the next run', String(e));
    }
  }
  if (ready.length && delivered) pending.clear();
  // forget anything that is no longer listed
  const listedIds = new Set(publicJobs.map(j => j.id));
  // A job that dropped off the board moments ago keeps its waiting alert, in case it is back on the next scans.
  for (const [id] of pending) if (jobs.get(id)?.status === 'missing' && now - Date.parse(jobs.get(id).missingSince) < 3 * 3600000) listedIds.add(id);
  writeJSON(pendingPath, savePending(new Map([...pending].filter(([id]) => listedIds.has(id)))));
}
