import {loadData} from './data-source.js';
import {reportsPart} from './admin-reports.js';
import {PUSH_URL} from './push-config.js';
// Usage numbers on the admin page. Only a device with the admin code (or its saved key) gets them from the server.
const box = document.getElementById('stats');
const el = (tag, cls, ...content) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...content); return e; };
const he = n => Number(n || 0).toLocaleString('he-IL');
const date = day => new Date(day + 'T12:00:00Z').toLocaleDateString('he-IL', {day: 'numeric', month: 'numeric'});
const LEVELS = {student: 'סטודנטים', entry: 'בוגרים / ללא ניסיון', oneTwo: '1–2 שנים', threePlus: '3 שנים ומעלה', all: 'כל המשרות', unspecified: 'נדרש ניסיון, בלי מספר שנים', unknown: 'ניסיון לא ברור', blocked: 'לא סווגו', none: 'לא בחרו רמה'};
const KINDS = {phone: 'טלפון או טאבלט (דפדפן)', app: 'אייקון במסך הבית', computer: 'מחשב'};
const SOURCES = {direct: 'ישירות (או לא ידוע)', 'shared-job': 'קישור למשרה ששיתפו', 'shared-site': 'קישור לאתר ששיתפו', google: 'גוגל', linkedin: 'לינקדאין', facebook: 'פייסבוק / אינסטגרם', whatsapp: 'וואטסאפ', telegram: 'טלגרם', other: 'אתר אחר'};

const tile = (label, n, note) => el('div', 'st-tile', el('span', '', label), el('b', '', he(n)), el('small', '', note || ''));
const section = (title, note, ...content) => el('section', 'alog', el('h3', '', title), ...(note ? [el('p', 'muted', note)] : []), ...content);
// One row per group: name, bar, number.
function bars(rows) {
  if (!rows.some(r => r[1])) return el('p', 'muted', 'אין עדיין נתונים.');
  const max = Math.max(...rows.map(r => r[1])), list = el('ul', 'st-bars');
  for (const [label, n] of rows) {
    const name = el('span', 'st-name', label), fill = el('i'); name.dir = 'auto'; fill.style.width = n / max * 100 + '%';
    list.append(el('li', '', name, el('span', 'st-track', fill), el('b', '', he(n))));
  }
  return list;
}
const named = (names, counts) => Object.keys(names).filter(k => counts[k]).map(k => [names[k], counts[k]]).sort((a, b) => b[1] - a[1]);
// Visitors per day, oldest on the left. Touching or focusing a column shows its number.
function daily(days) {
  const max = Math.max(1, ...days.map(d => d.n)), says = d => `${date(d.day)}: ${he(d.n)} מבקרים`;
  const read = el('p', 'st-read', says(days.at(-1))), cols = el('div', 'st-cols'); cols.dir = 'ltr';
  for (const d of days) {
    const fill = el('i'), b = el('button', '', fill); b.type = 'button'; b.setAttribute('aria-label', says(d)); fill.style.height = d.n / max * 100 + '%';
    for (const e of ['pointerenter', 'focus', 'click']) b.addEventListener(e, () => { read.textContent = says(d); });
    cols.append(b);
  }
  const axis = el('div', 'st-axis', el('span', '', date(days[0].day)), el('span', '', days.length > 1 ? date(days.at(-1).day) : '')); axis.dir = 'ltr';
  for (const part of [cols, axis]) part.style.maxWidth = Math.max(80, days.length * 28) + 'px';
  return el('div', '', read, cols, axis);
}

// The latest devices, one line each, so it is clear what the totals are made of.
const regions = new Intl.DisplayNames(['he'], {type: 'region'}), time = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit'});
const country = c => { try { return c === '??' || c === 'T1' || c === 'XX' ? 'מדינה לא ידועה' : regions.of(c); } catch { return c; } };
const visitor = d => el('li', '', [d.seen ? `${date(d.last)} ${time.format(new Date(d.seen))}` : date(d.last), d.country ? country(d.country) : 'לא נבדק, לא נספר', KINDS[d.kind], SOURCES[d.source], LEVELS[d.level || 'none'], d.days > 1 && `${he(d.days)} ימי ביקור`, d.opened && `משרות שנפתחו: ${he(d.opened)}`].filter(Boolean).join(' · '));

async function show(s) {
  const [jobs, sources, meta] = await Promise.all(['jobs', 'sources', 'meta'].map(n => loadData(n).catch(() => null)));
  const company = new Map((sources || []).map(x => [x.id, x.name])), title = new Map((jobs || []).map(j => [j.id, j.t]));
  const field = new Map((meta?.categories || []).map(c => [c.id, c.label])), a = s.alerts;
  const reports = s.flags ? await reportsPart(s.flags).catch(() => null) : null; // a problem here must not hide the numbers
  const share = n => s.month ? ` (${Math.round(n / s.month * 100)}%)` : '';
  box.replaceChildren(
    el('h2', '', 'מבקרים באתר'),
    el('p', 'muted', s.since ? `נספר מאז ${date(s.since)}. כל מכשיר נספר פעם אחת, גם אם נכנס הרבה פעמים.` : 'הספירה התחילה, ועוד לא נרשמו מבקרים.'),
    el('div', 'st-tiles', tile('היום', s.today), tile('7 ימים', s.week), tile('30 ימים', s.month), tile('סך הכול', s.total)),
    ...(s.unchecked ? [el('p', 'muted', `עוד ${he(s.unchecked)} מכשירים נרשמו לפני 28.12, כשעוד לא בדקנו שמדובר באדם ולא ברובוט. הם לא נכללים במספרים, ומי מהם שיחזור לאתר יתווסף.`)] : []),
    ...(s.recent?.length ? [el('details', 'alog-now', el('summary', '', 'המכשירים האחרונים, אחד אחד'), el('ul', 'alog-lines', ...s.recent.map(visitor)))] : []),
    ...(s.daily.length ? [section('מבקרים בכל יום', '', daily(s.daily))] : []),
    section('מה עשו ב-30 הימים האחרונים', '', el('ul', 'alog-lines', el('li', '', `חזרו לאתר ביותר מיום אחד: ${he(s.returning)}${share(s.returning)}`), el('li', '', `עברו לפחות פעם אחת למודעה באתר של חברה: ${he(s.openers)}${share(s.openers)}`))),
    ...(reports ? [reports] : []),
    el('h2', '', 'התראות לטלפון'),
    el('div', 'st-tiles', tile('מכשירים שמקבלים התראות', a.total, a.admins ? `ועוד ${he(a.admins)} של המנהל, לא נספרים כאן` : '')),
    section('לפי רמת ניסיון', a.several ? `${he(a.several)} מכשירים בחרו כמה רמות ומופיעים בכל אחת מהן, ולכן סכום השורות גדול מהסך הכול.` : '', bars(['student', 'entry', 'oneTwo', 'threePlus', 'all'].map(k => [LEVELS[k], a.levels[k]]))),
    section('לפי תחום', `${he(a.allFields)} מכשירים מקבלים את כל התחומים.`, bars(Object.entries(a.fields).map(([k, n]) => [field.get(k) || k, n]).sort((x, y) => y[1] - x[1]).slice(0, 10))),
    el('h2', '', 'מי המבקרים (30 ימים)'),
    section('רמת הניסיון שבחרו באתר', '', bars(named(LEVELS, s.levels))),
    section('מאיפה הגיעו בפעם הראשונה', 'וואטסאפ ואפליקציות אחרות לא תמיד מוסרים מאיפה הגיעו, ואז זה נספר כ"ישירות".', bars(named(SOURCES, s.sources))),
    section('מאיזה מכשיר', '', bars(named(KINDS, s.kinds))),
    section('החברות שהכי פותחים', 'כמה מכשירים שונים פתחו משרה של החברה.', bars(s.companies.filter(c => company.has(c.company)).slice(0, 10).map(c => [company.get(c.company), c.n]))),
    section('המשרות שהכי פותחים', 'רק משרות שעדיין באתר.', bars(s.jobs.filter(j => title.has(j.job)).slice(0, 10).map(j => [`${title.get(j.job)} · ${company.get(j.job.split(':')[0]) || ''}`, j.n]))),
    el('details', 'alog-now', el('summary', '', 'כמה המספרים מדויקים?'), el('ul', 'alog-lines',
      el('li', '', 'המספרים הם של מכשירים, לא של אנשים. מי שנכנס גם מהטלפון וגם מהמחשב נספר פעמיים.'),
      el('li', '', 'באייפון, Safari והאייקון במסך הבית נחשבים שני מכשירים. גלישה פרטית או ניקוי הדפדפן יוצרים מבקר חדש.'),
      el('li', '', 'Safari עלול למחוק את הזיהוי אחרי שבוע בלי כניסה, ואז מי שחוזר נספר כמבקר חדש.'),
      el('li', '', 'מי שחוסם מעקב בדפדפן אולי לא נספר בכלל. מכשיר נספר רק אחרי נגיעה, גלילה או הזזת עכבר. רובוטים מוכרים, גלישה דרך שרתי ענן והמכשירים של המנהל לא נספרים.'),
      el('li', '', 'מכשיר שהפסיק לקבל התראות נמחק מהרשימה כששולחים לו את ההתראה הבאה.'))),
    changeCode());
}

// Sets a new admin code from a signed-in device, without asking for the old one.
function changeCode() {
  const field = label => { const i = el('input'); i.type = 'password'; i.autocomplete = 'new-password'; i.inputMode = 'numeric'; i.maxLength = 20; return [i, el('label', '', label + ' ', i)]; };
  const [first, firstRow] = field('קוד חדש'), [again, againRow] = field('שוב, לאימות');
  const start = el('button', 'primary', 'החלפת קוד'), save = el('button', 'primary', 'שמירת הקוד החדש'), note = el('p', 'muted'), form = el('p', 'st-code', firstRow, againRow, save);
  start.type = save.type = 'button'; form.hidden = true; note.setAttribute('aria-live', 'polite');
  start.addEventListener('click', () => { start.hidden = true; form.hidden = false; note.textContent = ''; first.focus(); });
  const go = async () => {
    const newPin = first.value.trim();
    if (save.disabled) return;
    if (!/^[0-9]{6,20}$/.test(newPin)) { note.textContent = 'הקוד צריך להיות של 6 ספרות לפחות, ורק ספרות.'; return; }
    if (newPin !== again.value.trim()) { note.textContent = 'שני הקודים לא זהים. הקלידו שוב.'; return; }
    save.disabled = true; note.textContent = 'שומר…';
    try {
      const r = await fetch(PUSH_URL + '/pin', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({adminToken: localStorage.getItem('adminToken'), newPin})});
      if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), {status: r.status});
      first.value = again.value = ''; form.hidden = true; start.hidden = false;
      note.textContent = 'הקוד הוחלף. חכו דקה לפני שנכנסים איתו ממכשיר אחר.';
    } catch (e) { note.textContent = e.status === 401 ? 'המכשיר הזה כבר לא מחובר כמנהל, ולכן הקוד לא הוחלף.' : 'לא הצלחתי לוודא שהקוד הוחלף. נסו לשמור שוב בעוד דקה.'; }
    save.disabled = false;
  };
  save.addEventListener('click', go);
  for (const i of [first, again]) i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  return section('קוד מנהל', 'שכחתם את הקוד? אפשר לבחור חדש מכאן, בלי הקוד הישן. מכשירים שכבר מחוברים יישארו מחוברים.', start, form, note);
}
async function load(auth) {
  const r = await fetch(PUSH_URL + '/stats', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...auth, v: localStorage.getItem('visitor') || undefined})});
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), {status: r.status});
  const s = await r.json();
  if (s.adminToken) localStorage.setItem('adminToken', s.adminToken);
  localStorage.removeItem('visitor'); localStorage.removeItem('counted');
  await show(s);
}
function askCode(message = '') {
  const input = el('input'), button = el('button', 'primary', 'הצגת הנתונים'), note = el('p', 'muted', message);
  input.type = 'password'; input.autocomplete = 'off'; input.inputMode = 'numeric'; button.type = 'button'; note.setAttribute('aria-live', 'polite');
  const go = async () => {
    if (!input.value.trim()) return;
    note.textContent = 'טוען…';
    try { await load({adminPin: input.value.trim()}); }
    catch (e) { note.textContent = e.status === 403 ? 'קוד המנהל שגוי.' : e.status === 429 ? 'יותר מדי ניסיונות שגויים. נסו שוב בעוד שעה.' : 'הטעינה נכשלה. נסו שוב בעוד דקה.'; }
  };
  button.addEventListener('click', go); input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  box.replaceChildren(section('נתוני שימוש', 'כדי לראות את הנתונים במכשיר הזה, הקלידו פעם אחת את קוד המנהל.', el('p', 'st-code', el('label', '', 'קוד מנהל ', input), button), note));
}
const adminToken = localStorage.getItem('adminToken');
if (!adminToken) askCode();
else load({adminToken}).catch(e => e.status === 401 ? askCode() : box.replaceChildren(el('p', '', 'לא הצלחתי לטעון את נתוני השימוש. נסו לרענן בעוד דקה.')));
