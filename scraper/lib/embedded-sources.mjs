import {plain} from './matching.mjs';
import {fetchText,isIsraeliLocation} from './discovery.mjs';
// Parse a data-only JS assignment. Strings stay intact; no script is executed.
export function parseAssignedArray(text,marker){
 const at=text.indexOf(marker);if(at<0)throw new Error('לא נמצא מערך המשרות המוטמע');const start=text.indexOf('[',at+marker.length);let depth=0,quote='',escaped=false,end=-1;
 for(let i=start;i<text.length;i++){const c=text[i];if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c===quote)quote='';continue;}if(c==='"'||c==="'"){quote=c;continue;}if(c==='[')depth++;if(c===']'&&!--depth){end=i+1;break;}}
 if(start<0||end<0)throw new Error('מערך המשרות אינו שלם');const raw=text.slice(start,end);const normalized=raw.split(/("(?:\\.|[^"\\])*")/g).map((part,i)=>i%2?part:part.replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g,'$1"$2":').replace(/,\s*([}\]])/g,'$1')).join('');const rows=JSON.parse(normalized);if(!Array.isArray(rows))throw new Error('מבנה המשרות השתנה');return rows;
}
export async function collectEmbedded(source,config){
 const {text}=await fetchText(config.url);const rows=parseAssignedArray(text,config.marker);const selected=rows.filter(j=>!config.division||j.division===config.division);const jobs=selected.filter(j=>isIsraeliLocation({country:j.country,city:j.city})).map(j=>({id:source.id+':'+(j.workdayID||j.id),sourceId:source.id,title:j.name,location:[j.country,j.allJobPostingLocations].filter(Boolean).join(' · '),url:j.jobUrl,description:plain(j.description),requirements:null,publishedAt:null,detailComplete:!!j.description}));
 if(config.workdayDates){let cursor=0;await Promise.all(Array.from({length:Math.min(4,jobs.length)},async()=>{while(cursor<jobs.length){const job=jobs[cursor++];try{const c=config.workdayDates,u=new URL(job.url);if(u.origin!==c.host)continue;const path=u.pathname.replace(/^\/[a-z]{2}-[A-Z]{2}(?=\/)/,'');const prefix='/'+c.board+'/job/';if(!path.startsWith(prefix))continue;const {text}=await fetchText(c.host+'/wday/cxs/'+encodeURIComponent(c.tenant)+'/'+encodeURIComponent(c.board)+path.slice(c.board.length+1));const d=JSON.parse(text).jobPostingInfo;if(d){job.publishedAt=d.startDate||null;job.publishedAge=d.postedOn||null;}}catch{/* A date lookup failure does not discard a valid official listing. */}}}));}
 return {jobs,total:selected.length,complete:true,seenIds:jobs.map(j=>j.id)};
}
