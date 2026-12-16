import {rememberAdmin} from './admin-nav.js';
import {loadData} from './data-source.js';
// Opening the log (for example from an admin alert) also puts the link in the menu on this device.
rememberAdmin();
const $ = id => document.getElementById(id);
const fmt = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

// Sources that are failing right now, from the same file as the sources page.
try {
  const bad = (await loadData('sources')).filter(s => s.state === 'error');
  $('now').textContent = bad.length ? `⚠️ ${bad.length} מקורות לא נסרקים כרגע (לחיצה לרשימה)` : 'כל המקורות נסרקים כרגע ✅';
  for (const s of bad) $('nowlist').append(el('li', `${s.name}: ${s.message || ''}`));
} catch { $('now').textContent = 'לא הצלחתי לטעון את מצב המקורות.'; }

// History of the alerts the scan sent.
const box = $('log');
try {
  const log = await loadData('admin-log');
  box.textContent = '';
  if (!log.length) box.append(el('p', 'אין עדיין התראות ביומן. התראה חדשה תופיע כאן ברגע שהסריקה תשלח אותה.'));
  for (const a of log) {
    const card = el('article', '', 'alog');
    card.append(el('time', fmt.format(new Date(a.t))));
    const ul = el('ul', '', 'alog-lines');
    for (const m of a.m) ul.append(el('li', m));
    card.append(ul);
    box.append(card);
  }
} catch { box.textContent = 'אין עדיין התראות ביומן.'; }
