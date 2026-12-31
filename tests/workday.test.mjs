import test from 'node:test';
import assert from 'node:assert/strict';
import {collectWorkday, isWorkday} from '../scraper/lib/workday.mjs';
import {runWorkdayLane, workdayOrder, workdayRetryAt} from '../scraper/lib/workday-lane.mjs';
import {collectIAIPublic} from '../scraper/lib/rafael.mjs';

const NOW = Date.parse('2026-12-31T08:00:00Z');
const source = {id: 'x', host: 'https://x.wd1.myworkdayjobs.com', tenant: 'x', board: 'B'};
const api = 'https://x.wd1.myworkdayjobs.com/wday/cxs/x/B';
const row = n => ({title: 'Hardware Engineer ' + n, externalPath: `/job/Haifa/Hardware-Engineer_R${n}`, locationsText: 'Haifa, Israel', postedOn: 'Posted Today'});
const country = [{facetParameter: 'country', values: [{id: 'il', descriptor: 'Israel', count: 2}]}];
function site({facets = country, rows = [row(1), row(2)], fail = () => false} = {}) {
  const calls = [];
  const getJSON = async (url, body) => {
    calls.push({url, body});
    if (fail(calls.length, url, body)) throw new Error('המקור החזיר HTTP 429');
    if (url !== api + '/jobs') return {jobPostingInfo: {jobDescription: 'Design boards. BSc in Electrical Engineering.', jobReqId: 'R', startDate: '2026-12-30'}};
    if (!Object.keys(body.appliedFacets).length) return {total: 500, jobPostings: [], facets};
    const known = JSON.stringify(facets).includes(Object.values(body.appliedFacets)[0][0]);
    const list = known ? rows : [];
    return {total: list.length, jobPostings: list.slice(body.offset, body.offset + 20), facets};
  };
  return {calls, run: (extra = {}) => collectWorkday({...source, ...extra}, {getJSON, isRelevant: t => /engineer/i.test(t), now: NOW})};
}

test('Workday: a remembered filter and known texts make a full scan one request', async () => {
  const first = site(), a = await first.run();
  assert.equal(a.complete, true); assert.equal(a.jobs.length, 2); assert.equal(first.calls.length, 4);
  const next = site(), b = await next.run({existingJobs: a.jobs, workdayHint: a.workdayHint});
  assert.equal(next.calls.length, 1);
  assert.equal(b.complete, true); assert.equal(b.jobs[0].description, a.jobs[0].description);
});
test('Workday: an outdated filter is looked up again instead of closing all jobs', async () => {
  const s = site(), r = await s.run({workdayHint: {board: api, country: {parameter: 'country', ids: ['old']}, at: new Date(NOW).toISOString()}});
  assert.equal(r.jobs.length, 2); assert.deepEqual(r.workdayHint.country.ids, ['il']);
});
test('Workday: a refused text keeps the list complete and stops further requests', async () => {
  const s = site({fail: (n, url) => url !== api + '/jobs'}), r = await s.run();
  assert.equal(r.complete, true); assert.equal(r.rateLimited, true); assert.equal(r.pendingDetails, true);
  assert.equal(r.jobs.length, 2); assert.equal(s.calls.length, 3);
});
test('Workday: a refused list is an error, never an empty board', async () => {
  await assert.rejects(site({fail: () => true}).run(), /429/);
  const many = Array.from({length: 30}, (_, i) => row(i));
  await assert.rejects(site({rows: many, fail: (n, url, body) => body?.offset === 20}).run(), /429/);
});
test('Workday: an office known only by its ISR code is included', async () => {
  const facets = [{facetParameter: 'locations', values: [{id: 'naz', descriptor: 'ISR-Nazareth-Har Hakfitsa St', count: 1}, {id: 'us', descriptor: 'USA-IL-Lisle SO', count: 2}]}];
  assert.deepEqual((await site({facets}).run()).workdayHint.country.ids, ['naz']);
});
test('Workday lane: one board at a time, and it stops after two refusals', async () => {
  const order = ['a', 'b', 'c', 'd'].map(id => ({id})), asked = [];
  let active = 0;
  const waiting = await runWorkdayLane(order, async s => { assert.equal(++active, 1); asked.push(s.id); await null; active--; return s.id === 'b' ? {message: 'ok'} : {message: 'HTTP 429'}; }, {sleep: async () => {}});
  assert.deepEqual(asked, ['a', 'b', 'c']); assert.deepEqual(waiting.map(s => s.id), ['d']);
});
test('Workday lane: boards wait their turn, and boards with open jobs come sooner', () => {
  const ago = m => new Date(NOW - m * 60000).toISOString();
  const prev = {fresh: {state: 'ok', checkedAt: ago(40)}, empty: {state: 'ok', checkedAt: ago(120), lastSuccessAt: ago(120)}, jobs: {state: 'error', checkedAt: ago(60), lastSuccessAt: ago(300)}, stuck: {state: 'error', checkedAt: ago(30), lastSuccessAt: ago(2000)}, asked: {state: 'error', checkedAt: ago(200), nextRetryAt: ago(-5)}};
  const order = workdayOrder(Object.keys(prev).map(id => ({id})), prev, id => id === 'jobs', NOW).map(s => s.id);
  assert.deepEqual(order, ['stuck', 'jobs', 'empty']);
  assert.equal(workdayRetryAt({retryAt: new Date(NOW + 5 * 3600000).toISOString()}, NOW), new Date(NOW + 5 * 3600000).toISOString());
  assert.equal(isWorkday({type: 'workday', url: 'https://nvidia.wd5.myworkdayjobs.com/x', resolved: {kind: 'eightfold'}}), false);
});
test('IAI: suitable jobs from its public Drushim page, and a changed page is an error', async () => {
  const page = props => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({props: {pageProps: props}})}</script>`;
  const name = 'התעשייה האווירית';
  const jobs = [{id: '1', title: 'מהנדס/ת אלקטרוניקה', companyName: name, jobUrl: '/job/1/a/'}, {id: '2', title: 'מרכיב/ה מערכות מכאניות', companyName: name, jobUrl: '/job/2/b/'}];
  const read = async url => url.includes('/job/')
    ? page({job: {...jobs[url.includes('/job/1') ? 0 : 1], description: [url.includes('/job/1') ? 'תכנון כרטיסים אלקטרוניים ובדיקות מעבדה למערכות מוטסות' : 'הרכבה מכאנית של חלקי מטוס לפי שרטוט בקו הייצור'], requirements: ['תואר ראשון בהנדסת חשמל ואלקטרוניקה']}})
    : page({profile: {name, jobs}});
  const r = await collectIAIPublic(read);
  assert.ok(r.jobs.some(j => j.id === 'iai:drushim-1' && j.url === 'https://www.drushim.co.il/job/1/a/'));
  assert.equal(r.complete, false); assert.equal(r.seenIds.length, 2);
  await assert.rejects(collectIAIPublic(async () => page({profile: {name: 'אחר', jobs: []}})), /השתנה/);
});
