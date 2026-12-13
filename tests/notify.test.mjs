import {test} from 'node:test';
import assert from 'node:assert/strict';
import {topicsFor, quietNow} from '../scraper/notify.mjs';
test('topics per level and field, plus "all"', () => {
  const t = topicsFor({g: ['entry', 'oneTwo'], cat: ['Design Verification']});
  assert.ok(t.includes('eejobil-entry') && t.includes('eejobil-entry-designverification') && t.includes('eejobil-onetwo') && t.includes('eejobil-all'));
});
test('quiet hours use Israel time', () => {
  assert.equal(quietNow(Date.parse('2026-12-13T21:30:00Z')), true);  // 23:30 Israel
  assert.equal(quietNow(Date.parse('2026-12-13T10:00:00Z')), false); // 12:00 Israel
});
