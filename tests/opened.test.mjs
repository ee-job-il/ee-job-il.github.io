import test from 'node:test';
import assert from 'node:assert/strict';
import {newlyOpened, reopenedJobs, boardWasKnown, oldDate, collectorSignature, MAX_OLD_AT_ONCE} from '../scraper/lib/opened.mjs';
const now = Date.parse('2026-12-29T12:00:00Z'), at = h => new Date(now - h * 3600000).toISOString();
const job = (n, extra = {}) => ({id: 'x:' + n, title: 'Engineer ' + n, status: 'open', publishedAt: at(24 * 30), ...extra});
const run = (arrivals, more = {}) => [...newlyOpened({arrivals, stored: [], seen: new Set(arrivals.map(j => j.id)), known: true, now, ...more})];
test('a job that appears on a known board is newly opened, whatever its date', () => {
  assert.deepEqual(run([job(1)]), ['x:1']);
  assert.deepEqual(run([job(1)], {known: false}), []);
});
test('many old jobs at once are not news', () => {
  const many = Array.from({length: MAX_OLD_AT_ONCE + 1}, (_, i) => job(i));
  assert.deepEqual(run(many), []);
  assert.equal(run(many.slice(1)).length, MAX_OLD_AT_ONCE);
  assert.equal(run(many.map(j => ({...j, publishedAt: at(1)}))).length, many.length);
});
test('the same job under a new id is not newly opened', () => {
  assert.deepEqual(run([job(2, {title: 'RF Engineer'})], {stored: [job(1, {title: 'RF  engineer'})]}), []);
  assert.deepEqual(run([job(2, {title: 'RF Engineer'})], {stored: [job(1, {title: 'RF engineer', status: 'missing'})]}), ['x:2']);
});
test('a board is known only after a recent full scan by the same code and settings', () => {
  const prev = {state: 'ok', collectorSig: 'a', configSig: 'c', lastCompleteAt: at(1)};
  assert.equal(boardWasKnown(prev, 'a', 'c', now), true);
  for (const change of [{state: 'partial'}, {state: 'error'}, {collectorSig: undefined}, {configSig: 'z'}, {lastCompleteAt: at(25)}, {lastCompleteAt: null}])
    assert.equal(boardWasKnown({...prev, ...change}, 'a', 'c', now), false);
  assert.match(collectorSignature(), /^[0-9a-f]{12}$/);
});
test('old dates', () => {
  assert.equal(oldDate(at(80), null, now), true);
  assert.equal(oldDate(at(10), null, now), false);
  assert.equal(oldDate(null, 'Posted 30+ Days Ago', now), true);
  assert.equal(oldDate(null, null, now), false);
});
test('a job that closed and came back is a new opening, even within hours', () => {
  const closed = (n, hours, missedScans) => ({id: 'x:' + n, status: 'missing', missingSince: at(hours), missedScans});
  const back = (stored, sameCode = true) => [...reopenedJobs({ids: new Set(stored.map(j => j.id)), stored, sameCode, now})];
  assert.deepEqual(back([closed(1, 4, 5), closed(2, 24 * 7, 90)]), ['x:1', 'x:2']);
  // one odd scan, or a board we could not read since, does not prove that it closed
  assert.deepEqual(back([closed(1, 1, 3), closed(2, 48, 1), {...closed(3, 48, 9), status: 'open'}]), []);
  assert.deepEqual(back([closed(1, 48, 9)], false), []);
  assert.deepEqual(back(Array.from({length: MAX_OLD_AT_ONCE + 1}, (_, i) => closed(i, 48, 9))), []);
});
