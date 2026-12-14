import {loadData} from './data-source.js';
const $ = id => document.getElementById(id);
const fmt = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const LABEL = {ok: 'תקין', partial: 'מחובר, לא מאומת במלואו', error: 'נכשל', pending: 'ממתין לחיבור', noboard: 'אין לוח משרות ציבורי', alias: 'חלק מחברת אם', new: 'טרם נסרק'};
const rank = {error: 0, pending: 1, partial: 2, new: 3, ok: 4, noboard: 5, alias: 6};
const hm = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit'});
function cadence(x) {
  if (x.state === 'alias') return '-';
  const every = x.every === undefined ? null : x.every === 0 ? 'כל 10 דקות' : x.every <= 30 ? 'כל 30 דקות' : 'כל שעה';
  const next = Date.parse(x.nextRetryAt || '');
  const wait = next > Date.now() ? `ניסיון הבא ב-${hm.format(next)}` : '';
  return [every, wait].filter(Boolean).join(' · ') || '-';
}
const td = (text, cls) => { const c = document.createElement('td'); c.textContent = text; if (cls) c.className = cls; return c; };
const s = await loadData('sources');
const m = await loadData('meta');
$('meta').textContent = `סריקה אחרונה ${fmt.format(Date.parse(m.generatedAt))} · ` + Object.entries(m.sourceStates).map(([k, v]) => `${LABEL[k] || k}: ${v}`).join(' · ');
s.sort((a, b) => rank[a.state] - rank[b.state] || a.name.localeCompare(b.name));
function render() {
  const q = $('q').value.trim().toLowerCase();
  $('rows').replaceChildren(...s.filter(x => !q || x.name.toLowerCase().includes(q) || x.sector.includes(q)).map(x => {
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    const a = document.createElement('a'); a.textContent = x.name; a.href = 'company.html?id=' + encodeURIComponent(x.id);
    name.append(a);
    if (x.url && /^https?:/.test(x.url)) { const ext = document.createElement('a'); ext.textContent = ' ↗'; ext.href = x.url; ext.rel = 'noopener noreferrer'; ext.target = '_blank'; ext.title = 'אתר הקריירה'; ext.setAttribute('aria-label', 'אתר הקריירה של ' + x.name); name.append(ext); }
    tr.append(name, td(x.sector), td(LABEL[x.state] || x.state, 'st st-' + x.state), td(String(x.jobs)), td(cadence(x)),
      td(x.lastSuccessAt ? fmt.format(Date.parse(x.lastSuccessAt)) : '-'), td(x.state === 'ok' ? '' : x.message));
    return tr;
  }));
}
$('q').addEventListener('input', render);
render();
