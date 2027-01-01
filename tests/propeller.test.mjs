import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePropeller} from '../scraper/lib/drone-boards.mjs';

const section = (title, body, items) => `<section class="sec ap"><div class="wrap"><div><p class="kicker">${title}</p><h2 class="h-2">מה אנחנו מחפשים?</h2><p class="body">${body}</p></div><ul class="ruled">${items.map(i => `<li>${i}</li>`).join('')}</ul></div></section>`;

test('Propeller redesign: each opening is a section with the title as kicker', () => {
  const html = section('מדריך/ה הטסת רחפנים', 'העבודה במרכז הארץ.', ['ניסיון כמטיס – חובה.'])
    + section('Electronics Engineer', 'משרה במרכז הארץ לפיתוח מערכות אלקטרוניות לרחפנים.', ['B.Sc. בהנדסת חשמל', 'ניסיון בתכנון כרטיסים – יתרון']);
  const r = parsePropeller(html);
  assert.equal(r.complete, true);
  assert.equal(r.seenIds.length, 2);
  assert.equal(r.jobs.length, 1);
  assert.equal(r.jobs[0].title, 'Electronics Engineer');
  assert.match(r.jobs[0].location, /מרכז הארץ, ישראל/);
  assert.match(r.jobs[0].description, /B\.Sc/);
});

test('reads the late-December 2026 Propeller page', () => {
  const html = `<section><div class="mc-mlist-copy"><h2 class="h-1">מה אנחנו מחפשים?</h2><p class="lead">האקדמיה לרחפנים מגייסת מדריך/ה להטסת רחפנים, העבודה הינה במרכז הארץ.</p><ul class="mc-mlist"><li>ניסיון כמטיס חובה.</li></ul></div><div class="mc-mlist-copy"><p class="lead">החברה מגייסת מהנדס/ת אלקטרוניקה, העבודה במרכז הארץ.</p><ul><li>תואר בהנדסת חשמל</li></ul></div></section>`;
  const r = parsePropeller(html);
  assert.equal(r.total, 2);
  assert.deepEqual(r.seenIds, ['propeller:מדריך/ה-להטסת-רחפנים', 'propeller:מהנדס/ת-אלקטרוניקה']);
  assert.equal(r.jobs.length, 1);
  assert.equal(r.jobs[0].location, 'מרכז הארץ, ישראל');
});
