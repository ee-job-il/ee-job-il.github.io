// Fresh data is read from the "data" branch, which every scan updates.
// The copy deployed with the site is the fallback.
const LIVE = 'https://raw.githubusercontent.com/ee-job-il/ee-job-il.github.io/data/public/';
export async function loadData(name) {
  for (const base of [LIVE, 'data/']) {
    try {
      const r = await fetch(base + name + '.json', {cache: 'no-cache'});
      if (r.ok) return await r.json();
    } catch {}
  }
  throw new Error('load failed: ' + name);
}
