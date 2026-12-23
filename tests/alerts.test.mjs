import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync, writeFileSync, mkdtempSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {matches, jobMessages, newsFor, readPending, savePending} from '../scraper/push.mjs';
import {quietNow} from '../scraper/notify.mjs';
import worker from '../worker/src/index.js';

// Cloudflare KV stand-in with a delay, so simultaneous requests really overlap.
function fakeEnv() {
  const kv = new Map(), wait = () => new Promise(r => setTimeout(r, 2));
  return {kv, SEND_TOKEN: 'secret', SUBS: {
    get: async (k, type) => { await wait(); const v = kv.get(k); return v === undefined ? null : type === 'json' ? JSON.parse(v) : v; },
    put: async (k, v) => { await wait(); kv.set(k, v); }, delete: async k => { await wait(); kv.delete(k); },
    list: async ({prefix}) => { await wait(); return {keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({name})), list_complete: true}; },
  }};
}
const post = (env, path, body) => worker.fetch(new Request('https://w' + path, {method: 'POST', body: JSON.stringify(body)}), env);
const admin = async env => (await (await worker.fetch(new Request('https://w/admin/subs', {headers: {Authorization: 'Bearer secret'}}), env)).json()).subs;
const device = (n, groups = ['entry']) => ({subscription: {endpoint: 'https://push.example/' + n, keys: {p256dh: 'a', auth: 'b'}}, groups});

test('devices that subscribe at the same moment are all kept, each with its own levels', async () => {
  const env = fakeEnv(), levels = ['student', 'threePlus', 'entry', 'oneTwo', 'all'];
  await Promise.all(levels.map((g, n) => post(env, '/subscribe', device(n, [g]))));
  assert.deepEqual(Object.values(await admin(env)).map(s => s.groups[0]).sort(), [...levels].sort());
});
test('devices from the old single list are moved, work meanwhile, and can unsubscribe', async () => {
  const env = fakeEnv(), old = fakeEnv();
  for (const n of [1, 2]) await post(old, '/subscribe', device(n, ['student']));
  env.kv.set('subs', JSON.stringify(await admin(old)));
  const status = async n => (await (await post(env, '/status', {endpoint: 'https://push.example/' + n})).json());
  assert.deepEqual((await status(1)).groups, ['student']);
  await post(env, '/unsubscribe', {endpoint: 'https://push.example/1'});
  assert.equal(Object.keys(await admin(env)).length, 1);
  assert.equal(Object.keys(await admin(env)).length, 1);
  assert.equal(env.kv.has('subs'), false);
  assert.equal((await status(1)).subscribed, false);
  assert.equal((await status(2)).subscribed, true);
});
test('wrong admin codes sent all at once are locked after five; the scanner list needs its token', async () => {
  const env = fakeEnv();
  assert.equal((await post(env, '/subscribe', {...device(1), adminPin: '1234'})).status, 200);
  const replies = await Promise.all(Array.from({length: 30}, (_, i) => post(env, '/subscribe', {...device(2), adminPin: 'x' + i})));
  assert.equal(replies.filter(r => r.status === 403).length, 5);
  assert.equal(replies.filter(r => r.status === 429).length, 25);
  assert.equal((await worker.fetch(new Request('https://w/admin/subs'), env)).status, 401);
});
test('each device gets only the levels it chose', () => {
  const student = {t: 'a', c: 'x', g: ['student'], cat: ['FPGA']}, senior = {t: 'b', c: 'x', g: ['threePlus'], cat: ['FPGA']};
  const titles = sub => jobMessages(sub, [student, senior], c => c).map(m => m.body.split('\n\u200f')[1]);
  assert.deepEqual(titles({groups: ['student']}), ['a']);
  assert.deepEqual(titles({groups: ['threePlus']}), ['b']);
  assert.deepEqual(titles({groups: ['all']}), ['a', 'b']);
  assert.deepEqual(titles({groups: ['student'], cats: ['DFT']}), []);
});
test('an alert says "new job", then the company, then the role', () => {
  const jobs = n => Array.from({length: n}, () => ({t: 'FPGA Engineer', c: 'nvidia', g: ['entry'], cat: [], u: 'https://a.b/1'}));
  assert.deepEqual(jobMessages({groups: ['all']}, jobs(1), () => 'NVIDIA'), [{title: '🔔 משרה חדשה', body: '\u200fNVIDIA\n\u200fFPGA Engineer', url: 'https://a.b/1'}]);
  assert.equal(jobMessages({groups: ['all']}, jobs(9), () => 'NVIDIA')[0].title, '🔔 9 משרות חדשות');
});
test('"experience required, years not stated" reaches the 3+ devices once', () => {
  const j = {g: ['unspecified'], cat: []};
  assert.ok(matches({groups: ['threePlus']}, j) && matches({groups: ['all']}, j));
  assert.ok(!matches({groups: ['entry', 'student', 'oneTwo']}, j));
  assert.deepEqual(newsFor(j, {listed: true, g: ['blocked']}), ['unspecified']);
  assert.equal(newsFor({g: ['threePlus']}, {listed: true, g: ['unspecified']}), undefined);
});
test('a job that moves to another level is news only for that level', () => {
  assert.equal(newsFor({g: ['entry']}, null), null);
  assert.deepEqual(newsFor({g: ['threePlus']}, {listed: true, g: ['blocked']}), ['threePlus']);
  assert.equal(newsFor({g: ['threePlus']}, {listed: true, g: ['threePlus']}), undefined);
  const moved = {g: ['threePlus'], onlyLevels: true};
  assert.ok(matches({groups: ['threePlus']}, moved) && !matches({groups: ['all']}, moved) && !matches({groups: ['student']}, moved));
  assert.deepEqual(savePending(readPending(['a', {id: 'b', g: ['entry']}])), ['a', {id: 'b', g: ['entry']}]);
});
test('alerts wait for the next run when the alerts server is down, and are not repeated once sent', {skip: quietNow() && 'quiet hours: nothing is sent'}, async () => {
  // Runs the real scan script with nothing to scan, writing only to a temporary folder.
  const dir = mkdtempSync(join(tmpdir(), 'alerts-')), state = join(dir, 'state'), site = join(dir, 'site');
  mkdirSync(join(state, 'public'), {recursive: true});
  const now = new Date().toISOString();
  writeFileSync(join(state, 'jobs.json'), JSON.stringify([{id: 'apple:1', sourceId: 'apple', title: 'FPGA Engineer', location: 'Haifa', url: 'https://jobs.apple.com/1', description: 'x', detailComplete: true, status: 'open', firstSeenAt: now, lastSeenAt: now}]));
  writeFileSync(join(state, 'sources.json'), JSON.stringify({apple: {state: 'ok', lastSuccessAt: now, lastCompleteAt: now}}));
  writeFileSync(join(state, 'notify-pending.json'), '["apple:1"]');
  let up = false;
  const server = createServer((q, r) => { r.writeHead(up ? 200 : 500); r.end(JSON.stringify({vapid: {}, subs: {}})); });
  await new Promise(r => server.listen(0, r));
  const scan = () => new Promise(done => spawn(process.execPath, ['scraper/run.mjs', '--state', state, '--site', site, '--only', 'none', '--notify'],
    {cwd: new URL('..', import.meta.url), env: {...process.env, CF_TOKEN: 'x', PUSH_URL: 'http://127.0.0.1:' + server.address().port}}).on('close', done));
  const pending = () => JSON.parse(readFileSync(join(state, 'notify-pending.json'), 'utf8'));
  try {
    assert.equal(await scan(), 0);
    assert.deepEqual(pending(), ['apple:1']);
    up = true;
    assert.equal(await scan(), 0);
    assert.deepEqual(pending(), []);
  } finally { server.close(); }
});
