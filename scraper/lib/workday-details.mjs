const dayMs=86400000;
const countLabel=value=>String(value||'').trim().match(/^(\d+)\s+locations?$/i);
const clean=value=>typeof value==='string'?value.trim():'';
const named=value=>clean(value)&&!countLabel(value);

// Listing counts are not city names. Preserve verified detail between scans,
// but do not assume old cities if the employer changes the number of places.
export function workdayLocation(detail,listing,previous){
 const places=[...new Set([detail?.location,...(Array.isArray(detail?.additionalLocations)?detail.additionalLocations:[])].map(clean).filter(named))];
 const label=clean(listing), old=clean(previous), n=Number(countLabel(label)?.[1]);
 if(places.length)return places.join(' · ');
 if(named(label))return label;
 if(named(old)&&(!label||old.split(' · ').length===n))return old;
 return label||old;
}

// A list age is only a hint to re-read the official detail, not an exact date.
function suggestedDay(age,now){
 const s=clean(age).toLowerCase().replace(/^posted\s+/,'');
 const m=s.match(/^(\d{1,3})\s+days?\s+ago$/);
 const days=s==='today'?0:s==='yesterday'?1:m?Number(m[1]):null;
 return days===null?null:Math.floor(now/dayMs)-days;
}
export function workdayDetailTargets(list,cached,graduatePaths,idOf,now=Date.now()){
 const rows=list.map((j,index)=>{
  const id=idOf(j), old=cached.get(id), posted=suggestedDay(j.postedOn,now);
  const previousDay=Math.floor(Date.parse(old?.publishedAt||'')/dayMs);
  const checked=Date.parse(old?.detailCheckedAt||'')||0;
  const missing=!old?.detailComplete;
  const changed=!missing&&posted!==null&&Number.isFinite(previousDay)&&posted>previousDay+1&&now-checked>=6*3600000;
  const missingCities=!missing&&!!countLabel(j.locationsText)&&!named(workdayLocation(null,j.locationsText,old?.location));
  return {id,index,missing,changed,missingCities,grad:graduatePaths.has(j.externalPath),posted:posted??-Infinity,checked};
 });
 const preferred=(a,b)=>Number(b.grad)-Number(a.grad)||(a.posted===b.posted?0:b.posted-a.posted)||a.checked-b.checked||a.index-b.index;
 const changed=rows.filter(r=>r.changed).sort(preferred);
 const fresh=rows.filter(r=>r.missing).sort(preferred);
 const cities=rows.filter(r=>r.missingCities&&now-r.checked>=6*3600000).sort(preferred);
 // A stored text is re-read once a day at most: Workday limits requests, and texts rarely change.
 const rotation=rows.filter(r=>!r.missing&&now-r.checked>=dayMs).sort((a,b)=>a.checked-b.checked||a.index-b.index);
 const result=new Set();
 function add(group,quota){for(const r of group){if(quota<=0||result.size>=12)break;if(!result.has(r.id)){result.add(r.id);quota--;}}}
 // Even a steady stream of unseen rows must not starve existing records.
 add(changed,3);add(fresh,4);add(cities,3);add(rotation,2);
 for(const group of [changed,fresh,cities,rotation])add(group,12);
 return result;
}
