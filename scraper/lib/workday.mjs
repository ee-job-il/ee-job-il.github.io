// Reads one employer's Workday board with as few requests as possible.
// All Workday boards share one strict rate limit (HTTP 429), so every request counts: once the ids of the
// board's "Israel" filter are known, a board of up to 20 jobs is read in full with a single request.
import {plain} from './matching.mjs';
import {isIsraeli} from './discovery.mjs';
import {workdayLocation,workdayDetailTargets} from './workday-details.mjs';
const PAGE=20, HINT_MAX_AGE=7*86400000;
const GRADUATE=/^(?:new college grad(?:uate)?s?|university graduates?|recent graduates?|graduates?|entry[- ]level|early career)$/i;
// "ISR-Nazareth-Har Hakfitsa St" (Broadcom) names no city we know, but the country code is explicit.
const inIsrael=v=>isIsraeli(v)||/^ISR\b/.test(v||'');
const israel=/\bIL\b|\bISR\b|Israel|ישראל|Haifa|Herzliya|Tel.Aviv|Yokneam|Petah.Tikva|Jerusalem|Caesarea|Raanana|חיפה|הרצליה|תל אביב/i;
export const isWorkday=source=>{
 const kind=source.resolved?.kind||source.type;
 return kind==='workday'||/myworkdayjobs/.test(source.url||'')&&!['eightfold','phenom'].includes(source.resolved?.kind);
};
const limited=e=>/HTTP 429/.test(e?.message||'');
function flatten(facets){const out=[];(function walk(list){for(const f of list||[]){if(f.facetParameter)out.push(f);if(f.values)walk(f.values);}})(facets);return out;}
function countryFacet(facets){
 for(const f of facets){const v=f.values?.filter(v=>v.id&&/^Israel$/i.test(v.descriptor||''));if(v?.length)return {parameter:f.facetParameter,ids:v.map(v=>v.id)};}
 for(const f of facets.filter(f=>/location|country/i.test(f.facetParameter))){const v=f.values?.filter(v=>v.id&&inIsrael(v.descriptor));if(v?.length)return {parameter:f.facetParameter,ids:v.map(v=>v.id),byPlace:true};}
 return null;
}
function graduateFacet(facets){
 for(const f of facets){const v=f.values?.find(v=>v.id&&v.count!==0&&GRADUATE.test((v.descriptor||'').trim()));if(v)return {parameter:f.facetParameter,id:v.id};}
 return null;
}
const validListing=j=>j&&typeof j.title==='string'&&typeof j.externalPath==='string'&&/^\/job\//.test(j.externalPath);

export async function collectWorkday(source,{getJSON,isRelevant,now=Date.now()}){
 const api=`${source.host}/wday/cxs/${source.tenant}/${source.board}`;
 const idOf=j=>source.id+':'+j.externalPath.split('_').at(-1);
 const list=(applied,offset=0,searchText='')=>getJSON(api+'/jobs',{limit:PAGE,offset,appliedFacets:applied,searchText});
 const postings=d=>{if(!Array.isArray(d?.jobPostings))throw new Error('מבנה רשימת המשרות השתנה');return d.jobPostings;};
 async function pages(applied,first,searchText=''){
  let data=first||await list(applied,0,searchText);const total=data.total,rows=[...postings(data)];
  while(rows.length<total&&data.jobPostings.length&&rows.length<1000){data=await list(applied,rows.length,searchText);rows.push(...postings(data));}
  return {rows,total,complete:rows.length>=total};
 }
 // A remembered filter is used for a week; a filter by office is re-read daily, so a new office is not missed.
 const hint=source.workdayHint,age=now-(Date.parse(hint?.at||'')||0);
 let country=null,first=null,hintAt=null;
 if(hint?.board===api&&hint.country&&age<(hint.country.byPlace?86400000:HINT_MAX_AGE)){
  try{
   const data=await list({[hint.country.parameter]:hint.country.ids});
   // An empty answer may only mean that the ids changed, so it is checked with a full lookup below.
   if(postings(data).length){first=data;country=hint.country;hintAt=hint.at;}
  }catch(e){if(!/HTTP 4(?:00|22)/.test(e.message))throw e;}
 }
 if(!country){country=countryFacet(flatten((await list({})).facets));hintAt=new Date(now).toISOString();}
 const applied=country?{[country.parameter]:country.ids}:{};
 const searchText=country?'':'Israel';
 first=first||await list(applied,0,searchText);
 const board=await pages(applied,first,searchText);
 // A malformed upstream row must not discard every valid job in the board.
 let complete=board.complete&&board.rows.every(validListing);
 const listings=board.rows.filter(validListing);
 let retryAt=null,rateLimited=false;
 const refused=e=>{retryAt=e.retryAt||retryAt;rateLimited=rateLimited||limited(e);};
 // The filtered answer says itself whether any of these jobs carries the employer's graduate tag.
 const grad=country?graduateFacet(flatten(first.facets)):null;
 const graduatePaths=new Set();let graduateComplete=true;
 if(grad)try{
  const tagged=await pages({...applied,[grad.parameter]:[grad.id]});graduateComplete=tagged.complete;
  for(const j of tagged.rows)if(validListing(j)){graduatePaths.add(j.externalPath);if(!listings.some(x=>x.externalPath===j.externalPath))listings.push(j);}
 }catch(e){graduateComplete=false;refused(e);}
 const seenIds=listings.map(idOf);
 const candidates=listings.filter(j=>isRelevant(j.title));
 const cached=new Map((source.existingJobs||[]).map(j=>[j.id,j]));
 const targets=workdayDetailTargets(candidates,cached,graduatePaths,idOf,now);
 const details=new Map();let missing=0;
 for(const j of candidates){
  if(!targets.has(idOf(j)))continue;
  if(rateLimited||retryAt)break;
  try{const d=(await getJSON(api+j.externalPath)).jobPostingInfo;if(d?.jobDescription)details.set(idOf(j),d);}
  catch(e){refused(e);if(/HTTP (?:401|403|247)/.test(e.message))break;}
 }
 const jobs=candidates.map(j=>{
  const id=idOf(j),previous=cached.get(id),d=details.get(id);
  const location=workdayLocation(d,j.locationsText,previous?.location);
  if(!country&&!israel.test(location+' '+j.externalPath))return null;
  if(!d&&!previous?.detailComplete)missing++;
  return {id,sourceId:source.id,requisitionId:d?.jobReqId||previous?.requisitionId||null,
   careerLevel:graduatePaths.has(j.externalPath)?'graduate':!graduateComplete?previous?.careerLevel||null:null,
   title:j.title,location,url:source.host+'/en-US/'+source.board+j.externalPath,
   description:d?plain(d.jobDescription):previous?.description||'',
   publishedAt:d?.startDate||previous?.publishedAt||null,publishedAge:d?.postedOn||j.postedOn||previous?.publishedAge||null,
   detailComplete:!!d||!!previous?.detailComplete,detailCheckedAt:d?new Date(now).toISOString():previous?.detailCheckedAt||null,
   requirements:d?null:previous?.requirements||null};
 }).filter(Boolean);
 // The list says which jobs are open; a text that could not be read yet does not make the list incomplete.
 return {jobs,seenIds,complete,total:board.total,rateLimited,pendingDetails:missing>0||!graduateComplete,
  ...(retryAt?{retryAt}:{}),workdayHint:country?{board:api,country,at:hintAt}:null};
}
