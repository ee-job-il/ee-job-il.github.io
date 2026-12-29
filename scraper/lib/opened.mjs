// Which jobs newly opened on the company's own board, whatever date the company gives them.
// Elbit, for example, dates a job from the day the position was approved, often a week before it is published.
// A job counts as newly opened only when the board was read in full shortly before, by the same code, without it.
// Otherwise it may be an old job that we only now managed to read, and that is not news.
import {createHash} from 'node:crypto';
import {readdirSync, readFileSync} from 'node:fs';
const DAY = 86400000;
export const MAX_OLD_AT_ONCE = 5; // more old-dated jobs than this in one scan of a board is a change in the board, not new openings
const nameOf = j => ((j.title || '') + '|' + (j.location || '')).trim().toLowerCase().replace(/\s+/g, ' ');

// Changes whenever the collecting code or its data changes: such a change can surface old jobs.
export function collectorSignature() {
  const hash = createHash('sha1');
  for (const dir of [new URL('./', import.meta.url), new URL('../data/', import.meta.url)])
    for (const file of readdirSync(dir).sort()) hash.update(file).update(readFileSync(new URL(file, dir)));
  return hash.digest('hex').slice(0, 12);
}
export function boardWasKnown(prev, signature, configSig, now) {
  return prev.state === 'ok' && prev.collectorSig === signature && prev.configSig === configSig && now - (Date.parse(prev.lastCompleteAt || '') || 0) <= DAY;
}
export const oldDate = (publishedAt, age, now) => now - Date.parse(publishedAt || '') >= 3 * DAY || /\d\s*\+\s*days/i.test(age || '');

// Jobs that really closed and are published again: each is a new opening, also when it returns within hours.
// Really closed means that at least three full scans in a row, over three hours or more, did not list it. Failed, blocked
// and partial scans never count (missedScans). Many returning together is a board that was cut short for a while.
const CLOSED_FOR = 3 * 3600000, CLOSED_SCANS = 3;
export function reopenedJobs({ids, stored, sameCode, now}) {
  if (!sameCode) return new Set();
  const back = stored.filter(j => j.status === 'missing' && ids.has(j.id) && (j.missedScans ?? CLOSED_SCANS) >= CLOSED_SCANS && now - (Date.parse(j.missingSince || '') || now) >= CLOSED_FOR);
  return new Set(back.length > MAX_OLD_AT_ONCE ? [] : back.map(j => j.id));
}

// arrivals: jobs that this scan added. stored: the source's jobs before the scan.
// Returns the ids that newly opened.
export function newlyOpened({arrivals, stored, seen, known, now}) {
  if (!known) return new Set();
  // The same job under a new id: one with the same title left the board in this very scan.
  const renamed = new Set(stored.filter(j => j.status === 'open' && !seen.has(j.id)).map(nameOf));
  const fresh = arrivals.filter(j => !renamed.has(nameOf(j)));
  if (fresh.filter(j => oldDate(j.publishedAt, j.publishedAge, now)).length > MAX_OLD_AT_ONCE) return new Set();
  return new Set(fresh.map(j => j.id));
}
