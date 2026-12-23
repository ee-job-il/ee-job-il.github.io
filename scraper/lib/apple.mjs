import {isTechnicalTitle} from './categories.mjs';
import {plain} from './matching.mjs';
import {fetchText,pooled} from './discovery.mjs';

export function appleHydration(html){
 const m=html.match(/window\.__staticRouterHydrationData\s*=\s*JSON\.parse\(("(?:\\.|[^"\\])*")\)/);
 if(!m)throw Error('מבנה עמוד Apple השתנה');
 return JSON.parse(JSON.parse(m[1]));
}
function searchData(root){
 if(!root||typeof root!=='object')return null;
 if(Array.isArray(root.searchResults))return root;
 for(const value of Object.values(root)){const found=searchData(value);if(found)return found;}
 return null;
}
export async function collectApple(source){
 const rows=new Map();let complete=false;
 for(let page=1;page<=20;page++){
  try{
   const {text}=await fetchText(source.url+'&page='+page);
   const data=searchData(appleHydration(text));
   if(!data)throw Error('רשימת משרות Apple לא נמצאה');
   const before=rows.size;
   for(const row of data.searchResults){
    if(!row?.positionId||typeof row.postingTitle!=='string')throw Error('רשומת Apple אינה תקינה');
    rows.set(String(row.positionId),row);
   }
   if(!data.searchResults.length||data.searchResults.length<20){complete=true;break;}
   if(rows.size===before)break;
  }catch(error){if(!rows.size)throw error;break;}
 }
 const relevant=/engineer|design|verification|validation|fpga|firmware|hardware|electrical|optics|optical|photonics|integration/i;
 const list=[...rows.values()],candidates=list.filter(j=>(relevant.test(j.postingTitle)||isTechnicalTitle(j.postingTitle)));
 const cached=new Map((source.existingJobs||[]).map(j=>[j.id,j]));
 const idOf=j=>'apple:'+j.positionId;
 const targets=new Set(candidates.slice().sort((a,b)=>{
  const x=cached.get(idOf(a)),y=cached.get(idOf(b));
  return Number(!!x?.detailComplete)-Number(!!y?.detailComplete)||(x?.detailCheckedAt||'').localeCompare(y?.detailCheckedAt||'');
 }).slice(0,12).map(idOf));
 const jobs=await pooled(candidates,4,async row=>{
  const id=idOf(row),previous=cached.get(id),url='https://jobs.apple.com/en-us/details/'+row.positionId;
  let description='',requirements=null,detailCheckedAt=previous?.detailCheckedAt||null;
  if(targets.has(id))try{
   const {text:html}=await fetchText(url);
   let data;try{data=appleHydration(html).loaderData?.jobDetails?.jobsData;}catch{}
   const value=v=>typeof v==='string'?v:Array.isArray(v)?v.join('\n'):'';
   if(data){requirements=plain(value(data.minimumQualifications));description=plain([value(data.jobSummary),value(data.description),'Minimum qualifications',requirements,'Preferred qualifications',value(data.preferredQualifications)].join('\n'));}
   if(!description)for(const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)){
    try{const d=JSON.parse(m[1]);if(d['@type']==='JobPosting')description=plain([d.description,d.qualifications,d.experienceRequirements].filter(Boolean).join('\n'));}catch{}
   }
   if(description.length<100)throw Error('תיאור Apple חסר');
   detailCheckedAt=new Date().toISOString();
  }catch{description='';requirements=null;if(!previous?.description)complete=false;}
  return {id,sourceId:source.id,title:row.postingTitle,location:(row.locations||[]).map(l=>l.name).join(' · ')||'Israel',url,
   description:description||previous?.description||plain(row.jobSummary),requirements:requirements||previous?.requirements||null,
   publishedAt:row.postingDate||previous?.publishedAt||null,detailComplete:!!description||!!previous?.detailComplete,detailCheckedAt};
 });
 return {jobs,total:list.length,complete,seenIds:list.map(idOf)};
}
