import test from 'node:test';
import assert from 'node:assert/strict';
import {parseYael} from '../scraper/lib/engineering-services.mjs';

const card = (kind, id, title) => `<div class="job_item"><div class="job_title">${title}</div><div class="more_info"><span>מספר משרה: ${id}</span><span>מיקום: חיפה</span></div><div data-copy="https://yaelgroup.com/jobs/${kind}/${id}/"></div><div class="job_description">${'תיאור התפקיד: בדיקות חשמליות לכרטיסים אלקטרוניים. '.repeat(3)}</div></div>`;

test('Yael board without the staffing (korn_order) part is not a complete listing', () => {
  assert.equal(parseYael(card('order', '1', 'מנהל/ת חשבונות')).complete, false);
  const full = parseYael(card('order', '1', 'מנהל/ת חשבונות') + card('korn_order', '2', 'הנדסאי אלקטרוניקה - בדיקות חשמליות'));
  assert.equal(full.complete, true);
  assert.equal(full.jobs.length, 1);
});
