// Visitors' reports about jobs, prepared for the daily check. Only jobs that are still on the site and were reported after
// the last check (scraper/data/reports-handled.json) are listed; a job that left the site needs no fixing.
import {reviewFingerprint} from './reviewed-classifications.mjs';
export function openReports({reports = [], until}, publicJobs, stored, handledUntil) {
  const shown = new Map(publicJobs.map(j => [j.id, j])), out = new Map();
  for (const r of reports) {
    const j = shown.get(r.job);
    if (!j || (handledUntil && r.last <= handledUntil)) continue;
    // The fingerprint goes into classification-review.json when a single job has to be corrected by hand.
    const item = out.get(j.id) || {id: j.id, title: j.t, url: j.u, location: j.l, levels: j.g, fields: j.cat, fingerprint: reviewFingerprint(stored.get(j.id) || {}), reasons: {}};
    item.reasons[r.reason] = r.n;
    out.set(j.id, item);
  }
  return {until, reports: [...out.values()]};
}
