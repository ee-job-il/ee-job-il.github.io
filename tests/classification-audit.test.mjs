// Cases found in the full check of 23.12.2026.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify, experienceGroups} from '../scraper/lib/matching.mjs';
import {isEngineeringTitle} from '../scraper/lib/discovery.mjs';
import {markDuplicates} from '../scraper/lib/job-tools.mjs';
const EN = 'Requirements:\nB.Sc in Electrical Engineering\n', HE = 'דרישות:\nתואר ראשון בהנדסת חשמל\n';
const run = (title, description) => { const r = classify({title, description, detailComplete: true}); return {...r, g: experienceGroups({...r, description})}; };
test('years about the company are not a requirement', () => {
  assert.equal(run('Embedded Engineer', 'With 20 years of DC leadership and deep expertise in power electronics, we are positioned to lead.\n' + EN + '2-6 years experience in embedded systems').minYears, 2);
});
test('requirement lines that open with the years', () => {
  for (const [line, min] of [['5+ years in system engineering', 5], ['• 3+ years of board design', 3], ['+5 years in VLSI engineering', 5], ['At least 8 years in network operations', 8], ['1.5 years of experience', 1], ['At least 18 months of experience', 1]])
    assert.equal(run('FPGA Engineer', EN + line).minYears, min, line);
  assert.equal(run('Hardware Student', EN + '2 years of studies remaining until graduation').minYears, null);
});
test('Hebrew ranges and "no experience needed"', () => {
  for (const [line, min, max] of [['שנה-שנתיים ניסיון', 1, 2], ['ניסיון של שנה עד שלוש שנים', 1, 3]]) { const r = run('FPGA Engineer', HE + line); assert.deepEqual([r.minYears, r.maxYears], [min, max], line); }
  for (const line of ['לא נדרש ניסיון', 'ללא צורך בניסיון']) assert.deepEqual(run('FPGA Engineer', HE + line).g, ['entry'], line);
});
test('plain electrical titles are listed; warehouse and welfare roles are not', () => {
  assert.deepEqual(run('Electrical Engineer', EN + 'Knowledge of circuits and lab equipment').g, ['entry']);
  assert.deepEqual(run('מהנדס/ת חשמל', HE + '3 שנות ניסיון').g, ['threePlus']);
  for (const t of ['מחסנאי.ת', 'סטודנט.ית לרווחה', 'IT Infrastructure Expert']) assert.equal(run(t, 'FPGA and RF systems').fit, 'irrelevant', t);
});
test('mentioning students in the ad does not make a student job', () => {
  assert.deepEqual(run('FPGA Engineer', EN + '5+ years of experience. Must be able to guide student projects').g, ['threePlus']);
});
test('student, technician and algorithm titles are read', () => {
  for (const t of ['Algorithm Student', 'V&V Student', 'Debug Technician', 'סטודנט/ית לפיתוח', 'DSP Software Team Leader']) assert.ok(isEngineeringTitle(t), t);
  for (const t of ['Payroll Accountant', 'Product Manager', 'International Sales']) assert.ok(!isEngineeringTitle(t), t);
});
test('an open job is never hidden as a copy of a closed one', () => {
  const j = {sourceId: 'x', url: 'https://a.b/1', title: 'RF Engineer', location: 'Haifa'};
  const [closed, open] = markDuplicates([{...j, id: 'old', status: 'missing'}, {...j, id: 'new', status: 'open'}]);
  assert.equal(open.duplicateOf, null);
  assert.equal(closed.duplicateOf, 'new');
});
