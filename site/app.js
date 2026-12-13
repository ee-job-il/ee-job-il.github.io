// All text is inserted with textContent; nothing from the data is parsed as HTML.
const $ = id => document.getElementById(id);
const DAY = 86400000;
const PAGE = 60;
const fmt = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric'});
const fmtTime = new Intl.DateTimeFormat('he-IL', {timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const EXP = {student: 'סטודנטים', entry: 'בוגרים / ללא ניסיון', oneTwo: '1-2 שנים', threePlus: '3+ שנים', unspecified: 'מנוסים', unknown: 'ניסיון לא ודאי'};

let jobs = [], companies = new Map(), shown = PAGE;
const saved = new Set(JSON.parse(localStorage.getItem('saved') || '[]'));

function israelDay(t) {
  const [d, m, y] = fmt.format(t).split('.').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
}
function jobTime(j) { return Date.parse(j.p || j.f) || 0; }
function dateLabel(j) {
  const t = jobTime(j); if (!t) return 'תאריך לא ידוע';
  const days = israelDay(Date.now()) - israelDay(t);
  const rel = days <= 0 ? 'היום' : days === 1 ? 'אתמול' : days < 7 ? `לפני ${days} ימים` : fmt.format(t);
  if (j.p) return (j.pp === 'relative-day' ? 'פורסמה בערך ' : 'פורסמה ') + rel;
  return 'נמצאה באתר ' + rel;
}
function expLabel(j) {
  if (j.y) return j.y;
  const g = j.g?.[0];
  return EXP[g] || 'ניסיון לא ודאי';
}

function readState() {
  const p = new URLSearchParams(location.hash.slice(1));
  for (const k of ['q', 'exp', 'age', 'cat', 'co', 'sort']) if (p.has(k)) $(k).value = p.get(k);
  $('saved').checked = p.get('saved') === '1';
}
function writeState() {
  const p = new URLSearchParams();
  for (const k of ['q', 'exp', 'age', 'cat', 'co']) if ($(k).value) p.set(k, $(k).value);
  if ($('sort').value !== 'new') p.set('sort', $('sort').value);
  if ($('saved').checked) p.set('saved', '1');
  history.replaceState(null, '', p.toString() ? '#' + p : location.pathname);
}

const norm = s => String(s || '').toLowerCase().replace(/[֑-ׇ]/g, '');
function filtered() {
  const terms = norm($('q').value).split(/\s+/).filter(Boolean);
  const exp = $('exp').value, age = Number($('age').value), cat = $('cat').value, co = $('co').value;
  const today = israelDay(Date.now());
  const out = jobs.filter(j => {
    if (exp && !j.g.includes(exp)) return false;
    if (age && today - israelDay(jobTime(j)) >= age) return false;
    if (cat && !j.cat.includes(cat)) return false;
    if (co && j.c !== co) return false;
    if ($('saved').checked && !saved.has(j.id)) return false;
    if (terms.length) {
      const hay = j._hay ||= norm([j.t, j.l, companies.get(j.c)?.name, j.cat.join(' '), j.d].join(' '));
      if (!terms.every(t => hay.includes(t))) return false;
    }
    return true;
  });
  if ($('sort').value === 'company') out.sort((a, b) => (companies.get(a.c)?.name || '').localeCompare(companies.get(b.c)?.name || '') || jobTime(b) - jobTime(a));
  else out.sort((a, b) => jobTime(b) - jobTime(a));
  return out;
}

function card(j) {
  const n = $('card').content.firstElementChild.cloneNode(true);
  const a = n.querySelector('.title');
  a.textContent = j.t; a.dir = 'auto';
  try { const u = new URL(j.u); if (u.protocol === 'https:' || u.protocol === 'http:') a.href = u.href; } catch {}
  n.querySelector('.company').textContent = companies.get(j.c)?.name || j.c;
  const loc = n.querySelector('.loc'); loc.textContent = j.l || 'ישראל'; loc.dir = 'auto';
  const e = n.querySelector('.exp'); e.textContent = expLabel(j); e.dataset.g = j.g[0] || 'unknown';
  n.querySelector('.date').textContent = dateLabel(j);
  n.querySelector('.stale').hidden = j.st !== 'stale';
  n.querySelector('.reason').textContent = j.r;
  const ul = n.querySelector('.evidence');
  for (const line of j.e || []) { const li = document.createElement('li'); li.textContent = line; li.dir = 'auto'; ul.append(li); }
  const ex = n.querySelector('.excerpt'); ex.textContent = j.d || ''; ex.dir = 'auto';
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

function render(resetPaging = true) {
  if (resetPaging) shown = PAGE;
  writeState();
  const list = filtered();
  $('count').textContent = `${list.length.toLocaleString('he-IL')} משרות`;
  const frag = document.createDocumentFragment();
  for (const j of list.slice(0, shown)) frag.append(card(j));
  $('list').replaceChildren(frag);
  $('more').hidden = list.length <= shown;
}

function fillSelect(sel, items) {
  for (const [value, label] of items) { const o = document.createElement('option'); o.value = value; o.textContent = label; sel.append(o); }
}

async function main() {
  try {
    const [j, s, m] = await Promise.all(['jobs', 'sources', 'meta'].map(f => fetch(`data/${f}.json`, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
    jobs = j; companies = new Map(s.map(x => [x.id, x]));
    const ok = s.filter(x => x.state === 'ok' || x.state === 'partial').length;
    $('meta').textContent = `עודכן ${fmtTime.format(Date.parse(m.generatedAt))} · ${m.jobs.toLocaleString('he-IL')} משרות מ-${m.companies} חברות · ${ok} מתוך ${s.length} חיבורים פעילים`;
    const usedCats = new Set(jobs.flatMap(x => x.cat));
    fillSelect($('cat'), m.categories.filter(c => usedCats.has(c.id)).map(c => [c.id, c.label]));
    const counts = jobs.reduce((a, x) => (a[x.c] = (a[x.c] || 0) + 1, a), {});
    fillSelect($('co'), s.filter(x => counts[x.id]).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, `${x.name} (${counts[x.id]})`]));
  } catch (e) {
    $('meta').textContent = 'שגיאה בטעינת הנתונים. נסו לרענן.';
    return;
  }
  readState();
  render();
  let t;
  $('q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 150); });
  for (const id of ['exp', 'age', 'cat', 'co', 'sort', 'saved']) $(id).addEventListener('change', () => render());
  $('reset').addEventListener('click', () => { for (const id of ['q', 'exp', 'age', 'cat', 'co']) $(id).value = ''; $('sort').value = 'new'; $('saved').checked = false; render(); });
  $('more').addEventListener('click', () => { shown += PAGE; render(false); });
}
main();
