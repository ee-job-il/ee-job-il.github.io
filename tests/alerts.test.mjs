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
  return {kv, SUBS: {
    get: async (k, type) => { await wait(); const v = kv.get(k); return v === undefined ? null : type === 'json' ? JSON.parse(v) : v; },
    put: async (k, v) => { await wait(); kv.set(k, v); }, delete: async k => { await wait(); kv.delete(k); },
    list: async ({prefix}) => { await wait(); return {keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({name})), list_complete: true}; },
  }};
}
// Stand-ins for the push services and for GitHub's public keys; nothing leaves the machine.
const b64u = data => Buffer.from(data).toString('base64url');
const RSA = {name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'};
const github = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']), stranger = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
const realFetch = globalThis.fetch, welcomed = [];
let pushReply = 201;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://token.actions.githubusercontent.com/.well-known/jwks') return Response.json({keys: [{...await crypto.subtle.exportKey('jwk', github.publicKey), kid: 'k1'}]});
  if (/googleapis|mozilla|apple/.test(String(url))) { welcomed.push(String(url)); if (pushReply === 'down') throw new TypeError('fetch failed'); return new Response(null, {status: pushReply}); }
  return realFetch(url, options);
};
const SCAN = {iss: 'https://token.actions.githubusercontent.com', aud: 'eejobil-push', repository: 'ee-job-il/ee-job-il.github.io', ref: 'refs/heads/main', workflow_ref: 'ee-job-il/ee-job-il.github.io/.github/workflows/scan.yml@refs/heads/main'};
async function identity(claims = {}, key = github.privateKey, header = {alg: 'RS256', kid: 'k1'}) {
  const now = Math.floor(Date.now() / 1000), text = b64u(JSON.stringify(header)) + '.' + b64u(JSON.stringify({...SCAN, nbf: now - 10, exp: now + 300, ...claims}));
  return text + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, Buffer.from(text)));
}
const post = (env, path, body, ip = '192.0.2.1') => worker.fetch(new Request('https://w' + path, {method: 'POST', headers: {'CF-Connecting-IP': ip}, body: JSON.stringify(body)}), env);
const list = async (env, token) => worker.fetch(new Request('https://w/admin/subs', {headers: {Authorization: 'Bearer ' + token}}), env);
const pair = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
const KEYS = {p256dh: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), auth: b64u(new Uint8Array(16))};
const admin = async env => (await (await list(env, await identity())).json()).subs;
const device = (n, groups = ['entry']) => ({subscription: {endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: KEYS}, groups});

test('devices that subscribe at the same moment are all kept, each with its own levels', async () => {
  const env = fakeEnv(), levels = ['student', 'threePlus', 'entry', 'oneTwo', 'all'];
  await Promise.all(levels.map((g, n) => post(env, '/subscribe', device(n, [g]))));
  assert.deepEqual(Object.values(await admin(env)).map(s => s.groups[0]).sort(), [...levels].sort());
});
test('devices from the old single list are moved, work meanwhile, and can unsubscribe', async () => {
  const env = fakeEnv(), old = fakeEnv();
  for (const n of [1, 2]) await post(old, '/subscribe', device(n, ['student']));
  env.kv.set('subs', JSON.stringify(await admin(old)));
  const status = async n => (await (await post(env, '/status', {endpoint: 'https://fcm.googleapis.com/fcm/send/' + n})).json());
  assert.deepEqual((await status(1)).groups, ['student']);
  await post(env, '/unsubscribe', {endpoint: 'https://fcm.googleapis.com/fcm/send/1'});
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
test('made-up devices are refused and store nothing; a push service that is down does not block anyone', async () => {
  const env = fakeEnv(), sub = (endpoint, keys = KEYS) => ({subscription: {endpoint, keys}, groups: ['entry']});
  const stored = () => [...env.kv.keys()].filter(k => k.startsWith('sub:')).length;
  for (const bad of [sub('https://example.com/1'), sub('https://fcm.googleapis.com.example.com/1'), sub('http://fcm.googleapis.com/1'), sub('https://fcm.googleapis.com:8080/1'), sub('https://fcm.googleapis.com/1', {p256dh: 'a', auth: 'b'})]) assert.equal((await post(env, '/subscribe', bad)).status, 400);
  try {
    for (const status of [400, 401, 403, 404, 410]) { pushReply = status; assert.equal((await post(env, '/subscribe', device('gone'))).status, 400); }
    assert.equal(stored(), 0);
    pushReply = 'down'; assert.equal((await post(env, '/subscribe', device('a'))).status, 200);
    pushReply = 503; assert.equal((await post(env, '/subscribe', device('b'))).status, 200);
    assert.equal(stored(), 2);
  } finally { pushReply = 201; }
});
test('a device is welcomed once, and changing its choice later sends nothing', async () => {
  const env = fakeEnv(), before = welcomed.length;
  for (const groups of [['entry'], ['student'], ['all']]) assert.equal((await post(env, '/subscribe', device('same', groups))).status, 200);
  assert.equal(welcomed.length - before, 1);
});
test('one connection can add only so many new devices a day; others, and devices already signed up, are not affected', async () => {
  const env = fakeEnv();
  for (let n = 0; n < 30; n++) assert.equal((await post(env, '/subscribe', device('d' + n))).status, 200);
  assert.equal((await post(env, '/subscribe', device('d30'))).status, 429);
  assert.equal((await post(env, '/subscribe', device('d0', ['all']))).status, 200);
  assert.equal((await post(env, '/subscribe', device('d31'), '198.51.100.7')).status, 200);
  assert.equal([...env.kv.keys()].some(k => k.includes('192.0.2.1')), false);
  env.SIGNUPS = {limit: async () => ({success: false})};
  assert.equal((await post(env, '/subscribe', device('d32'), '198.51.100.8')).status, 429);
});
test('only the scan of this repository, from its main branch, reads the list of devices', async () => {
  const env = fakeEnv(), past = Math.floor(Date.now() / 1000) - 3600;
  assert.equal((await list(env, await identity())).status, 200);
  const unsigned = (await identity({}, github.privateKey, {alg: 'none', kid: 'k1'})).replace(/[^.]+$/, '');
  for (const token of ['', 'secret', unsigned, await identity({}, stranger.privateKey), await identity({exp: past}), await identity({aud: 'other'}), await identity({repository: 'someone/fork'}),
    await identity({ref: 'refs/pull/9/merge'}), await identity({workflow_ref: SCAN.workflow_ref.replace('scan.yml', 'other.yml')})]) assert.equal((await list(env, token)).status, 401);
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
  const server = createServer((q, r) => { const identity = q.url.startsWith('/identity'); r.writeHead(up || identity ? 200 : 500); r.end(JSON.stringify(identity ? {value: 'x'} : {vapid: {}, subs: {}})); });
  await new Promise(r => server.listen(0, r));
  const address = 'http://127.0.0.1:' + server.address().port;
  const scan = () => new Promise(done => spawn(process.execPath, ['scraper/run.mjs', '--state', state, '--site', site, '--only', 'none', '--notify'],
    {cwd: new URL('..', import.meta.url), env: {...process.env, ACTIONS_ID_TOKEN_REQUEST_URL: address + '/identity?v=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', PUSH_URL: address}}).on('close', done));
  const pending = () => JSON.parse(readFileSync(join(state, 'notify-pending.json'), 'utf8'));
  try {
    assert.equal(await scan(), 0);
    assert.deepEqual(pending(), ['apple:1']);
    up = true;
    assert.equal(await scan(), 0);
    assert.deepEqual(pending(), []);
  } finally { server.close(); }
});
