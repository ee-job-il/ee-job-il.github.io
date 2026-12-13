// Phenom career sites (careers.cisco.com and others) embed their search
// results in the public page as `phApp.ddo = {...}`. We read only those
// public pages: the search results for Israel and each job's own page.
import {fetchText, isIsraeli, pooled} from './discovery.mjs';
import {plain} from './matching.mjs';
import {collectionFetch} from './collection-budget.mjs';
import {upstreamError} from './upstream-http.mjs';

export function phenomData(html) {
  const marker = 'phApp.ddo = ';
  const i = html.indexOf(marker);
  if (i < 0) return null;
  // JSON.parse needs the exact object: walk braces, respecting strings.
  let depth = 0, inString = false, escaped = false;
  const start = i + marker.length;
  for (let j = start; j < html.length; j++) {
    const ch = html[j];
    if (inString) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') inString = false; continue; }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) { try { return JSON.parse(html.slice(start, j + 1)); } catch { return null; } }
  }
  return null;
}

export async function collectPhenom(source, connection, relevant) {
  const base = new URL(connection.base); // e.g. https://careers.cisco.com/global/en/
  if (base.protocol !== 'https:') throw new Error('כתובת Phenom לא תקינה');
  const country = connection.country || 'Israel';
  const rows = [];
  let total = null;
  const widgets = new URL(connection.widgets || '/widgets', base).href;
  for (let from = 0; from < 1000; from += 50) {
    const r = await collectionFetch(widgets, {method: 'POST', signal: AbortSignal.timeout(25000),
      headers: {'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'EEJobsIL job index (+links to employer career sites)'},
      body: JSON.stringify({lang: connection.lang || 'en_global', deviceType: 'desktop', country: connection.site || 'global', pageName: 'search-results',
        ddoKey: 'refineSearch', sortBy: '', subsearch: '', from, jobs: true, counts: false, all_fields: ['country'], size: 50, clearAll: false,
        jdsource: 'facets', isSliderEnable: false, siteType: 'external', keywords: '', global: true, selected_fields: {country: [country]}, locationData: {}})});
    if (!r.ok) { await r.body?.cancel(); throw upstreamError(r); }
    const search = (await r.json())?.refineSearch;
    const jobs = search?.data?.jobs;
    if (!Array.isArray(jobs)) throw new Error('מבנה אתר הקריירה (Phenom) השתנה');
    total ??= Number(search.totalHits) || 0;
    rows.push(...jobs);
    if (!jobs.length || rows.length >= total) break;
  }
  const israeli = [...new Map(rows.filter(j => j?.jobId && (/israel/i.test(j.country || '') || isIsraeli(j.location || ''))).map(j => [j.jobId, j])).values()];
  const seenIds = israeli.map(j => source.id + ':' + j.jobId);
  const cached = new Map((source.existingJobs || []).filter(j => j.description).map(j => [j.id, j]));
  let missing = 0;
  const jobs = await pooled(israeli.filter(j => relevant(j.title || '')), 2, async j => {
    const id = source.id + ':' + j.jobId;
    const jobUrl = new URL('job/' + encodeURIComponent(j.jobId), base).href;
    let description = cached.get(id)?.description || '';
    if (!description) {
      try {
        const {text} = await fetchText(jobUrl);
        const d = phenomData(text)?.jobDetail?.data?.job;
        description = plain(d?.description || '');
      } catch {}
    }
    if (!description) missing++;
    return {id, sourceId: source.id, title: plain(j.title), location: j.location || j.cityStateCountry || 'Israel', url: jobUrl,
      description, requirements: null, publishedAt: j.postedDate || null, detailComplete: !!description};
  });
  return {jobs, total: israeli.length, seenIds, complete: rows.length >= (total || 0) && missing === 0};
}
