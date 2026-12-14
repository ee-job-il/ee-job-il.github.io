import {loadData} from './data-source.js';
const $ = id => document.getElementById(id);
const slug = id => String(id).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20);
const m = await loadData('meta').catch(() => ({categories: []}));
for (const c of m.categories) { const o = document.createElement('option'); o.value = slug(c.id); o.textContent = c.label; $('cat').append(o); }
function update() { $('topic').textContent = ['eejobil', $('grp').value, $('cat').value].filter(Boolean).join('-'); $('copy').textContent = 'העתקה'; }
$('grp').addEventListener('change', update); $('cat').addEventListener('change', update);
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('topic').textContent); $('copy').textContent = 'הועתק ✓'; } catch {} });
$('test').addEventListener('click', async () => {
  const topic = $('topic').textContent, s = $('test-status');
  s.textContent = 'שולח…';
  try {
    const r = await fetch('https://ntfy.sh/', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({
      topic, title: 'התראת ניסיון · משרות הנדסת חשמל', tags: ['zap'], click: 'https://ee-job-il.github.io/',
      message: 'ככה תיראה התראה על משרה חדשה: שם החברה והמשרה, מיקום ושנות ניסיון. לחיצה פותחת את המשרה באתר החברה.'})});
    s.textContent = r.ok ? `נשלח לערוץ ${topic}. אם לא הגיע, ודאו שנרשמתם בדיוק לשם הזה ושהתראות מאושרות.` : 'השליחה נכשלה, נסו שוב בעוד דקה.';
  } catch { s.textContent = 'השליחה נכשלה, נסו שוב בעוד דקה.'; }
});
update();
