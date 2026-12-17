import {collectionFetch} from './collection-budget.mjs';
// Some employers (NVIDIA) list jobs on Eightfold but tag "New College Graduate" only on their Workday board.
// The tag goes by several names (New College Grad, Graduate, Entry Level...).
// One facet lookup and one filtered listing give the job numbers (JR...) the employer itself marks for graduates.
// Returns null when Workday can't be read, so the caller keeps what it knew before.
async function post(url, body) {
  const r = await collectionFetch(url, {method: 'POST', headers: {'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'EEJobsIL job index (+links to employer career sites)'}, body: JSON.stringify(body), signal: AbortSignal.timeout(20000)});
  if (!r.ok) { await r.body?.cancel(); throw new Error('HTTP ' + r.status); }
  return r.json();
}
export async function workdayGraduateIds(source) {
  if (!source.host || !source.tenant || !source.board) return null;
  const api = `${source.host}/wday/cxs/${source.tenant}/${source.board}/jobs`;
  try {
    const meta = await post(api, {limit: 1, offset: 0, appliedFacets: {}, searchText: ''});
    const flat = []; (function walk(list) { for (const f of list || []) { if (f.facetParameter) flat.push(f); if (f.values) walk(f.values); } })(meta.facets);
    let grad = null, country = null;
    for (const f of flat) { const v = f.values?.find(v => /^(?:new college grad(?:uate)?s?|university graduates?|recent graduates?|graduates?|entry[- ]level|early career)$/i.test((v.descriptor || '').trim())); if (v) { grad = [f.facetParameter, v.id]; break; } }
    for (const f of flat) { const v = f.values?.filter(v => v.id && /^Israel$/i.test(v.descriptor || '')); if (v?.length) { country = [f.facetParameter, v.map(x => x.id)]; break; } }
    if (!grad) return new Set();
    const facets = {[grad[0]]: [grad[1]], ...(country ? {[country[0]]: country[1]} : {})};
    const ids = new Set();
    for (let offset = 0; offset < 200; offset += 20) {
      const d = await post(api, {limit: 20, offset, appliedFacets: facets, searchText: country ? '' : 'Israel'});
      if (!Array.isArray(d.jobPostings)) return null;
      for (const j of d.jobPostings) { const m = String(j.externalPath || '').match(/_(JR\d+)(?:-\d+)?$/i) || String(j.bulletFields || '').match(/JR\d+/); if (m) ids.add((m[1] || m[0]).toUpperCase()); }
      if (offset + d.jobPostings.length >= d.total || !d.jobPostings.length) break;
    }
    console.log('workday graduate tag', source.id, ids.size);
    return ids;
  } catch (e) { console.log('workday graduate tag unavailable', source.id, String(e.message || e)); return null; }
}
