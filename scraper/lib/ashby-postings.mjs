// Ashby's public job-board API does not guarantee a separate posting ID.
// The posting URL is stable, including when a multi-office role is renamed.
export function listedAshbyRows(boardData, board, isIsraeliLocation) {
  if (!Array.isArray(boardData?.jobs)) throw new Error('מבנה Ashby השתנה');
  const rows = [], ids = new Set();
  let complete = true, total = 0;
  for (const job of boardData.jobs) {
    if (job?.isListed === false) continue;
    if (job?.isListed !== true) { complete = false; continue; }
    total++;
    const sites = [{location:job.location, address:job.address}, ...(Array.isArray(job.secondaryLocations) ? job.secondaryLocations : [])];
    const places = [];
    let hasLocation = false;
    for (const site of sites) {
      const name = typeof site === 'string' ? site : site?.location;
      const addr = site?.address?.postalAddress ?? site?.address ?? {};
      const city = addr.addressLocality, country = addr.addressCountry;
      if (name || city || country) hasLocation = true;
      if (!isIsraeliLocation({name, city, country, region:addr.addressRegion})) continue;
      const label = city || name || (typeof country === 'string' ? country : country?.name);
      if (typeof label === 'string' && label.trim()) places.push(label.trim());
    }
    if (!hasLocation) complete = false;
    if (!places.length) continue;
    let url;
    try { url = new URL(job.jobUrl); } catch { complete = false; continue; }
    const parts = url.pathname.replace(/\/$/, '').split('/');
    if (url.origin !== 'https://jobs.ashbyhq.com' || url.username || url.password ||
        parts.length !== 3 || parts[1].toLowerCase() !== board.toLowerCase() || !/^[\w-]+$/.test(parts[2]) ||
        typeof job.title !== 'string' || !job.title.trim()) { complete = false; continue; }
    const id = typeof job.id === 'string' && job.id.trim() ? job.id.trim() : parts[2];
    if (ids.has(id)) continue;
    ids.add(id);
    url.search = ''; url.hash = '';
    rows.push({id, title:job.title, location:[...new Set(places)].join(' · '), url:url.href,
      description:job.descriptionPlain || job.descriptionHtml || '', publishedAt:job.publishedAt || null});
  }
  return {rows, total, complete};
}
