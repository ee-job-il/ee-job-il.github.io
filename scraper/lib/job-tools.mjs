import {extractSkills,matchCV} from './cv-match.mjs';
export function canonicalJobUrl(value){try{const u=new URL(value);if(u.protocol!=='https:')return null;u.hash='';for(const k of [...u.searchParams.keys()])if(/^(utm_|source$|referrer$|tracking|gh_src$)/i.test(k))u.searchParams.delete(k);u.searchParams.sort();return u.href.replace(/\/$/,'');}catch{return null;}}
export function markDuplicates(jobs){
 const exactGroups=new Map(),contentGroups=new Map();
 // Open jobs are looked at first, so an open job is never hidden as a copy of one that already closed.
 const mark=job=>{
  const url=canonicalJobUrl(job.url);if(!url)return {...job,duplicateOf:null,possibleDuplicateOf:null};
  const title=String(job.title||'').trim().toLowerCase().replace(/\s+/g,' ');
  const location=String(job.location||'').toLowerCase().replace(/\bisrael\b|ישראל/gi,'').replace(/[,·]/g,' ').replace(/\s+/g,' ').trim();
  const exact=job.sourceId+'|'+url+'|'+title+'|'+location;
  const first=exactGroups.get(exact);
  if(first)return {...job,duplicateOf:first,possibleDuplicateOf:null};
  exactGroups.set(exact,job.id);
  const description=String(job.description||'').trim().toLowerCase().replace(/\s+/g,' ');
  const content=description.length>=300?job.sourceId+'|'+title+'|'+location+'|'+description:null;
  const candidate=content&&contentGroups.get(content);
  if(content&&!candidate)contentGroups.set(content,job.id);
  // Distinct employer requisitions can intentionally share the same text.
  // Flag them for review; only matching official URLs are hidden automatically.
  return {...job,duplicateOf:null,possibleDuplicateOf:candidate||null};
 };
 const marked=new Map();
 for(const open of [true,false])for(const job of jobs)if((job.status==='open')===open)marked.set(job,mark(job));
 return jobs.map(job=>marked.get(job));
}
export function newSince(job,cutoff){return !!cutoff&&Number.isFinite(Date.parse(cutoff))&&Date.parse(job.firstSeenAt)>Date.parse(cutoff);}
export function normalizeExtras(value){return {favoriteCompanies:[...new Set(Array.isArray(value?.favoriteCompanies)?value.favoriteCompanies.filter(x=>typeof x==='string'&&x.length<100).slice(0,500):[])],lastVisitAt:typeof value?.lastVisitAt==='string'&&Number.isFinite(Date.parse(value.lastVisitAt))?value.lastVisitAt:null};}
export function skillPriorities(jobs,cv=''){const rows=new Map();for(const job of jobs){const match=cv?matchCV(cv,job,0):null;const required=match?match.missing:extractSkills(job.requirements||job.description||'');const preferred=match?.preferredMissing||[];for(const [names,kind] of [[required,'required'],[preferred,'preferred']])for(const name of new Set(names)){const row=rows.get(name)||{name,required:0,preferred:0,jobs:[]};row[kind]++;if(!row.jobs.some(x=>x.id===job.id))row.jobs.push({id:job.id,title:job.title});rows.set(name,row);}}return [...rows.values()].sort((a,b)=>b.required-a.required||b.preferred-a.preferred||a.name.localeCompare(b.name));}
export const reportKinds=['classification','experience','closed','duplicate','other'];
export function validReport(value){return !!value&&typeof value.jobId==='string'&&value.jobId.length>0&&value.jobId.length<400&&reportKinds.includes(value.kind)&&typeof value.reason==='string'&&value.reason.trim().length>=10&&value.reason.length<=1500;}
export function confirmedClosed(status){return status===404||status===410;}
