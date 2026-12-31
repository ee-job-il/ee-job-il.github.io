// Opens the real pages in a browser on small made-up data and uses them like a visitor. No alerts are sent.
// Run: node --test tests/pages/pages.mjs   (needs Playwright with Chromium)
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium} = createRequire(import.meta.url)('playwright');
const SITE = fileURLToPath(new URL('../../site/', import.meta.url)), now = new Date().toISOString();
const job = (n, t, l, g, c = 'nvidia') => ({id: `${c}:${n}`, c, t, l, u: `https://example.com/${n}`, p: now, pp: 'date', f: now, s: now, fit: 'experienced', g: [g], y: null, r: '', cat: /FPGA/.test(t) ? ['FPGA'] : ['RF / Communications'], st: 'fresh', sector: ''});
const jobs = [job(1, 'FPGA Student', 'Tel Aviv, Israel', 'student'), job(2, 'FPGA Engineer', "Giv'atayim, Israel", 'threePlus'), job(3, 'RF Engineer', 'Haifa, Israel', 'threePlus', 'intel'), job(4, 'Junior FPGA Engineer', 'Haifa, Israel', 'entry')];
const DATA = {jobs, details: Object.fromEntries(jobs.map(j => [j.id, ['text', []]])), sources: [{id: 'nvidia', name: 'NVIDIA', state: 'ok', sector: '', jobs: 3}, {id: 'intel', name: 'Intel', state: 'ok', sector: '', jobs: 1}],
  meta: {generatedAt: now, sourceStates: {ok: 2}, categories: [{id: 'FPGA', label: 'FPGA'}]}, 'admin-log': []};
const code = id => { let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/json'};
let browser, server, url;
before(async () => {
  server = createServer((q, r) => {
    const path = q.url.split('?')[0].slice(1) || 'index.html', data = path.match(/^data\/(.+)\.json$/);
    try { const body = data ? JSON.stringify(DATA[data[1]]) : readFileSync(join(SITE, path)); r.writeHead(200, {'Content-Type': data ? 'application/json' : TYPES[extname(path)] || 'application/octet-stream'}); r.end(body); } catch { r.writeHead(404); r.end(); }
  });
  await new Promise(r => server.listen(0, r));
  url = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });
async function open(path = '', {storage = {onboarded: '1'}, options = {}, status, subscribed} = {}) {
  const context = await browser.newContext(options), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route(/raw\.githubusercontent\.com/, r => r.abort());
  await context.route(/workers\.dev/, r => status ? r.fulfill({headers: {'Access-Control-Allow-Origin': '*'}, json: status}) : r.abort());
  await page.addInitScript(s => { if (!sessionStorage.set) { sessionStorage.set = '1'; for (const k in s) localStorage.setItem(k, s[k]); } }, storage);
  // A browser that already has an alerts subscription, without contacting a real push service.
  if (subscribed) await page.addInitScript(() => { PushManager.prototype.getSubscription = async () => ({endpoint: 'https://push.example/1'}); });
  await page.goto(url + path);
  if (!path.includes('.html')) await page.waitForFunction(() => /\d/.test(document.querySelector('#count').textContent));
  return {page, errors, count: async () => parseInt(await page.textContent('#count')), search: async q => { await page.fill('#hq', q); await page.press('#hq', 'Enter'); }};
}
const ticked = page => page.evaluate(() => [...document.querySelectorAll('#levels input:checked')].map(i => i.value));

test('the level chosen on the first visit is the level ticked for alerts', async () => {
  for (const level of ['student', 'entry', 'oneTwo', 'threePlus']) {
    const {page, errors} = await open('', {storage: {}});
    await page.click(`#ob-step1 [data-exp=${level}]`);
    await page.click('#ob-alerts');
    await page.waitForSelector('#enable.pulse');
    assert.deepEqual(await ticked(page), [level]);
    assert.deepEqual(errors, []);
    await page.context().close();
  }
});
test('nothing is ticked for someone who opens the alerts page directly', async () => {
  const {page} = await open('alerts.html');
  await page.waitForFunction(() => document.querySelectorAll('#cats input').length);
  assert.deepEqual(await ticked(page), []);
});
test('Hebrew search', async () => {
  const {search, count} = await open();
  for (const [q, n] of [['תל אביב', 1], ['אינטל', 1], ['אנבידיה', 3], ['בחיפה', 2], ['', 4]]) { await search(q); assert.equal(await count(), n, q); }
});
test('a shared job keeps the saved filters, and search works from it', async () => {
  const {page, search, count, errors} = await open('#j=' + code('intel:3'), {storage: {onboarded: '1', filters: 'exp=threePlus&reg=center'}});
  assert.equal(await count(), 1);
  assert.equal(await page.isVisible('#sharedbar'), true);
  await page.click('#showall');
  assert.equal(await page.inputValue('#reg'), 'center');
  assert.equal(await count(), 1); // the 3+ job in Giv'atayim
  assert.match(await page.evaluate(() => localStorage.filters), /exp=threePlus.*reg=center/);
  await page.click('#reset');
  assert.equal(await count(), 4);
  await page.evaluate(h => { location.hash = h; }, '#j=' + code('nvidia:1'));
  await page.waitForSelector('#sharedbar:not([hidden])');
  assert.equal(await count(), 1);
  await search('FPGA');
  assert.equal(await count(), 3);
  assert.equal(await page.isVisible('#sharedbar'), false);
  assert.deepEqual(errors, []);
});
test('a closed shared job still leads to the list', async () => {
  const {page, count} = await open('#j=nosuch');
  assert.equal(await count(), 0);
  await page.click('#showall');
  assert.equal(await count(), 4);
});
test('damaged browser storage does not stop the page', async () => {
  const {count, errors} = await open('', {storage: {onboarded: '1', saved: '{bad', opened: 'null'}});
  assert.equal(await count(), 4);
  assert.deepEqual(errors, []);
});
test('every page fits a small phone and loads without errors', async () => {
  for (const path of ['', 'alerts.html', 'sources.html', 'about.html', 'admin.html']) {
    const {page, errors} = await open(path, {options: {viewport: {width: 320, height: 640}}});
    await page.waitForLoadState('networkidle');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), path);
    assert.deepEqual(errors, [], path);
    await page.context().close();
  }
});
// Opens a page with the usage counter on (it ignores automatic browsers) and records what it sends.
async function counted(path, storage, reply = () => ({json: {ok: true}}), options = {}) {
  const context = await browser.newContext(options), page = await context.newPage(), sent = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route(/raw\.githubusercontent\.com/, r => r.abort());
  await context.route(/example\.com/, r => r.fulfill({body: 'ad'}));
  await context.route(/workers\.dev/, r => {
    const q = r.request(), headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type'};
    if (q.method() === 'OPTIONS') return r.fulfill({headers});
    if (q.method() === 'POST') sent.push([new URL(q.url()).pathname, q.postDataJSON()]);
    return r.fulfill({headers, ...reply(q.postDataJSON())});
  });
  await context.addInitScript(s => { Object.defineProperty(Navigator.prototype, 'webdriver', {get: () => false}); if (!localStorage.set) { localStorage.set = '1'; for (const k in s) localStorage.setItem(k, s[k]); } }, storage);
  await page.goto(url + path);
  return {page, sent, errors};
}
test('a visitor is reported once a day with one number, and an opened job once', async () => {
  const {page, sent, errors} = await counted('#j=' + code('nvidia:1'), {onboarded: '1', filters: 'exp=student'}, undefined, {viewport: {width: 1000, height: 800}});
  await page.waitForTimeout(3600);
  assert.equal(sent.length, 0); // open, but nobody touched it
  await page.mouse.move(200, 300);
  await page.waitForTimeout(3600);
  assert.equal(sent.length, 1);
  assert.deepEqual({...sent[0][1], v: 0}, {human: true, v: 0, level: 'student', kind: 'computer', source: 'shared-job'});
  await page.goto(url + 'about.html');
  await page.mouse.move(100, 200);
  await page.waitForTimeout(3600);
  assert.equal(sent.length, 1);
  await page.goto(url);
  for (let i = 0; i < 2; i++) { await page.click('.title'); await page.waitForTimeout(400); }
  assert.deepEqual(sent.filter(s => s[0] === '/open').map(s => s[1].job), ['nvidia:1']);
  assert.equal(new Set(sent.map(s => s[1].v)).size, 1);
  assert.deepEqual(errors, []);
});
test('the admin device is not counted', async () => {
  const {page, sent} = await counted('about.html', {isAdmin: '1'});
  await page.mouse.move(100, 200);
  await page.waitForTimeout(3600);
  assert.deepEqual(sent.filter(s => ['/visit', '/open'].includes(s[0])), []);
});
const NUMBERS = {unchecked: 24, recent: [{last: '2026-12-28', seen: '2026-12-28T17:20:00.000Z', kind: 'phone', source: 'direct', level: 'student', country: 'IL', days: 2, opened: 1}, {last: '2026-12-28', seen: null, kind: 'computer', source: 'other', level: null, country: null, days: 1, opened: 0}], since: '2026-12-26', today: 3, week: 5, month: 5, total: 5, returning: 2, openers: 4, daily: [{day: '2026-12-26', n: 4}, {day: '2026-12-27', n: 3}],
  levels: {student: 3, none: 2}, kinds: {phone: 4, computer: 1}, sources: {direct: 5}, jobs: [{job: 'nvidia:1', n: 3}, {job: 'gone:9', n: 2}], companies: [{company: 'nvidia', n: 3}],
  alerts: {total: 7, admins: 1, several: 2, levels: {student: 4, entry: 3, oneTwo: 1, threePlus: 1, all: 0}, allFields: 6, fields: {FPGA: 1}}};
test('the admin page asks for the code once and then shows the numbers', async () => {
  const {page, errors} = await counted('admin.html', {}, b => b?.adminPin === '1234' ? {json: {...NUMBERS, adminToken: 'key'}} : b?.adminToken === 'key' ? {json: NUMBERS} : {status: 403, json: {}}, {viewport: {width: 320, height: 640}});
  await page.fill('#stats input', 'bad'); await page.press('#stats input', 'Enter');
  await page.waitForSelector('text=קוד המנהל שגוי');
  await page.fill('#stats input', '1234'); await page.click('#stats .primary');
  await page.waitForSelector('.st-tiles');
  await page.reload();
  await page.waitForSelector('.st-tiles');
  const text = await page.textContent('#stats');
  assert.match(text, /סטודנטים4/);
  assert.match(text, /28\.12 19:20 · ישראל · טלפון.*2 ימי ביקור · משרות שנפתחו: 1/);
  assert.match(text, /FPGA Student · NVIDIA3/);
  assert.doesNotMatch(text, /gone|undefined|NaN/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  assert.deepEqual(errors, []);
});
test('a signed-in admin device can set a new code, typed twice', async () => {
  const {page, sent, errors} = await counted('admin.html', {adminToken: 'key'}, b => b?.newPin ? {json: {ok: true}} : {json: NUMBERS}, {viewport: {width: 320, height: 640}});
  await page.click('text="החלפת קוד"');
  const [first, again] = await page.locator('#stats .st-code input').all();
  await first.fill('12345'); await again.fill('12345'); await page.click('text=שמירת הקוד החדש');
  await page.waitForSelector('text=6 ספרות לפחות');
  await first.fill('654321'); await again.fill('654322'); await again.press('Enter');
  await page.waitForSelector('text=לא זהים');
  assert.equal(sent.filter(s => s[0] === '/pin').length, 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  await again.fill('654321'); await again.press('Enter');
  await page.waitForSelector('text=הקוד הוחלף');
  assert.deepEqual(sent.filter(s => s[0] === '/pin').map(s => s[1]), [{adminToken: 'key', newPin: '654321'}]);
  assert.equal(await first.isVisible(), false);
  assert.equal(await first.inputValue(), '');
  assert.deepEqual(errors, []);
});

test('the banner tip shows only on Android, once alerts are on', async () => {
  for (const [userAgent, on, shown] of [['Mozilla/5.0 (Linux; Android 16) Chrome/140', true, true], ['Mozilla/5.0 (Linux; Android 16) Chrome/140', false, false], ['Mozilla/5.0 (Windows NT 10.0) Chrome/140', true, false]]) {
    const {page, errors} = await open('alerts.html', {options: {userAgent}, status: {subscribed: on, groups: ['entry'], cats: []}, subscribed: true});
    await page.waitForFunction(() => document.querySelectorAll('#cats input').length);
    if (on) await page.waitForSelector('#test:not([hidden])'); else await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#android-banner'), shown);
    assert.deepEqual(errors, []);
    await page.context().close();
  }
});
test('a job that newly opened comes first, also when the company dates it months ago', async () => {
  const old = new Date(Date.now() - 200 * 86400000).toISOString(), before = DATA.jobs;
  DATA.jobs = [...before.map(j => ({...j, p: new Date(Date.now() - 86400000).toISOString()})), {...job(8, 'Old FPGA Engineer', 'Haifa, Israel', 'entry'), p: old}, {...job(9, 'Reopened FPGA Engineer', 'Haifa, Israel', 'entry'), p: old, o: now}];
  try {
    const {page, count} = await open();
    assert.match(await page.textContent('#list > :first-child'), /Reopened FPGA Engineer/);
    await page.evaluate(() => document.querySelector('[data-age="7"]').click());
    assert.equal(await count(), before.length + 1);
    await page.context().close();
  } finally { DATA.jobs = before; }
});
test('a wrong job is reported with one tap, and a failed report can be sent again', async () => {
  let fail = true;
  const {page, sent, errors} = await counted('#j=' + code('nvidia:1'), {onboarded: '1'}, () => ({json: {ok: !fail}}), {viewport: {width: 360, height: 740}});
  await page.waitForSelector('.card');
  assert.equal(await page.isVisible('.report-ask'), false); // folded card on a phone
  await page.click('.title');
  assert.equal(await page.isVisible('.report-choices'), false);
  await page.click('.report-ask');
  await page.click('[data-reason=level]');
  await page.waitForFunction(() => /לא נשלח/.test(document.querySelector('.report').textContent));
  fail = false;
  await page.click('[data-reason=level]');
  await page.waitForFunction(() => /תודה/.test(document.querySelector('.report').textContent));
  const reports = sent.filter(s => s[0] === '/report').map(s => s[1]);
  assert.equal(reports.length, 2);
  assert.deepEqual({...reports[1], v: 0}, {v: 0, job: 'nvidia:1', reason: 'level'});
  assert.equal(reports[0].v, reports[1].v);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  assert.deepEqual(errors, []);
});
test('"I applied" is offered only after a job was opened, and stays marked', async () => {
  for (const viewport of [{width: 1000, height: 800}, {width: 360, height: 700}]) {
    const {page, errors, count} = await open('', {options: {viewport}}), card = page.locator('.card', {hasText: 'RF Engineer'}), phone = viewport.width < 700;
    await page.context().route(/example\.com/, r => r.fulfill({body: 'ad'}));
    const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const openAd = async () => { const ad = page.waitForEvent('popup'); await card.locator('.title').click(); await (await ad).close(); };
    if (phone) await card.locator('.title').click(); // unfolds the row only
    await comeBack();
    assert.equal(await page.isVisible('#askbar'), false);
    assert.equal(await page.locator('.applybtn:visible').count(), 0);
    await openAd(); await comeBack();
    assert.match(await page.textContent('#askbar'), /RF Engineer.*Intel/);
    await page.click('#askno'); await comeBack();
    assert.equal(await page.isVisible('#askbar'), false);
    assert.equal(await card.locator('.applybtn').isVisible(), true);
    // Later, from the list itself and without unfolding the job; only next to the job that was opened.
    await page.reload();
    await page.waitForSelector('.applybtn:visible'); // the list is drawn a moment after the page loads
    assert.equal(await page.locator('.applybtn:visible').count(), 1);
    await card.locator('.applybtn').click();
    assert.match(await card.getAttribute('class'), /is-applied/);
    assert.equal(await card.evaluate(c => c.classList.contains('open')), false);
    if (phone) { assert.equal(await card.locator('.applybtn').isVisible(), false); await card.locator('.loc').click(); }
    await card.locator('.applybtn').click(); // undo
    await openAd();
    await page.reload(); // a phone may drop the page while the ad is open
    await page.click('#askyes');
    assert.match(await card.getAttribute('class'), /is-applied/);
    await page.reload();
    await page.check('#applied');
    assert.equal(await count(), 1);
    assert.equal(await page.isVisible('#askbar'), false);
    if (phone) await card.locator('.loc').click();
    await card.locator('.applybtn').click(); // undo
    assert.equal(await count(), 4);
    assert.equal(await page.isVisible('#appliedbox'), false);
    assert.deepEqual(errors, []);
    await page.context().close();
  }
});
test('several quick fields together, also with a level', async () => {
  const {page, count, errors} = await open(), press = q => page.click(`#qc [data-${q}]`);
  await press('q=RF'); assert.equal(await count(), 1);
  await press('q=FPGA'); assert.equal(await count(), 4);
  assert.match(await page.textContent('#fsum'), /RF \+ FPGA/);
  await press('exp=student'); assert.equal(await count(), 1);
  assert.match(await page.textContent('#qcshow'), /1/);
  await press('exp=student'); await press('q=FPGA'); assert.equal(await count(), 1);
  await page.click('#qcclear'); assert.equal(await count(), 4);
  assert.equal(await page.isVisible('#qcgo'), false);
  assert.deepEqual(errors, []);
});
test('the admin page shows how many reports came, what each says and whether it was handled', async () => {
  const until = new Date(Date.now() - 3600000).toISOString(), before = new Date(Date.now() - 7200000).toISOString();
  DATA.reports = {until, log: [{id: 'intel:3', reasons: ['field'], result: 'fixed', note: 'הועבר ל-RF', until}], jobs: {'intel:3': {t: 'RF Engineer', listed: true}, 'nvidia:1': {t: 'FPGA Student', listed: true}}};
  const flags = [{job: 'nvidia:1', reason: 'level', n: 2, last: now}, {job: 'intel:3', reason: 'field', n: 1, last: before}];
  const {page, errors} = await counted('admin.html', {adminToken: 'key'}, () => ({json: {...NUMBERS, flags}}), {viewport: {width: 320, height: 640}});
  await page.waitForSelector('text=דיווחים על משרות');
  const text = await page.textContent('#stats');
  assert.match(text, /דיווחים3ממתינים לבדיקה2טופלו1/);
  assert.match(text, /FPGA Student · NVIDIAרמת הניסיון לא נכונה \(2 גולשים\) · ⏳ ממתין.*RF Engineer · Intelהתחום לא נכון · ✅ תוקן: הועבר ל-RF/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  if (process.env.SHOT) { await page.setViewportSize({width: 390, height: 844}); await page.locator('#stats > div', {hasText: 'דיווחים על משרות'}).screenshot({path: process.env.SHOT}); }
  assert.deepEqual(errors, []);
});
