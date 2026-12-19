// One-time repair: merges an older saved state back into the current one after a run started from
// scratch by mistake (the saved state could not be downloaded). Keeps everything the newer runs learned,
// and brings back what only the older state knew: first-seen dates, jobs of blocked companies,
// last-success times and the admin alert history.
// Usage: node scraper/restore-state.mjs <older-state-dir> <current-state-dir>
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';

const [oldDir, curDir] = process.argv.slice(2);
const read = (dir, f, fallback) => existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : fallback;
const write = (dir, f, v) => writeFileSync(join(dir, f), JSON.stringify(v, null, 1));
const later = (a, b) => (!a ? b : !b ? a : a > b ? a : b);
const earlier = (a, b) => (!a ? b : !b ? a : a < b ? a : b);

export function mergeJobs(oldJobs, curJobs) {
  const byId = new Map(curJobs.map(j => [j.id, j]));
  for (const o of oldJobs) {
    const c = byId.get(o.id);
    if (!c) { byId.set(o.id, o); continue; }
    byId.set(o.id, {
      ...c,
      firstSeenAt: earlier(o.firstSeenAt, c.firstSeenAt),
      publishedAt: c.publishedAt || o.publishedAt,
      careerLevel: c.levelChecked ? c.careerLevel : (o.careerLevel ?? c.careerLevel),
      levelChecked: !!(c.levelChecked || o.levelChecked),
      requisitionId: c.requisitionId || o.requisitionId,
    });
  }
  return [...byId.values()];
}

export function mergeSources(oldS, curS) {
  const out = {...curS};
  for (const [id, o] of Object.entries(oldS)) {
    const c = curS[id];
    if (!c) { out[id] = o; continue; }
    out[id] = {
      ...c,
      lastSuccessAt: later(o.lastSuccessAt, c.lastSuccessAt),
      lastCompleteAt: later(o.lastCompleteAt, c.lastCompleteAt),
      incidentStartedAt: c.incidentStartedAt ? earlier(o.incidentStartedAt, c.incidentStartedAt) : c.incidentStartedAt,
      healthAlertAt: later(o.healthAlertAt, c.healthAlertAt),
    };
  }
  return out;
}

if (oldDir && curDir) {
  write(curDir, 'jobs.json', mergeJobs(read(oldDir, 'jobs.json', []), read(curDir, 'jobs.json', [])));
  write(curDir, 'sources.json', mergeSources(read(oldDir, 'sources.json', {}), read(curDir, 'sources.json', {})));
  const log = [...read(curDir, 'public/admin-log.json', []), ...read(oldDir, 'public/admin-log.json', [])];
  mkdirSync(join(curDir, 'public'), {recursive: true});
  write(curDir, 'public/admin-log.json', [...new Map(log.map(x => [x.t, x])).values()].sort((a, b) => b.t.localeCompare(a.t)));
  if (!existsSync(join(curDir, 'weekly.json')) && existsSync(join(oldDir, 'weekly.json'))) write(curDir, 'weekly.json', read(oldDir, 'weekly.json', {}));
  console.log('state restored from', oldDir);
}
