const $ = id => document.getElementById(id);
const slug = id => String(id).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20);
const m = await fetch('data/meta.json', {cache: 'no-cache'}).then(r => r.json()).catch(() => ({categories: []}));
for (const c of m.categories) { const o = document.createElement('option'); o.value = slug(c.id); o.textContent = c.label; $('cat').append(o); }
function update() { $('topic').textContent = ['eejobil', $('grp').value, $('cat').value].filter(Boolean).join('-'); $('copy').textContent = 'העתקה'; }
$('grp').addEventListener('change', update); $('cat').addEventListener('change', update);
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('topic').textContent); $('copy').textContent = 'הועתק ✓'; } catch {} });
update();
