import './admin-nav.js';
import {countOpen, countVisit} from './count.js';
import {loadData} from './data-source.js';
import {setupReport} from './report.js';
import {REGIONS, haystack, queryTest} from './search.js';
// All text is inserted with textContent; nothing from the data is parsed as HTML.
const $ = id => document.getElementById(id);
const DAY = 86400000;
const PAGE = 40;
const fmt = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric'});
const fmtTime = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const TILES = [['', 'כל הרמות'], ['student', 'סטודנטים'], ['entry', 'ללא ניסיון'], ['oneTwo', '1–2 שנים'], ['threePlus', '+3 שנים'], ['unspecified', 'נדרש ניסיון · ללא שנים'], ['unknown', 'ניסיון לא ברור'], ['blocked', 'לא סווגו · תיאור חסום']];
const FIT = {student: 'מתאימה לסטודנטים', entry: 'מתאימה לבוגרים ללא ניסיון', oneTwo: 'מתאימה ל-1–2 שנות ניסיון', threePlus: 'נדרש ניסיון של 3 שנים ומעלה', unspecified: 'נדרש ניסיון, מספר השנים לא צוין', unknown: 'דרישת הניסיון לא ברורה', blocked: 'לא סווגה: אתר החברה לא איפשר לקרוא את תיאור המשרה. פתחו את המודעה במקור'};

let jobs = [], companies = new Map(), shown = PAGE, exp = '', age = '', sharedJob = '', sharedCode = '', cats = new Set(), catLabels = new Map();
// A damaged value in the browser's storage must not stop the page.
function storedList(key) { try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : []; } catch { return []; } }
const saved = new Set(storedList('saved'));
// Jobs whose ad was opened on this device; kept on this device only.
const opened = new Set(storedList('opened'));
// Jobs the visitor said they applied to; kept on this device only. The option appears only after the job's ad was opened.
const applied = new Set(storedList('applied'));
const appliedPainters = new Map(); // job id -> redraws its card
function setApplied(id, on) {
  on ? applied.add(id) : applied.delete(id);
  localStorage.setItem('applied', JSON.stringify([...applied]));
  if (localStorage.getItem('askApplied') === id) { localStorage.removeItem('askApplied'); $('askbar').hidden = true; }
  appliedPainters.get(id)?.();
  if (!applied.size && $('applied').checked) { $('applied').checked = false; render(); }
  $('appliedbox').hidden = !applied.size;
}
// Back from the company's site: ask once about the job opened last. The phone may have reloaded the page meanwhile, so its id is stored.
function askApplied() {
  const j = jobs.find(x => x.id === localStorage.getItem('askApplied'));
  $('askbar').hidden = !j;
  if (!j) return;
  $('askjob').textContent = j.t;
  $('askco').textContent = companies.get(j.c)?.name || j.c;
}

function israelDay(t) {
  const [d, m, y] = fmt.format(t).split('.').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
}
// j.o: the job newly opened on the company's site on this date, although the company dates it earlier.
const jobTime = j => Date.parse(j.o || j.p || j.f) || 0;
function relDays(t) {
  const days = israelDay(Date.now()) - israelDay(t);
  return days <= 0 ? 'היום' : days === 1 ? 'אתמול' : `לפני ${days} ימים`;
}
function dateLabel(j) {
  const t = jobTime(j);
  if (!t) return 'תאריך לא ידוע';
  const when = `${fmt.format(t)} (${relDays(t)})`;
  if (j.o) return 'נפתחה באתר החברה ב-' + when;
  if (j.p) return (j.pp === 'relative-day' ? 'פורסמה בערך ב-' : 'פורסמה ב-') + when;
  return 'אין תאריך פרסום · נמצאה לראשונה ' + when;
}
const primaryGroup = j => j.g.includes('entry') ? 'entry' : j.g[0] || 'unknown';

function readState() {
  // A shared link wins; otherwise the page opens with the level, fields and region chosen last time on this device.
  // A link to one job carries no filters, so the saved ones stay and are waiting behind the shared job.
  const h = new URLSearchParams(location.hash.slice(1));
  const oneJob = h.has('j') || h.has('job');
  const p = new URLSearchParams((!oneJob && location.hash.slice(1)) || localStorage.getItem('filters') || '');
  for (const k of ['q', 'co', 'reg', 'sort']) if (p.has(k)) $(k).value = p.get(k);
  cats = new Set((p.get('cat') || '').split(',').filter(c => catLabels.has(c)));
  for (const box of $('catlist').querySelectorAll('input')) box.checked = cats.has(box.value);
  exp = p.get('exp') || ''; age = p.get('age') || '';
  sharedCode = h.get('j') || (h.get('job') ? shortId(h.get('job')) : '');
  sharedJob = sharedCode ? jobs.find(j => shortId(j.id) === sharedCode)?.id || 'missing' : '';
  $('saved').checked = p.get('saved') === '1';
}
function writeState() {
  if (sharedJob) { history.replaceState(null, '', '#j=' + sharedCode); return; }
  const p = new URLSearchParams();
  for (const k of ['q', 'co', 'reg']) if ($(k).value) p.set(k, $(k).value);
  if (cats.size) p.set('cat', [...cats].join(','));
  if (exp) p.set('exp', exp);
  if (age) p.set('age', age);
  if ($('sort').value !== 'new') p.set('sort', $('sort').value);
  if ($('saved').checked) p.set('saved', '1');
  history.replaceState(null, '', p.toString() ? '#' + p : location.pathname);
  const keep = new URLSearchParams();
  for (const k of ['exp', 'cat', 'reg']) if (p.has(k)) keep.set(k, p.get(k));
  if (localStorage.getItem('filters') !== keep.toString()) { localStorage.setItem('filters', keep.toString()); countVisit(); }
}

// every filter except experience; the tiles show counts for the other filters
// Quick topic buttons in the header match the job title only, so a word deep in a description can't pull in unrelated jobs.
// Board is the hardware and board field itself: the scanner gives it only to Hardware Engineer and Board Design Engineer roles.
const CHIPS = {
  FPGA: /\bfpga\b/i,
  Verification: /verif|\bdv\b|formal|וריפיקציה/i,
  RF: /\brf\b|\bradio\b|antenna|microwave|mmwave|\bradar\b|אנטנ|רדיו|מיקרוגל/i,
  ASIC: /\basic\b|logic design|digital design|\brtl\b|microarchitect|תכנון לוגי/i,
  Physical: /physical design|\blayout\b|\bpnr\b|place.{0,5}route|\bsta\b|תכנון פיזי/i,
  Embedded: /embedded|firmware|\bfw\b|\bbsp\b|device driver|קושחה|משובצ/i,
  Analog: /\banalog|mixed.?signal|אנלוג/i,
  DFT: /\bdft\b|design for test/i,
  Validation: /validation|\btest(ing)?\b|בדיקות|ולידציה/i,
  Algo: /algorithm|signal processing|\bdsp\b|image processing|אלגוריתמ|עיבוד אותות/i,
  Optics: /optic|photonic|\blaser|אופטי|לייזר/i,
  Tech: /technician|טכנאי|הנדסאי/i,
};
const chips = new Set(); // several fields together: a job that fits any of them is shown
let stat = '', picking = false;
const fitsChip = (j, chip) => chip === 'Board' ? (j.cat || []).includes('Board Design') : CHIPS[chip].test(j.t);
function baseFiltered() {
  const query = $('q').value.trim(), matchesQuery = queryTest(query);
  const co = $('co').value, reg = REGIONS[$('reg').value], days = Number(age);
  const today = israelDay(Date.now());
  if (sharedJob) return jobs.filter(j => j.id === sharedJob);
  return jobs.filter(j => {
    if (days && today - israelDay(jobTime(j)) >= days) return false;
    if (cats.size && !j.cat.some(c => cats.has(c))) return false;
    if (co && j.c !== co) return false;
    if (chips.size && ![...chips].some(c => fitsChip(j, c))) return false;
    if (stat === 'new' && !isToday(j)) return false;
    if (stat === 'junior' && !j.g.includes('student') && !j.g.includes('entry')) return false;
    if (reg && !reg.test(j.l)) return false;
    if ($('saved').checked && !saved.has(j.id)) return false;
    if ($('applied').checked && !applied.has(j.id)) return false;
    if (query && !matchesQuery(j._hay ||= haystack(j, companies.get(j.c)?.name))) return false;
    return true;
  });
}

function renderTiles(base) {
  const counts = {'': base.length};
  for (const j of base) for (const g of new Set(j.g)) counts[g] = (counts[g] || 0) + 1;
  $('tiles').replaceChildren(...TILES.map(([id, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tile' + (exp === id ? ' on' : '');
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', exp === id);
    const l = document.createElement('span'); l.textContent = label;
    const n = document.createElement('b'); n.textContent = (counts[id] || 0).toLocaleString('he-IL');
    b.append(l, n);
    b.addEventListener('click', () => { leaveShared(); exp = id; setLevels(false); render(); });
    return b;
  }));
}

function card(j) {
  const n = $('card').content.firstElementChild.cloneNode(true);
  const company = companies.get(j.c) || {};
  const name = company.name || j.c;
  const av = n.querySelector('.avatar');
  av.textContent = name.replace(/[^A-Za-zא-ת0-9]/g, '').slice(0, 2).toUpperCase();
  if (company.color && /^#[0-9a-f]{3,8}$/i.test(company.color)) av.style.setProperty('--c', company.color);
  n.querySelector('.company').textContent = name;
  n.querySelector('.sector').textContent = company.sector || '';
  const a = n.querySelector('.title');
  a.textContent = j.t; a.dir = 'auto';
  try { const u = new URL(j.u); if (u.protocol === 'https:' || u.protocol === 'http:') a.href = u.href; } catch {}
  // The place sits in its own isolated span, so the row keeps one direction and "לפרטים" stays on the same side.
  const loc = n.querySelector('.loc'); const place = document.createElement('bdi'); place.textContent = j.l || 'Israel'; loc.append(place);
  const seen = n.querySelector('.seen');
  if (j.st === 'stale') seen.classList.add('stale');
  n.querySelector('.seen-label').textContent = dateLabel(j) + (j.st === 'stale' ? ' · לא אומתה מול אתר החברה ב-12 השעות האחרונות' : '');
  n.querySelector('.seen-date').textContent = 'נבדקה ' + fmtTime.format(Date.parse(j.s));
  if (isNew(j)) { n.querySelector('.newbadge').hidden = false; n.classList.add('is-new'); }
  const openDays = jobTime(j) ? israelDay(Date.now()) - israelDay(jobTime(j)) : 0;
  if (openDays > 30) { const o = n.querySelector('.oldtag'); o.hidden = false; o.textContent = `⏳ המשרה פתוחה כבר ${openDays} ימים · ייתכן שהגיוס כבר בשלבים מתקדמים`; }
  const g = primaryGroup(j);
  const box = n.querySelector('.fitbox'); box.dataset.g = g;
  n.querySelector('.fit-title').textContent = FIT[g] + (j.y ? ` · ${j.y}` : '');
  n.querySelector('.reason').textContent = j.r;
  const ul = n.querySelector('.evidence');
  for (const line of j.e || []) { const li = document.createElement('li'); li.textContent = line; li.dir = 'auto'; ul.append(li); }
  const ex = n.querySelector('.excerpt'); ex.textContent = j.d || ''; ex.dir = 'auto';
  const applyBtn = n.querySelector('.applybtn');
  const markOpened = () => {
    const on = applied.has(j.id);
    n.classList.add('is-opened'); n.classList.toggle('is-applied', on);
    const badge = n.querySelector('.seenbadge'); badge.hidden = false; badge.textContent = on ? '✓ הגשתי' : '✓ כבר פתחת';
    applyBtn.hidden = false; applyBtn.textContent = on ? 'ביטול הסימון "הגשתי"' : '✓ סימון: הגשתי למשרה';
  };
  if (opened.has(j.id) || applied.has(j.id)) markOpened();
  appliedPainters.set(j.id, markOpened);
  applyBtn.addEventListener('click', () => setApplied(j.id, !applied.has(j.id)));
  const onOpen = () => {
    if (document.body.classList.contains('compact') && !n.classList.contains('open') && matchMedia('(max-width:700px)').matches) return;
    if (!applied.has(j.id)) localStorage.setItem('askApplied', j.id);
    if (opened.has(j.id)) return;
    opened.add(j.id); markOpened(); countOpen(j.id);
    const ids = new Set(jobs.map(x => x.id));
    localStorage.setItem('opened', JSON.stringify([...opened].filter(id => ids.has(id))));
  };
  for (const link of n.querySelectorAll('a[href]')) { link.addEventListener('click', onOpen); link.addEventListener('auxclick', onOpen); }
  const share = `https://ee-job-il.github.io/#j=${shortId(j.id)}`;
  const level = TILES.find(t => t[0] === primaryGroup(j))?.[1];
  // One fact per line and the link alone on the last line, so Hebrew and English never run together.
  const msg = ['משרה שאולי תתאים לך 👇', `*${j.t}*`, `🏢 ${name}`, `📍 ${j.l || 'ישראל'}`, level ? `🎓 ${level}` : ''].filter(Boolean).join('\n');
  const text = msg + '\n\n' + share;
  const wa = n.querySelector('.wa');
  wa.href = 'https://wa.me/?text=' + encodeURIComponent(text);
  // On phones the share sheet keeps the message (a wa.me link from a home-screen app opens WhatsApp empty).
  // The link goes inside the text: passed separately, iPhone glues it to the last line.
  wa.addEventListener('click', e => {
    if (!navigator.share || !matchMedia('(pointer:coarse)').matches) return;
    e.preventDefault();
    // Text ends with a blank line and the link goes as the shared URL: WhatsApp then shows the site's preview card.
    navigator.share({text: msg + '\n\n', url: share}).catch(() => {});
  });
  setupReport(n.querySelector('.report'), j.id);
  n.querySelector('.fold').addEventListener('click', e => { e.stopPropagation(); n.classList.remove('open'); n.scrollIntoView({block: 'nearest'}); });
  n.addEventListener('click', e => {
    if (!document.body.classList.contains('compact') || !matchMedia('(max-width:700px)').matches || n.classList.contains('open') || e.target.closest('button,.wa,summary')) return;
    e.preventDefault(); n.classList.add('open');
  });
  const star = n.querySelector('.star');
  const paint = () => { const on = saved.has(j.id); star.textContent = on ? '★' : '☆'; star.setAttribute('aria-pressed', on); };
  paint();
  star.addEventListener('click', () => {
    saved.has(j.id) ? saved.delete(j.id) : saved.add(j.id);
    localStorage.setItem('saved', JSON.stringify([...saved]));
    paint();
  });
  return n;
}

// Searching or choosing a filter leaves the "one shared job" view.
function leaveShared() { sharedJob = sharedCode = ''; }
function render(resetPaging = true) {
  if (document.activeElement !== $('hq')) $('hq').value = $('q').value;
  if (resetPaging) shown = PAGE;
  $('catsum').textContent = cats.size ? catText() : 'כל התחומים';
  writeState();
  const base = baseFiltered();
  renderTiles(base);
  for (const b of $('ages').querySelectorAll('button')) b.classList.toggle('on', b.dataset.age === age);
  $('sharedbar').hidden = !sharedJob;
  if (sharedJob && !base.length) $('sharedbar').firstChild.textContent = '📩 המשרה ששלחו לך כבר לא מופיעה באתר, כנראה שנסגרה. ';
  const list = exp && !sharedJob ? base.filter(j => j.g.includes(exp)) : base;
  if ($('sort').value === 'company') list.sort((a, b) => (companies.get(a.c)?.name || '').localeCompare(companies.get(b.c)?.name || '') || jobTime(b) - jobTime(a));
  // NEW jobs first (most recently found on top), then by date; same-day jobs by when we found them.
  else list.sort((a, b) => isNew(b) - isNew(a) || (isNew(a) ? Date.parse(b.f) - Date.parse(a.f) : 0) || jobTime(b) - jobTime(a) || Date.parse(b.f) - Date.parse(a.f));
  $('count').textContent = `${list.length.toLocaleString('he-IL')} משרות בסינון שלך`;
  const tile = TILES.find(t => t[0] === exp);
  $('lvsum').textContent = `${tile?.[1] || 'כל הרמות'} · ${list.length.toLocaleString('he-IL')} משרות`;
  const ageTxt = age ? $('ages').querySelector(`[data-age="${age}"]`)?.textContent : '';
  for (const b of $('qc').querySelectorAll('button')) {
    const on = b.dataset.exp ? b.dataset.exp === exp : chips.has(b.dataset.q);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  }
  $('qcgo').hidden = !(picking && (chips.size || exp));
  $('qcshow').textContent = `הצגת ${list.length.toLocaleString('he-IL')} משרות ▾`;
  for (const b of $('hstats').querySelectorAll('button')) b.classList.toggle('on', !!stat && b.dataset.stat === stat);
  $('fsum').textContent = [stat === 'new' && 'חדשות היום', stat === 'junior' && 'סטודנטים ובוגרים', [...chips].map(c => $('qc').querySelector(`[data-q="${c}"]`).textContent).join(' + '), $('q').value.trim() && `"${$('q').value.trim()}"`, catText(), $('co').value && $('co').selectedOptions[0]?.textContent.replace(/ \(\d+\)$/, ''), $('reg').value && $('reg').selectedOptions[0]?.textContent, ageTxt].filter(Boolean).join(' · ') || 'הכל';
  $('summary').textContent = [TILES.find(t => t[0] === exp)?.[1], $('reg').selectedOptions[0]?.textContent, catText()].filter(Boolean).join(' · ');
  const frag = document.createDocumentFragment();
  for (const j of list.slice(0, shown)) frag.append(card(j));
  $('list').replaceChildren(frag);
  $('more').hidden = list.length <= shown;
}

// The experience tiles stay folded into one line; they open only when someone wants to change level.
function setLevels(open) {
  $('tiles').hidden = !open;
  $('lvtoggle').setAttribute('aria-expanded', String(open));
}
// First visit: ask about experience once, so the list opens on jobs that fit.
function askLevel() {
  const d = $('onboard');
  if (localStorage.getItem('onboarded') || location.hash || /(^|&)exp=/.test(localStorage.getItem('filters') || '') || !d.showModal) return;
  const done = value => { localStorage.setItem('onboarded', '1'); exp = value; render(); };
  d.addEventListener('click', e => {
    const b = e.target.closest('button[data-exp]'); if (!b) return;
    done(b.dataset.exp);
    // Then offer alerts for the level just chosen.
    const level = b.dataset.exp || 'all', label = TILES.find(t => t[0] === b.dataset.exp)?.[1];
    $('ob-title').textContent = 'לקבל התראה כשעולה משרה חדשה?';
    d.querySelector('p').textContent = `נשלח התראה לטלפון או למחשב ברגע שעולה משרה ${b.dataset.exp ? 'ברמה "' + label + '"' : 'חדשה'}. אפשר לבטל בכל רגע.`;
    $('ob-step1').hidden = true; $('ob-step2').hidden = false;
    $('ob-alerts').href = 'alerts.html#levels=' + level;
    $('ob-alerts').addEventListener('click', () => localStorage.setItem('wantAlerts', level));
  });
  $('ob-skip').addEventListener('click', () => d.close());
  d.addEventListener('cancel', () => done(exp));
  d.showModal();
}
// The search box and filters fold into one line (closed by default on phones), so the jobs are right below the level tiles.
function setFilters(open) {
  document.body.classList.toggle('fclosed', !open);
  document.body.classList.remove('fpending');
  $('ftoggle').setAttribute('aria-expanded', String(open));
}
// Short, stable code for a job's shared link (#j=...), so the link stays one short line.
function shortId(id) { let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return (h >>> 0).toString(36); }
const catText = () => [...cats].map(c => catLabels.get(c)).join(' + ');
// "new" = first found here in the last 24 hours, and not an old posting by the company's own date
function isNew(j) {
  const f = Date.parse(j.f) || 0, p = Date.parse(j.p || '') || 0;
  return Date.now() - f < DAY && (j.o || !p || Date.now() - p < 3 * DAY);
}
// "today" = first found here on today's Israel date (and not an old posting by the company's own date)
function isToday(j) {
  const f = Date.parse(j.f) || 0, p = Date.parse(j.p || '') || 0;
  return israelDay(f) === israelDay(Date.now()) && (j.o || !p || Date.now() - p < 3 * DAY);
}
function fillCats(items) {
  for (const [id, label] of items) {
    catLabels.set(id, label);
    const l = document.createElement('label'); l.className = 'check';
    const box = document.createElement('input'); box.type = 'checkbox'; box.value = id;
    box.addEventListener('change', () => { leaveShared(); box.checked ? cats.add(id) : cats.delete(id); render(); });
    l.append(box, ' ' + label); $('catlist').append(l);
  }
}
function fillSelect(sel, items) {
  for (const [value, label] of items) { const o = document.createElement('option'); o.value = value; o.textContent = label; sel.append(o); }
}

async function main() {
  try {
    const [j, s, m] = await Promise.all(['jobs', 'sources', 'meta'].map(loadData));
    jobs = j; companies = new Map(s.map(x => [x.id, x]));
    const ok = s.filter(x => x.state === 'ok' || x.state === 'partial').length;
    $('meta').textContent = `עודכן ${fmtTime.format(Date.parse(m.generatedAt))} · ${ok} מתוך ${s.length} חיבורים פעילים`;
    // Count only companies that have jobs on the site right now.
    const he = n => n.toLocaleString('he-IL');
    $('hs-total').textContent = he(jobs.length);
    $('hs-new').textContent = he(jobs.filter(isToday).length);
    $('hs-entry').textContent = he(jobs.filter(x => x.g.includes('student') || x.g.includes('entry')).length);
    const usedCats = new Set(jobs.flatMap(x => x.cat));
    fillCats(m.categories.filter(c => usedCats.has(c.id)).map(c => [c.id, c.label]));
    const counts = jobs.reduce((a, x) => (a[x.c] = (a[x.c] || 0) + 1, a), {});
    fillSelect($('co'), s.filter(x => counts[x.id]).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, `${x.name} (${counts[x.id]})`]));
  } catch {
    $('meta').textContent = 'שגיאה בטעינת הנתונים. נסו לרענן.';
    return;
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  readState();
  const setView = full => { document.body.classList.toggle('compact', !full); $('viewtoggle').textContent = full ? '☰ תצוגה מקוצרת' : '☰ תצוגה מלאה'; };
  setView(localStorage.getItem('view') === 'full');
  $('viewtoggle').addEventListener('click', () => { const full = document.body.classList.contains('compact'); localStorage.setItem('view', full ? 'full' : 'compact'); setView(full); });
  setLevels(false);
  $('lvtoggle').addEventListener('click', () => setLevels($('tiles').hidden));
  setFilters((localStorage.getItem('fopen') ?? (matchMedia('(min-width:701px)').matches ? '1' : '0')) === '1');
  $('ftoggle').addEventListener('click', () => { const open = $('ftoggle').getAttribute('aria-expanded') !== 'true'; setFilters(open); localStorage.setItem('fopen', open ? '1' : '0'); });
  $('appliedbox').hidden = !applied.size;
  render();
  askLevel();
  askApplied();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') askApplied(); });
  addEventListener('focus', askApplied); // the ad opened in another window, so this page was never hidden
  $('askyes').addEventListener('click', () => setApplied(localStorage.getItem('askApplied'), true));
  $('askno').addEventListener('click', () => { localStorage.removeItem('askApplied'); $('askbar').hidden = true; });
  // Someone who asked for alerts on iPhone must first add the site to the home screen; remind them there.
  if (localStorage.getItem('wantAlerts') && !localStorage.getItem('alertsOn') && (matchMedia('(display-mode: standalone)').matches || navigator.standalone)) {
    $('alertbar').hidden = false; $('alertbar').querySelector('a').href = 'alerts.html#levels=' + localStorage.getItem('wantAlerts');
  }
  $('showall').addEventListener('click', () => { leaveShared(); render(); });
  // A shared link opened while the site is already open in this tab.
  addEventListener('hashchange', () => { chips.clear(); stat = ''; readState(); render(); });
  // Excerpts and evidence arrive after the list is on screen.
  loadData('details').then(details => {
    for (const j of jobs) { const x = details[j.id]; if (x) { j.d = x[0]; j.e = x[1]; j._hay = null; } }
    render(false);
  }).catch(() => {});
  let t;
  $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 200); });
  // The big search in the header drives the same search box as the filters, then jumps to the results.
  const toResults = () => $('count').scrollIntoView({behavior: 'smooth', block: 'start'});
  $('hq').addEventListener('input', () => { leaveShared(); $('q').value = $('hq').value; clearTimeout(t); t = setTimeout(render, 200); });
  $('hsearch').addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); leaveShared(); $('q').value = $('hq').value; render(); toResults(); });
  $('qc').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    leaveShared(); $('q').value = $('hq').value = '';
    // Stay at the buttons, so more can be chosen; the line below them leads to the results.
    picking = true;
    if (b.dataset.exp) { exp = exp === b.dataset.exp ? '' : b.dataset.exp; stat = ''; }
    else if (!chips.delete(b.dataset.q)) chips.add(b.dataset.q);
    render();
  });
  $('qcshow').addEventListener('click', toResults);
  $('qcclear').addEventListener('click', () => { chips.clear(); exp = ''; render(); });
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') render(); });
  // The number cards are filters too: all jobs, new today, or student and graduate jobs.
  $('hstats').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    leaveShared(); stat = b.dataset.stat;
    if (!stat) { chips.clear(); $('q').value = $('hq').value = ''; }
    exp = ''; render(); toResults();
  });
  for (const id of ['co', 'reg', 'sort', 'saved', 'applied']) $(id).addEventListener('change', () => { if (id !== 'sort') leaveShared(); render(); });
  $('ages').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { leaveShared(); age = b.dataset.age; render(); } });
  $('reset').addEventListener('click', () => { leaveShared(); for (const id of ['q', 'co', 'reg']) $(id).value = ''; cats.clear(); for (const b of $('catlist').querySelectorAll('input')) b.checked = false; exp = ''; chips.clear(); picking = false; stat = ''; age = ''; $('sort').value = 'new'; $('saved').checked = $('applied').checked = false; render(); });
  document.addEventListener('click', e => { if (!$('catbox').contains(e.target)) $('catbox').open = false; });
  // Share the whole site (not one job) with friends.
  // A link of its own, so WhatsApp builds a fresh preview with the logo instead of an old cached one.
  const SITE_SHARE = 'https://ee-job-il.github.io/?s=1';
  const siteText = 'אתר משרות להנדסת חשמל, שבבים וחומרה בישראל ⚡\nמשרות מעשרות חברות במקום אחד, כולל משרות לסטודנטים ולבוגרים ללא ניסיון.\n\n';
  $('share').href = 'https://wa.me/?text=' + encodeURIComponent(siteText + SITE_SHARE);
  $('share').addEventListener('click', e => {
    if (!navigator.share || !matchMedia('(pointer:coarse)').matches) return;
    e.preventDefault();
    navigator.share({text: siteText, url: SITE_SHARE}).catch(() => {});
  });
  $('more').addEventListener('click', () => { shown += PAGE; render(false); });
}
main();
