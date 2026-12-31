import test from 'node:test';
import assert from 'node:assert/strict';
import {classify, experienceGroups, jobExcerpt, plain} from '../scraper/lib/matching.mjs';
import {parseAstronautics, parseToga} from '../scraper/lib/company-adapters.mjs';
import {extractExperience, mandatoryRequirements} from '../scraper/lib/experience.mjs';
import {degreeStatus} from '../scraper/lib/degree.mjs';

const EE = 'B.Sc. in Electrical Engineering';
const listed = (title, description) => classify({title, description, detailComplete: true}).fit !== 'irrelevant';
const years = text => { const {minYears, maxYears, experienceConflict} = extractExperience(mandatoryRequirements(text)); return [minYears, maxYears, experienceConflict]; };

test('trades and office roles stay out even when the ad mentions control, power or electronics', () => {
  const body = 'עבודה עם הספק, בקרה ובדיקות במפעל אלקטרוניקה. תואר ראשון בהנדסת חשמל - יתרון';
  for (const title of ['חרט.ת CNC', 'מפעיל.ת CNC', 'פלנר.ית - החלפה לחלד', 'קניין.ית לתחום האלקטרוניקה', 'מנהל.ת חוזים והתקשרויות אסטרטגיות', 'ממונה.ת EHS בטיחות וסביבה',
    'מנהל.ת צוות תפ"י', 'מנהל.ת פרויקטי בינוי ותשתיות', 'מתכנן.ת פיתוח מכאני', 'איש.ת אחזקת מכונות', 'PMO', 'UAV Pilot']) assert.equal(listed(title, body), false, title);
});
test('software and IT operations stay out, hardware titles with the same words stay in', () => {
  const body = `${EE}. Work with firmware, FPGA and embedded systems.`;
  for (const title of ['DevOps Engineer', 'Senior Site Reliability Engineer', 'Senior Backend Software Engineer', 'iOS Software Engineer', 'Cloud System Engineer - Microsoft 365']) assert.equal(listed(title, body), false, title);
  for (const title of ['Senior Hardware Security Architect', 'Senior Design Verification Engineer, Google Cloud', 'Senior Backend Design Engineer', 'VLSI Backend Team Leader', 'מרכיב.ה אלקטרומכאני', 'Electro-Mechanical Engineer']) assert.equal(listed(title, body), true, title);
});
test('an ad that asks for no electrical degree needs a technical title, not just a passing word', () => {
  const body = 'You will work next to our embedded and RF teams.';
  assert.equal(listed('Brand Designer', body), false);
  assert.equal(listed('Senior AI Engineer', body), false);
  assert.equal(listed('Board Testing Engineer', body), true);
  assert.equal(listed('Layout Design Team Leader', 'PCB layout'), true);
});
test('web test automation is not industrial automation', () => {
  assert.equal(listed('Senior Automation Engineer', 'UI automation with Playwright and Selenium for a bank.'), false);
  assert.equal(listed('Automation Engineer', 'PLC programming, motion control. Selenium is a plus. Electrical engineering degree.'), true);
});
test('electrical engineering jobs that were hidden are listed', () => {
  assert.equal(listed('Test & Characterization Engineer', 'Characterize memory devices in the lab.'), true);
  assert.equal(listed('Package Layout Senior Principal Engineer', EE), true);
  assert.equal(listed('GNC and Mission Analysis Lead', 'B.Sc. in Aerospace, Mechanical, Electrical Engineering'), true);
  assert.equal(listed('Program Manager - Electronic Warfare', 'B.Sc. degree in Engineering'), true);
  assert.equal(degreeStatus("Bachelor's degree in Engineering (any discipline)"), 'ee');
  assert.equal(degreeStatus('B.A./B.Sc. in Engineering Science or equivalent experience'), 'ee');
  assert.equal(degreeStatus("Bachelor's degree in Software Engineering (any university)"), 'other');
});
test('years of experience are read in the ways employers write them', () => {
  assert.deepEqual(years('8+ overall years of experience, 3+ years of leading a team'), [8, null, false]);
  assert.deepEqual(years('5 or more years of experience in RF system design'), [5, null, false]);
  assert.deepEqual(years('Electronics Engineer. 5+ years of board design.'), [5, null, false]);
  assert.deepEqual(years('3 שנים ומעלה ניסיון בפיתוח כלי מבדקים'), [3, null, false]);
  assert.deepEqual(years('מהנדס/ת תהליך עם ותק של יותר מ-4 שנים. ניסיון ב-FAB הוא יתרון משמעותי.'), [4, null, false]);
  assert.deepEqual(years("Bachelor's degree in Electrical Engineering or a related field, with 12+ years in embedded or Linux software."), [12, null, false]);
  assert.deepEqual(years("At least 2 years' experience in multidisciplinary systems - Defense industry an advantage"), [2, null, false]);
  assert.deepEqual(years('Requirements – Must Have\n3-7 years of experience in pre-sale\nRequirements – Advantages\n10 years of experience in RF'), [3, 7, false]);
  assert.deepEqual(years('0–3 years of industry experience in hardware design Nice to Have\nSystemVerilog'), [0, 3, false]);
});
test('experience that is only an advantage stays optional', () => {
  assert.equal(years('Experience in integration – an advantage\n3 years of experience in radar – a strong advantage')[0], null);
  assert.equal(extractExperience('Previous experience in the semiconductor industry – a strong advantage').qualitative, false);
  assert.equal(years('3-5 שנות ניסיון בבדיקת מעגלים - יתרון')[0], null);
});
test('a leadership range does not contradict the technical minimum', () => {
  assert.deepEqual(years('7+ years of experience in DFT design\n1-3 years of experience in leadership or management roles'), [7, null, false]);
  assert.equal(years('7+ years of experience in DFT design\nup to 3 years of experience in verification')[2], true);
});
test("a board's graduate tag does not override required years", () => {
  const job = {title: 'Analog Designer', careerLevel: 'graduate', detailComplete: true};
  assert.deepEqual(experienceGroups(classify({...job, description: `${EE}\n1-3 years of experience in analog design`})), ['oneTwo', 'threePlus']);
  assert.equal(classify({...job, description: EE}).fit, 'entry');
});
test('HTML that arrives escaped is removed like any other', () => {
  assert.equal(plain('&lt;ul&gt;&lt;li&gt;&lt;strong&gt;RTL&lt;/strong&gt; design&lt;/li&gt;&lt;/ul&gt;'), 'RTL design');
  assert.equal(plain('&amp;lt;p class=&amp;quot;x&amp;quot;&amp;gt;3&amp;ndash;5 years&amp;lt;/p&amp;gt;'), '3–5 years');
  assert.equal(plain('noise <5 mV and gain >10 dB'), 'noise <5 mV and gain >10 dB');
  assert.equal(plain('R&amp;D &unknown; team'), 'R&D &unknown; team');
});
test('the job card shows the requirements, not the company introduction', () => {
  assert.equal(jobExcerpt({description: 'About us: a global leader.\nRequirements:\nB.Sc. in Electrical Engineering and strong lab skills\nNice to have:\nPython'}), 'B.Sc. in Electrical Engineering and strong lab skills');
  const role = 'Design and test the power supplies of our next product, from the schematic to the first units in the lab.';
  assert.equal(jobExcerpt({description: `Acme is a global leader.\nAbout the role\n${role}`}), role);
});
test('an advantage tag at the end of a list covers the whole list', () => {
  const ad = lines => classify({title: 'System Engineer', detailComplete: true, description: `Requirements:\nB.Sc. in Electrical Engineering\n${lines}`});
  assert.equal(ad('Experience in development or operation of radar systems, SIGINT systems, or intelligence systems - Advantage').fit, 'entry');
  assert.equal(ad('Proven experience in radar systems, SIGINT systems, or intelligence systems - Advantage').fit, 'experienced');
  assert.equal(ad('Experience in radar systems, and knowledge of Python - Advantage').fit, 'experienced');
  assert.equal(ad('3+ years of experience in radar systems, SIGINT systems, or intelligence systems - Advantage').minYears, 3);
});
test('a general student job that asks for electrical engineering students is listed', () => {
  const description = 'מי מתאים להצטרף?\nסטודנטיות וסטודנטים לתואר בהנדסת חשמל ואלקטרוניקה, הנדסת מכונות ופיזיקה';
  assert.equal(classify({title: 'R&D Student', detailComplete: true, description}).fit, 'student');
  assert.equal(classify({title: 'Software Student', detailComplete: true, description: 'B.Sc. student in Computer Science'}).fit, 'irrelevant');
  assert.equal(classify({title: 'סטודנט.ית לרווחה', detailComplete: true, description}).fit, 'irrelevant');
});
test('hardware and board design: the field needs a board or electronics title, or an ad about designing boards', () => {
  const board = (title, description) => classify({title, description: `${EE}\n${description}`, detailComplete: true}).fields.includes('Board Design');
  const passing = 'Work with embedded teams and hardware engineers to design the next generation. Validation of RTL.';
  for (const title of ['AI Software Engineer', 'Machine Learning Engineer', 'Senior C++ Software Engineer', 'ML Research Engineer', 'Senior Chip Architect', 'Machine Learning Hardware Architect', 'Hardware Verification Engineer', 'Electronic Warfare Team Leader']) assert.equal(board(title, passing), false, title);
  for (const title of ['Hardware Engineer', 'Board Design Engineer', 'HW Lead Engineer', 'Electronics Engineer', 'PCB Layout Designer', 'Signal Integrity Engineer', 'Hardware and Software System Engineer', 'Hardware Systems Architect',
    'מהנדס.ת פיתוח חומרה', 'מהנדס/ת אלקטרוניקה', 'מהנדס/ת חומרה – התמחות ב Firmware', 'ASIC Board Design Engineer']) assert.equal(board(title, passing), true, title);
  const design = 'Board design from schematics to PCB layout, with Altium.';
  assert.equal(board('Development Engineer', design), true);
  assert.equal(board('Development Engineer', 'Read schematics, firmware validation.'), false);
  assert.equal(board('Senior RF Engineer', design), true);
  assert.equal(board('Embedded Software Engineer', design), false);
});
test('a software job whose ad only says "hardware" is not listed; a chip architect goes to chip design', () => {
  const passing = 'Our hardware engineers and software engineers work together.';
  assert.equal(listed('Senior Software Engineer', `${EE}\n${passing}`), false);
  assert.deepEqual(classify({title: 'Hardware Architect, Deep Learning', description: `${EE}\n${passing}`, detailComplete: true}).fields, ['Logic Design']);
});
test('Hardware Engineer and Board Design Engineer roles are apart from technicians, testers and production', () => {
  const fields = title => classify({title, description: `${EE}\nElectronic boards, PCB and schematics.`, detailComplete: true}).fields;
  for (const title of ['Hardware Engineer', 'Senior Board Design Engineer', 'R&D Hardware Engineer', 'Hardware System Engineer', 'מהנדס.ת חומרה בהנדסת הייצור', 'Board Design Manager']) assert.deepEqual([fields(title).includes('Board Design'), fields(title).includes('Electronics Lab')], [true, false], title);
  for (const title of ['Electronics Technician', 'Board Design Tester', 'Hardware Validation Engineer', 'NPI Engineer', 'Failure Analysis Hardware Engineer', 'Hardware Manufacturing Integrator', 'הנדסאי.ת בדיקות כרטיסים אלקטרוניים', 'הנדסאי/ת חומרה', 'מלחימ/ה']) assert.deepEqual([fields(title).includes('Board Design'), fields(title).includes('Electronics Lab')], [false, true], title);
  const pc = classify({title: 'טכנאי/ת PC', description: 'טיפול בתקלות חומרה ותוכנה', detailComplete: true});
  assert.equal(pc.fit, 'irrelevant');
});
test('a job is sorted by what its ad is about, not by every field it mentions', () => {
  const fields = (title, body) => classify({title, description: `${EE}\n${body}`, detailComplete: true}).fields;
  const passing = 'Work with the verification, physical design, DFT and post-silicon teams.';
  assert.deepEqual(fields('WiFi FW Engineer', `Develop firmware for wireless chips.\nFirmware debug in C.\nKnowledge of WiFi and RF.\nWiFi standards.\n${passing}`), ['Embedded', 'RF / Communications']);
  assert.equal(fields('Senior VLSI Engineer', passing).length, 1);
  assert.ok(!fields('Quality Automation Engineer', 'Test plans and validation.').includes('Control / Robotics'));
  assert.ok(fields('Automation Engineer', 'PLC and motion control.').includes('Control / Robotics'));
});
test('NPI, production quality and calibration roles for electrical people are listed; mechanical and legal ones are not', () => {
  for (const title of ['New Product Introduction (NPI) Engineer', 'Production Quality Engineer', 'Assembly & Calibration Technician', 'טכנאי/ת ציוד']) assert.deepEqual(classify({title, description: EE, detailComplete: true}).fields, ['Electronics Lab'], title);
  for (const title of ['Mechanical NPI Engineer', 'Structural Engineer', 'יועץ.ת משפטי.ת בתחום האנרגיה', 'Site Reliability Engineer']) assert.equal(listed(title, EE), false, title);
});
test('Toga: open jobs from its careers page; an ad left untouched for a year is dropped', () => {
  const row = {jobId: 354, jobTitle: 'Senior HW Architect', openDate: '2026-11-24T14:37:00', updateDate: '2026-12-30T09:38:00', locationAddress: 'Hod Hasharon \\ Haifa', requirements: '&lt;div&gt;BSc in Electrical Engineering&lt;/div&gt;', skills: 'Design of networking chips and hardware architecture for the next generation of our products.'};
  const {jobs, total} = parseToga([row, {...row, jobId: 9, updateDate: '2024-10-14T00:00:00'}], Date.parse('2026-12-31'));
  assert.equal(total, 2);
  assert.deepEqual(jobs.map(j => [j.id, j.location, j.requirements]), [['toga:354', 'Hod Hasharon / Haifa, Israel', 'BSc in Electrical Engineering']]);
  assert.throws(() => parseToga({}));
});
test('Astronautics: every job in the one text of its careers page is read apart', () => {
  const html = '<body><p>Careers</p><h2>מהנדס חומרה</h2><p>תיאור התפקיד:</p><p>Board Design, פיתוח אינטגרציה ובדיקות לכרטיסים אלקטרוניים מרובי שכבות במערכות אוויוניקה, מהאפיון ועד הייצור.</p><p>תואר ראשון בהנדסת אלקטרוניקה - חובה</p><p>להגשת מועמדות:</p><p>jobs@example.com</p><h2>מהנדס מכאניקה</h2><p>תיאור התפקיד:</p><p>תכן מכני</p><p>להגשת מועמדות:</p><p>About us</p></body>';
  const {jobs, complete} = parseAstronautics(html);
  assert.equal(complete, true);
  assert.deepEqual(jobs.map(j => j.title), ['מהנדס חומרה', 'מהנדס מכאניקה']);
  assert.match(jobs[0].description, /^תיאור התפקיד:[\s\S]*חובה$/);
  assert.ok(classify(jobs[0]).fields.includes('Board Design'));
  assert.throws(() => parseAstronautics('<body>no jobs</body>'));
});
test('a command and control systems engineer belongs to Systems; a data automation developer is not a control engineer', () => {
  assert.ok(classify({title: 'מהנדס/ת מערכות שו"ב', description: EE, detailComplete: true}).fields.includes('Systems'));
  assert.ok(!classify({title: 'מפתח/ת לצוות DATA ואוטומציה', description: EE, detailComplete: true}).fields.includes('Control / Robotics'));
});
test('embedded jobs that ask only for a computer science degree are listed under Embedded alone', () => {
  const cs = (title, degree = 'B.Sc. in Computer Science') => classify({title, description: `${degree}\n3+ years of experience in RF, FPGA and firmware`, detailComplete: true});
  const job = cs('Embedded Software Engineer - Wireless Test Automation');
  assert.deepEqual([job.fit, job.fields, job.relatedFields], ['experienced', ['Embedded'], []]);
  assert.equal(cs('FPGA Design Engineer').fit, 'irrelevant');
  assert.equal(cs('Simulator Engineer').fit, 'irrelevant');
  assert.equal(cs('Embedded Engineer', 'B.Sc. in Mechanical Engineering').fit, 'irrelevant');
});
