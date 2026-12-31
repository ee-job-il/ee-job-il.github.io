import {loadData} from './data-source.js';
import {REASONS} from './report.js';
// Visitors' reports about jobs, with what was done about each one. The counts come from the server; the answers of the daily
// check (scraper/data/reports-handled.json) and the jobs' names come from the scan.
const RESULTS = {fixed: '✅ תוקן', correct: '👍 נבדק, הפרטים היו נכונים', closed: '✅ נבדק, המשרה נסגרה וירדה', test: '🧪 דיווח בדיקה, לא נעשה שינוי'};
const el = (tag, cls, ...content) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...content); return e; };
const when = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit'});
export function reportStatus(f, {until, log = [], jobs = {}} = {}) {
  // An answer covers the reports sent before that check; the same report sent again later waits for a new one.
  const answer = log.filter(x => x.id === f.job && x.reasons?.includes(f.reason) && x.until >= f.last).at(-1);
  if (answer) return {done: true, text: (RESULTS[answer.result] || 'נבדק') + (answer.note ? `: ${answer.note}` : '')};
  if (until && f.last <= until) return {done: true, text: '✅ נבדק'};
  if (jobs[f.job] && !jobs[f.job].listed) return {done: true, text: 'המשרה כבר לא מופיעה באתר'};
  return {done: false, text: '⏳ ממתין לבדיקה של 9:00'};
}
export async function reportsPart(flags) {
  const [info, sources] = await Promise.all(['reports', 'sources'].map(n => loadData(n).catch(() => null)));
  const jobs = info?.jobs || {}, name = new Map((sources || []).map(s => [s.id, s.name]));
  const items = flags.map(f => ({...f, status: reportStatus(f, info || {})}));
  const sum = list => list.reduce((n, f) => n + f.n, 0), waiting = items.filter(f => !f.status.done);
  const tile = (label, n) => el('div', 'st-tile', el('span', '', label), el('b', '', n.toLocaleString('he-IL')));
  const byJob = new Map();
  for (const f of items) (byJob.get(f.job) || byJob.set(f.job, []).get(f.job)).push(f);
  const card = ([id, list]) => {
    const company = name.get(id.split(':')[0]) || id.split(':')[0], title = el('b', '', jobs[id]?.t || 'משרה שירדה מהאתר'); title.dir = 'auto';
    return el('section', 'alog', el('time', '', when.format(new Date(list[0].last))), el('div', '', title, ' · ', el('bdi', '', company)),
      el('ul', 'alog-lines', ...list.map(f => el('li', '', `${REASONS[f.reason] || f.reason}${f.n > 1 ? ` (${f.n} גולשים)` : ''} · ${f.status.text}`))));
  };
  // What still waits comes first; otherwise the newest report first, as the server sorts them.
  const cards = [...byJob].sort((a, b) => b[1].some(f => !f.status.done) - a[1].some(f => !f.status.done)).map(card);
  return el('div', '', el('h2', '', 'דיווחים על משרות'),
    el('p', 'muted', 'מה גולשים דיווחו ב-30 הימים האחרונים, ומה נעשה עם כל דיווח. הדיווחים נבדקים פעם ביום, ב-9:00.'),
    el('div', 'st-tiles', tile('דיווחים', sum(items)), tile('ממתינים לבדיקה', sum(waiting)), tile('טופלו', sum(items) - sum(waiting))),
    ...(cards.length ? cards.slice(0, 5) : [el('p', 'muted', 'אין עדיין דיווחים.')]),
    ...(cards.length > 5 ? [el('details', 'alog-now', el('summary', '', `עוד ${cards.length - 5} משרות שדווחו`), ...cards.slice(5))] : []));
}
