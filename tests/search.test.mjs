import {test} from 'node:test';
import assert from 'node:assert/strict';
import {REGIONS, haystack, queryTest} from '../site/search.js';
const job = (l, c = 'x', t = 'Verification Engineer', cat = ['Design Verification']) => haystack({id: c + ':1', t, l, c, cat, d: 'We perform tests'}, c);
const finds = (q, h) => queryTest(q)(h);
test('Hebrew city names find jobs whose location is in English', () => {
  for (const [q, l] of [['תל אביב', 'Tel Aviv-Yafo, Israel'], ['ת"א', 'TLV'], ['בתל אביב', 'Tel Aviv, Israel'], ['פתח תקווה', 'Petah Tikva, Israel'], ['פתח תקוה', 'Petach-Tikva'], ['יקנעם', "Yokne'am Illit, Israel"],
    ['גבעתיים', "Giv'atayim, Israel"], ['בחיפה', 'Haifa, Israel'], ['קרית גת', 'Kiryat Gat'], ['באר שבע', "Be'er Sheva"], ['רעננה', "Ra'anana"]]) assert.ok(finds(q, job(l)), `${q} -> ${l}`);
  assert.ok(!finds('חיפה', job('Tel Aviv, Israel')));
});
test('Hebrew company and field names', () => {
  assert.ok(finds('אנבידיה', job('Haifa', 'nvidia')) && finds('באינטל', job('Haifa', 'intel')) && finds('וריפיקציה חיפה', job('Haifa')));
  assert.ok(!finds('אינטל', job('Haifa', 'nvidia')));
});
test('short words stand alone; special characters are plain text', () => {
  assert.ok(!finds('rf', job('Haifa')));
  assert.ok(finds('rf', job('Haifa', 'x', 'RF Engineer', [])) && finds('c++', job('Haifa', 'x', 'C++ Developer', [])));
  assert.ok(!finds('"><img [(', job('Haifa')) && finds('', job('Haifa')) && finds('physical-design', job('Haifa', 'x', 'Physical Design Engineer', [])));
});
test('every known place belongs to a region', () => {
  const region = l => Object.keys(REGIONS).filter(k => REGIONS[k].test(l));
  for (const [l, k] of [["Giv'atayim, Israel", 'center'], ["Yokne'am Illit, Israel", 'north'], ['Yagur, Israel', 'north'], ['Ziporit, Israel', 'north'], ['Israel, Tel Hai', 'north'], ['Gedera, HaMerkaz, Israel', 'center'],
    ['Kfar-Netter, Israel', 'sharon'], ["Yizre'el, Israel", 'north'], ["Ra'ananna, Israel, Israel", 'sharon'], ['Northern area, Israel', 'north'], ['TLV', 'center'], ['South, Israel', 'south']]) assert.deepEqual(region(l), [k], l);
  assert.deepEqual(region('Israel'), []);
});
