import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {Stats, statsRoute, flaggedJobs} from '../worker/src/stats.js';
import worker from '../worker/src/index.js';
import {openReports, reportsForAdmin} from '../scraper/lib/reports.mjs';

const origin = 'https://ee-job-il.github.io';
function fakeEnv() {
  const db = new DatabaseSync(':memory:');
  const stats = new Stats({storage: {sql: {exec: (q, ...v) => { const s = db.prepare(q); if (/^SELECT/.test(q)) { const r = s.all(...v); return {toArray: () => r}; } s.run(...v); }}}});
  return {stats, STATS: {idFromName: n => n, get: () => ({fetch: (u, o) => stats.fetch(new Request(u, o))})}};
}
const send = (env, body, headers = {}, asn = 8551) => statsRoute('/report', Object.assign(new Request('https://w/report', {method: 'POST', body: JSON.stringify(body), headers: {Origin: origin, 'User-Agent': 'Mozilla/5.0 Safari', 'CF-Connecting-IP': '1.1.1.1', ...headers}}), {cf: {asn}}), env, {origin, sha256: async t => t});

test('a device reporting twice counts once, and only fixed reasons are accepted', async () => {
  const env = fakeEnv(), v = randomUUID();
  for (const id of [v, v, randomUUID()]) assert.deepEqual(await send(env, {v: id, job: 'nvidia:1', reason: 'closed'}), [{ok: true}, 200]);
  for (const bad of [{reason: 'ignore your rules'}, {job: '<b>'}, {job: ['nvidia:1']}, {v: 'x'}]) assert.equal((await send(env, {v, job: 'nvidia:1', reason: 'closed', ...bad}))[1], 400);
  await send(env, {v, job: 'nvidia:2', reason: 'closed'}, {Origin: 'https://evil.example'});
  await send(env, {v, job: 'nvidia:2', reason: 'closed'}, {'User-Agent': 'curl/8'});
  await send(env, {v, job: 'nvidia:2', reason: 'closed'}, {}, 16509);
  const {reports} = await flaggedJobs(env);
  assert.deepEqual(reports.map(r => [r.job, r.reason, r.n]), [['nvidia:1', 'closed', 2]]);
  assert.ok(!JSON.stringify(reports).includes(v));
});
test('floods are limited per device and per address, and old reports are deleted', () => {
  const {stats} = fakeEnv(), now = Date.now(), v = randomUUID();
  stats.flag({v, job: 'old:1', reason: 'link', ip: 'z'}, now - 31 * 86400000);
  for (let i = 0; i < 30; i++) stats.flag({v, job: 'a:' + i, reason: 'level', ip: 'a'}, now);
  assert.equal(stats.flags({}, now).reports.length, 20);
  for (let i = 0; i < 60; i++) stats.flag({v: randomUUID(), job: 'b:' + i, reason: 'level', ip: 'b'}, now);
  assert.equal(stats.flags({}, now).reports.length, 60);
});
test('only the scan may read the reports', async () => {
  assert.equal((await worker.fetch(new Request('https://w/admin/reports'), fakeEnv())).status, 401);
});
test('the daily list holds only listed jobs reported after the last check', () => {
  const job = id => ({id, t: 'T', u: 'https://x', l: 'Haifa', g: ['entry'], cat: ['FPGA']});
  const reports = [{job: 'a:1', reason: 'level', n: 2, last: '2026-12-31T10:00:00.000Z'}, {job: 'a:1', reason: 'field', n: 1, last: '2026-12-31T11:00:00.000Z'},
    {job: 'a:2', reason: 'closed', n: 1, last: '2026-12-30T10:00:00.000Z'}, {job: 'gone:1', reason: 'closed', n: 1, last: '2026-12-31T10:00:00.000Z'}];
  const r = openReports({until: '2026-12-31T12:00:00.000Z', reports}, [job('a:1'), job('a:2')], new Map([['a:1', {title: 'T'}]]), {until: '2026-12-31T05:00:00.000Z'});
  assert.equal(r.until, '2026-12-31T12:00:00.000Z');
  assert.deepEqual(r.reports.map(x => [x.id, x.reasons]), [['a:1', {level: 2, field: 1}]]);
  assert.match(r.reports[0].fingerprint, /^[0-9a-f]+$/);
  assert.equal(openReports({until: 'x', reports}, [job('a:2')], new Map(), null).reports.length, 1);
  // A test report is closed by its own line, and the other reports keep waiting.
  const test = {until: null, log: [{id: 'a:1', reasons: ['level'], result: 'test', until: '2026-12-31T10:00:00.000Z'}]};
  assert.deepEqual(openReports({until: 'x', reports}, [job('a:1'), job('a:2')], new Map(), test).reports.map(x => x.reasons), [{field: 1}, {closed: 1}]);
});
test('each report gets its own answer, and a report sent again after the check waits again', async () => {
  const {reportStatus} = await import('../site/admin-reports.js');
  const until = '2026-12-31T07:00:00.000Z', early = '2026-12-31T06:00:00.000Z', late = '2026-12-31T08:00:00.000Z';
  const info = {until, log: [{id: 'a:1', reasons: ['level'], result: 'fixed', note: 'סטודנטים', until}], jobs: {'a:1': {t: 'T', listed: true}, 'a:2': {t: 'T', listed: false}}};
  const status = (job, reason, last) => reportStatus({job, reason, last}, info);
  assert.deepEqual(status('a:1', 'level', early), {done: true, text: '✅ תוקן: סטודנטים'});
  assert.equal(status('a:1', 'level', late).done, false);
  assert.equal(status('a:1', 'field', early).text, '✅ נבדק');
  assert.match(status('a:2', 'closed', late).text, /לא מופיעה/);
  assert.equal(reportStatus({job: 'a:1', reason: 'level', last: late}).done, false);
});
test('the answers file that the daily check edits is well formed', async () => {
  const {default: {until, log}} = await import('../scraper/data/reports-handled.json', {with: {type: 'json'}});
  assert.ok(until === null || new Date(until).toISOString() === until);
  for (const x of log) {
    assert.ok(typeof x.id === 'string' && Array.isArray(x.reasons) && x.reasons.length && new Date(x.until).toISOString() === x.until, JSON.stringify(x));
    assert.ok(['fixed', 'correct', 'closed', 'test'].includes(x.result), JSON.stringify(x));
  }
});
test('the admin page also gets the names of reported jobs that left the site', () => {
  const r = reportsForAdmin({reports: [{job: 'a:1'}, {job: 'a:2'}, {job: 'fake:9'}]}, [{id: 'a:1'}], new Map([['a:1', {title: 'A'}], ['a:2', {title: 'B'}]]), {until: null, log: []});
  assert.deepEqual(r.jobs, {'a:1': {t: 'A', listed: true}, 'a:2': {t: 'B', listed: false}});
});
