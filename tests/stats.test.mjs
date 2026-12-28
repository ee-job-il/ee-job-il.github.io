import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import worker, {Stats} from '../worker/src/index.js';
import {israelDay} from '../worker/src/stats.js';

// Stand-ins for Cloudflare KV and for the Durable Object, which here runs on a real SQLite database.
function fakeEnv() {
  const kv = new Map(), db = new DatabaseSync(':memory:');
  const stats = new Stats({storage: {sql: {exec: (q, ...v) => { const s = db.prepare(q); if (/^SELECT/.test(q)) { const r = s.all(...v); return {toArray: () => r}; } s.run(...v); }}}});
  return {kv, stats, SEND_TOKEN: 'secret', STATS: {idFromName: n => n, get: () => ({fetch: (u, o) => stats.fetch(new Request(u, o))})}, SUBS: {
    get: async (k, type) => { const v = kv.get(k); return v === undefined ? null : type === 'json' ? JSON.parse(v) : v; },
    put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); },
    list: async ({prefix}) => ({keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({name})), list_complete: true}),
  }};
}
const post = (env, path, body, headers = {}, cf = {country: 'IL', asn: 8551}) => worker.fetch(Object.assign(new Request('https://w' + path, {method: 'POST', body: JSON.stringify(path === '/visit' ? {human: true, ...body} : body), headers: {Origin: 'https://ee-job-il.github.io', 'User-Agent': 'Mozilla/5.0 Safari', 'CF-Connecting-IP': '1.1.1.1', ...headers}}), {cf}), env);
// Subscriptions are written as the worker stores them, so these tests don't depend on how sign-up is checked.
async function withAdmin(env) {
  const sha = async t => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))).toString('base64url');
  env.kv.set('adminPin', await sha('pin:1234'));
  return (await (await post(env, '/stats', {adminPin: '1234'})).json()).adminToken;
}
const report = async (env, adminToken, more = {}) => (await post(env, '/stats', {adminToken, ...more})).json();

test('a device is counted once however many times it visits, also when visits arrive together', async () => {
  const env = fakeEnv(), token = await withAdmin(env), [a, b] = [randomUUID(), randomUUID()];
  await Promise.all([...Array(20)].map(() => post(env, '/visit', {v: a, kind: 'phone', source: 'google'})));
  await post(env, '/visit', {v: a, level: 'student', kind: 'phone', source: 'direct'});
  await post(env, '/visit', {v: b, level: 'entry', kind: 'computer', source: 'nonsense'});
  for (const v of [a, a, b]) await post(env, '/open', {v, job: 'nvidia:1'});
  await post(env, '/open', {v: a, job: 'nvidia:2'});
  const r = await report(env, token);
  assert.deepEqual([r.today, r.week, r.month, r.total, r.returning, r.openers], [2, 2, 2, 2, 0, 2]);
  assert.deepEqual(r.levels, {student: 1, entry: 1});
  assert.deepEqual(r.sources, {google: 1, other: 1});
  assert.deepEqual(r.jobs, [{job: 'nvidia:1', n: 2}, {job: 'nvidia:2', n: 1}]);
  assert.deepEqual(r.companies, [{company: 'nvidia', n: 2}]);
  assert.deepEqual(r.daily, [{day: israelDay(Date.now()), n: 2}]);
});
test('the same device on several days is one visitor in the week, and old visits are deleted', () => {
  const {stats} = fakeEnv(), now = Date.parse('2026-12-27T10:00:00Z'), day = 86400000, v = randomUUID();
  stats.visit({v: 'old'}, now - 450 * day);
  for (const n of [8, 2, 1, 0]) stats.visit({v}, now - n * day);
  const r = stats.report({}, now);
  assert.deepEqual([r.today, r.week, r.month, r.total, r.returning, r.since], [1, 1, 1, 1, 1, '2026-12-19']);
  assert.equal(r.daily.length, 9);
  assert.equal(israelDay(Date.parse('2026-12-27T22:30:00Z')), '2026-12-28');
});
test('robots, other sites, damaged data and floods from one address are not counted', async () => {
  const env = fakeEnv(), token = await withAdmin(env);
  await post(env, '/visit', {v: randomUUID()}, {'User-Agent': 'Googlebot/2.1'});
  await post(env, '/visit', {v: randomUUID()}, {Origin: 'https://evil.example'});
  assert.equal((await post(env, '/visit', {v: 'x'})).status, 400);
  assert.equal((await post(env, '/open', {v: randomUUID(), job: '<b>'})).status, 400);
  await post(env, '/open', {v: randomUUID(), job: 'nvidia:1'}); // never visited
  assert.deepEqual([(await report(env, token)).total, (await report(env, token)).openers], [0, 0]);
  for (let i = 0; i < 130; i++) await post(env, '/visit', {v: randomUUID()});
  assert.equal((await report(env, token)).total, 100);
});
test('a page nobody touched and a browser in a cloud network are not counted', async () => {
  const env = fakeEnv(), token = await withAdmin(env);
  await post(env, '/visit', {v: randomUUID(), human: undefined});
  await post(env, '/visit', {v: randomUUID()}, {}, {country: 'US', asn: 16509});
  assert.equal((await report(env, token)).total, 0);
});
test('a device from before that check is left out until it comes back, and then its earlier day counts', () => {
  const {stats} = fakeEnv(), now = Date.parse('2026-12-28T10:00:00Z'), v = randomUUID();
  for (const id of [v, 'robot']) { stats.visit({v: id}, now - 86400000); stats.visit({v: id}, now); }
  stats.sql.exec('UPDATE devices SET country = NULL, seen = NULL');
  let r = stats.report({}, now);
  assert.deepEqual([r.today, r.total, r.unchecked, r.since, r.daily, r.recent.length], [0, 0, 2, null, [], 2]);
  stats.visit({v, country: 'IL'}, now);
  r = stats.report({}, now);
  assert.deepEqual([r.today, r.total, r.unchecked, r.returning, r.since], [1, 1, 1, 1, '2026-12-27']);
  assert.deepEqual([r.recent[0].country, r.recent[0].days, 'id' in r.recent[0]], ['IL', 2, false]);
});
test('only the admin sees the numbers, guesses are limited, and the admin device is not counted', async () => {
  const env = fakeEnv(), v = randomUUID();
  assert.equal((await post(env, '/stats', {adminPin: '1234'})).status, 403); // no code was set yet, and this must not set it
  assert.equal(env.kv.has('adminPin'), false);
  const token = await withAdmin(env);
  assert.equal((await post(env, '/stats', {})).status, 401);
  assert.equal((await post(env, '/stats', {adminToken: 'x'})).status, 401);
  await post(env, '/visit', {v}); await post(env, '/open', {v, job: 'nvidia:1'});
  assert.equal((await report(env, token)).total, 1);
  assert.deepEqual(await report(env, token, {v}).then(r => [r.total, r.month, r.openers]), [0, 0, 0]);
  const replies = await Promise.all(Array.from({length: 20}, (_, i) => post(env, '/stats', {adminPin: 'x' + i})));
  assert.equal(replies.filter(r => r.status === 403).length, 4); // the first refusal above counts too
  assert.equal(replies.filter(r => r.status === 429).length, 16);
});
test('alerts are counted per device by level, without the admin', async () => {
  const env = fakeEnv(), token = await withAdmin(env);
  [{groups: ['student'], cats: ['FPGA']}, {groups: ['student', 'entry'], cats: []}, {groups: ['oneTwo'], cats: []}, {groups: ['all'], cats: [], admin: true}]
    .forEach((s, i) => env.kv.set('sub:' + i, JSON.stringify({subscription: {}, admin: false, ...s})));
  assert.deepEqual((await report(env, token)).alerts, {total: 3, admins: 1, several: 1, levels: {student: 2, entry: 1, oneTwo: 1, threePlus: 0, all: 0}, allFields: 2, fields: {FPGA: 1}});
});
test('only a signed-in admin device can change the code, and only the new code works afterwards', async () => {
  const env = fakeEnv(), token = await withAdmin(env);
  for (const body of [{newPin: '654321'}, {adminToken: 'x', newPin: '654321'}, {adminPin: '1234', newPin: '654321'}]) assert.equal((await post(env, '/pin', body)).status, 401);
  for (const newPin of [undefined, 654321, '', '12345', 'abcdef', '1'.repeat(21)]) assert.equal((await post(env, '/pin', {adminToken: token, newPin})).status, 400);
  assert.equal((await post(env, '/stats', {adminPin: '1234'})).status, 200); // nothing changed so far
  for (let i = 0; i < 6; i++) await post(env, '/stats', {adminPin: 'x' + i});
  assert.equal((await post(env, '/stats', {adminPin: '1234'})).status, 429);
  assert.equal((await post(env, '/pin', {adminToken: token, newPin: '654321'})).status, 200);
  assert.doesNotMatch([...env.kv.values()].join(), /654321/);
  assert.equal((await post(env, '/stats', {adminPin: '1234'})).status, 403);
  const r = await post(env, '/stats', {adminPin: '654321'});
  assert.equal(r.status, 200);
  assert.ok((await r.json()).adminToken);
  assert.equal((await post(env, '/stats', {adminToken: token})).status, 200);
});
