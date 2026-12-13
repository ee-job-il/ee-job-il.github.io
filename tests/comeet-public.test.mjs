import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageData, boardUrl} from '../scraper/lib/comeet-public.mjs';
test('reads page data with nested brackets and strings', () => {
  const html = '<script>COMPANY_DATA = {"a":1};\n COMPANY_POSITIONS_DATA = [{"name":"RF [Lab] Engineer","x":"}]\\""}];\n POSITION_DATA = null;</script>';
  assert.deepEqual(pageData(html, 'COMPANY_POSITIONS_DATA'), [{name: 'RF [Lab] Engineer', x: '}]"'}]);
  assert.equal(pageData(html, 'POSITION_DATA'), null);
});
test('only accepts public comeet board urls', () => {
  assert.equal(boardUrl('https://www.comeet.com/jobs/arbe/C6.001'), 'https://www.comeet.com/jobs/arbe/C6.001');
  assert.throws(() => boardUrl('https://evil.example/jobs/arbe/C6.001'));
});
