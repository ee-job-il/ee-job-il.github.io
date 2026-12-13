// Comeet hosted career pages publish their open positions as page data.
// We read only those public pages (board + each position page); no API token is used.
import {fetchText,isIsraeliLocation,pooled} from './discovery.mjs';
import {plain} from './matching.mjs';

export function pageData(html,name){
 const marker=name+' = ';const start=html.indexOf(marker);if(start<0)return null;
 let i=start+marker.length;const open=html[i];if(open!=='['&&open!=='{')return null;
 const close=open==='['?']':'}';let depth=0,inString=false,escaped=false;
 for(let j=i;j<html.length;j++){const ch=html[j];
  if(inString){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')inString=false;continue;}
  if(ch==='"')inString=true;else if(ch==='['||ch==='{')depth++;else if(ch===']'||ch==='}'){depth--;if(depth===0){try{return JSON.parse(html.slice(i,j+1));}catch{return null;}}}
 }
 return null;
}
export function boardUrl(board){const u=new URL(board.startsWith('http')?board:'https://www.'+board.replace(/^www\./,''));if(u.hostname!=='www.comeet.com'||!/^\/jobs\/[\w-]+\/[\w.]+\/?$/.test(u.pathname))throw new Error('כתובת Comeet לא תקינה');return u.href.replace(/\/$/,'');}
export async function collectComeetPublic(source,connection,relevant){
 const url=boardUrl(connection.board);
 const {text}=await fetchText(url);
 const rows=pageData(text,'COMPANY_POSITIONS_DATA');
 if(!Array.isArray(rows))throw new Error('לוח Comeet הציבורי לא נטען או שמבנהו השתנה');
 const israeli=rows.filter(r=>r&&r.uid&&r.name&&isIsraeliLocation(r.location));
 const seenIds=israeli.map(r=>source.id+':'+r.uid);
 let unreadable=0;const cached=new Map((source.existingJobs||[]).filter(j=>j.description&&j.detailComplete).map(j=>[j.id,j]));
 const jobs=(await pooled(israeli.filter(r=>relevant(r.name)),3,async r=>{
  const link=r.url_comeet_hosted_page||r.url_active_page;let description='',requirements=null;
  const prev=cached.get(source.id+':'+r.uid);if(prev&&prev.lastUpdatedAt===(r.time_updated||null)){return {...prev,title:plain(r.name)};}
  try{const u=new URL(link);if(u.hostname==='www.comeet.com'){const {text:page}=await fetchText(u.href);const d=pageData(page,'POSITION_DATA');const details=Array.isArray(d?.details)?d.details:Array.isArray(d?.custom_fields?.details)?d.custom_fields.details:[];
   description=details.map(s=>s.name+'\n'+plain(s.value||'')).join('\n');const req=details.find(s=>/requirement|qualification|דרישות/i.test(s.name||''));if(req)requirements=plain(req.value||'');}}catch{}
  if(!description)unreadable++;
  const loc=r.location||{};
  return {id:source.id+':'+r.uid,sourceId:source.id,title:plain(r.name),location:[loc.city||loc.name,'Israel'].filter(Boolean).join(', '),url:link,description,requirements,publishedAt:null,lastUpdatedAt:r.time_updated||null,careerLevel:/entry|graduate|junior/i.test(r.experience_level||'')?'graduate':null,detailComplete:!!description};
 })).filter(Boolean);
 return {jobs,total:rows.length,seenIds,complete:unreadable===0};
}
