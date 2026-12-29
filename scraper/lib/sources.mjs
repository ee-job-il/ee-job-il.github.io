import {collectWindRiver,collectSiemens,collectTalemetry,scanCompany,collectAbra,collectQuantumSource,collectGoogle,collectMicrosoft,collectNess,collectEthernity,scanInuitive,scanMaris} from './company-adapters.mjs';
import { plain } from './matching.mjs';
import {isTechnicalTitle} from './categories.mjs';
import {collectYael,collectLogica,collectRST} from './engineering-services.mjs';
import {upstreamError} from './upstream-http.mjs';
import {workdayLocation,workdayDetailTargets} from './workday-details.mjs';
import {collectionFetch} from './collection-budget.mjs';
import {collectSuccessFactors} from './successfactors.mjs';
import {collectApple} from './apple.mjs';
import {collectAeronautics} from './aeronautics.mjs';
import {collectIEC} from './iec.mjs';
import {collectMatrix} from './matrix.mjs';
import {collectMDA} from './mda.mjs';
import {scanRafael} from './rafael.mjs';
import {collectDiscovered,isIsraeli} from './discovery.mjs';
import extra from '../data/companies.json' with {type:'json'};
import connections from '../data/connections.json' with {type:'json'};
import archived from '../data/archived-sources.json' with {type:'json'};
import {droneSources,restoredDroneSources,droneConnections} from './drone-coverage.mjs';
import {collectOfek,collectPropeller} from './drone-boards.mjs';
import {iaiBoard,iaiFeedURL} from './iai-feed.mjs';
export const sources = [
{id:'nvidia',name:'NVIDIA',sector:'שבבים ומחשוב',type:'workday',url:'https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite',host:'https://nvidia.wd5.myworkdayjobs.com',tenant:'nvidia',board:'NVIDIAExternalCareerSite',color:'#76b900'},
{id:'intel',name:'Intel',sector:'שבבים ומעבדים',type:'workday',url:'https://intel.wd1.myworkdayjobs.com/External',host:'https://intel.wd1.myworkdayjobs.com',tenant:'intel',board:'External',color:'#0875c7'},
{id:'apple',name:'Apple',sector:'שבבים וחומרה',type:'apple',url:'https://jobs.apple.com/en-us/search?location=israel-ISR',color:'#303744'},
{id:'amazon',name:'Amazon · Annapurna Labs',sector:'שבבי ענן',type:'amazon',url:'https://www.amazon.jobs/en/search?base_query=Annapurna&country=ISR',color:'#d98b18'},
{id:'qualcomm',name:'Qualcomm',sector:'שבבי תקשורת',type:'qualcomm',url:'https://careers.qualcomm.com/careers?location=Israel',color:'#3157cd'},
{id:'hailo',name:'Hailo',sector:'מאיצי AI',type:'discover',url:'https://hailo.ai/company-overview/careers/',color:'#9346dc'},
{id:'elbit',name:'Elbit Systems',sector:'ביטחון ומערכות',type:'elbit',url:'https://elbitsystemscareer.com/',color:'#267a8a'},
{id:'rad',name:'RAD',sector:'תקשורת ו-Embedded',type:'rad',url:'https://www.rad.com/career/',color:'#df354d'},
{id:'solaredge',name:'SolarEdge',sector:'אנרגיה והספק',type:'solaredge',url:'https://corporate.solaredge.com/en/careers/open-positions',color:'#df453b'},
{id:'medtronic',name:'Medtronic',sector:'מכשור רפואי',type:'workday',url:'https://medtronic.wd1.myworkdayjobs.com/MedtronicCareers',host:'https://medtronic.wd1.myworkdayjobs.com',tenant:'medtronic',board:'MedtronicCareers',color:'#1553a0'},
...extra,...droneSources
].filter((s,i,all)=>all.findIndex(x=>x.id===s.id)===i).filter(s=>restoredDroneSources.has(s.id)||!archived.some(a=>a.id===s.id)).map(s=>({...s,...((droneConnections[s.id]||connections[s.id])?{resolved:droneConnections[s.id]||connections[s.id]}:{})}));
const relevant=/optics|optical|photonics|integration|אלקטרואופטיקה|אופטיקה|אינטגרציה|engineer|design|verification|validation|fpga|firmware|hardware|electrical|אלקטרוניקה|חשמל|מהנדס|בקרה/i;
const israel=/\bIL\b|Israel|ישראל|Haifa|Herzliya|Tel.Aviv|Yokneam|Petah.Tikva|Jerusalem|Caesarea|Raanana|חיפה|הרצליה|תל אביב/i;
const isRelevant=title=>relevant.test(title||'')||isTechnicalTitle(title);
async function get(url,body){
 for(let attempt=0;attempt<2;attempt++){
  let r;
  try{r=await collectionFetch(url,{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:{'User-Agent':'EEJobsIL job index (+links to employer career sites)','Accept':'application/json,text/html','Content-Type':'application/json'},signal:AbortSignal.timeout(25000)});}
  catch(e){if(attempt===0&&['TimeoutError','AbortError','TypeError'].includes(e.name))continue;throw e;}
  if(r.ok)return r;
  // Only retry transient server failures; access restrictions and rate limits stop here.
  const error=upstreamError(r);
  if(attempt===0&&[500,502,503,504].includes(r.status)&&!error.retryAt){await r.body?.cancel();continue;}
  await r.body?.cancel();throw error;
 }
}
async function getJSON(url,body){
 const response=await get(url,body),text=await response.text();
 if(!/^[\s]*[\[{]/.test(text))throw new Error('המקור החזיר תשובה שאינה נתוני JSON תקינים. המשרות הקודמות נשמרו.');
 try{return JSON.parse(text);}catch{throw new Error('המקור החזיר JSON לא תקין. המשרות הקודמות נשמרו.');}
}
async function mapLimit(items,n,fn){const out=[];let i=0;await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{while(i<items.length){const index=i++;out[index]=await fn(items[index],index);}}));return out;}
// Companies whose official site has only a CV form or e-mail, no list of openings.
// Their career pages are still checked, so a job board that appears later connects automatically.
const NO_PUBLIC_BOARD={
 airwayz:'באתר Airwayz אין כרגע עמוד משרות.',
 cando:'בעמוד הקריירה של Cando יש רק טופס לשליחת קורות חיים, בלי רשימת משרות.',
 flightops:'באתר FlightOps יש רק הזמנה לפנות לצוות הגיוס, בלי רשימת משרות.',
 growings:'באתר GroWings אין כרגע עמוד משרות.',
 tevel:'באתר Tevel יש רק טופס יצירת קשר, בלי רשימת משרות.',
 edgybees:'מערכת הגיוס של Edgybees (Comeet) סגורה, ובאתר יש רק כתובת מייל לקורות חיים.',
 neureality:'מערכת הגיוס של NeuReality (Comeet) סגורה, ובאתר אין כרגע רשימת משרות.',
 flytech:'באתר FlyTech אין עמוד משרות.',
 storedot:'עמוד הקריירה של StoreDot מפנה לכתובת שלא עובדת.',
 lidwave:'עמוד הקריירה של Lidwave מפנה רק ל-LinkedIn ולמייל, בלי רשימת משרות באתר.',
};
export async function scanSource(source) {
 if(NO_PUBLIC_BOARD[source.id]){const r=await scanSourceInner(source);if(r.state!=='pending'&&!(r.state==='error'&&!r.retryAt&&!/HTTP (?:403|429)/.test(r.message||'')))return r;return {...r,state:'noboard',message:NO_PUBLIC_BOARD[source.id]+' החברה לא מפרסמת משרות ברשת, ולכן אין מה לחבר. בודקים שוב כל כמה שעות, ואם יופיע לוח משרות הוא יתחבר אוטומטית.'};}
 return scanSourceInner(source);
}
async function scanSourceInner(source) {
 if(source.id==='ofekair')return scanCompany(source,collectOfek);
 if(source.id==='propeller')return scanCompany(source,collectPropeller);
 if(source.id==='yaelgroup')return scanCompany(source,collectYael);
 if(source.id==='logica')return scanCompany(source,collectLogica);
 if(source.id==='rst')return scanCompany(source,collectRST);
 if(source.type==='apple')return scanCompany(source,()=>collectApple(source));
 if(source.id==='rafael')return scanRafael(source);
 if(source.id==='matrix')return scanCompany(source,collectMatrix);
 if(source.id==='satixfy')return scanCompany(source,collectMDA);
 if(source.id==='iec')return scanCompany(source,collectIEC);
 if(source.id==='aeronautics')return scanCompany(source,collectAeronautics);
 if(['ormat','qualitest','novocure'].includes(source.id))return scanCompany(source,()=>collectSuccessFactors(source));
 if(source.id==='windriver')return scanCompany(source,collectWindRiver);
 if(source.id==='siemens')return scanCompany(source,collectSiemens);
 if(['synaptics','sanmina'].includes(source.id))return scanCompany(source,()=>collectTalemetry(source));
 if(source.id==='abra')return scanCompany(source,collectAbra);
 if(source.id==='quantumsource')return scanCompany(source,collectQuantumSource);
 if(source.id==='maristech')return scanMaris(source);
 if(source.id==='inuitive')return scanInuitive(source);
 if(source.id==='ethernity'){const r=await scanCompany(source,collectEthernity);if(r.state==='partial')r.message='כיסוי חלקי של עמודי משרות רשמיים בישראל. לוח המשרות חסום, והופעת העמודים בלוח הפעיל אינה מאומתת.';return r;}
 if(source.id==='ness')return scanCompany(source,collectNess);
 if(source.id==='google')return scanCompany(source,collectGoogle);
 // Microsoft's full official board is on Eightfold; the Israel R&D site lists only a few jobs and is the fallback.
 if(source.id==='microsoft'&&source.resolved?.kind!=='eightfold')return scanCompany(source,collectMicrosoft);
 if(source.id==='iai')source={...source,type:'iai'};
 if(source.aliasOf)return {sourceId:source.id,state:'alias',checkedAt:new Date().toISOString(),message:'המותג נכלל בסריקת החברה האם. המשרות מוצגות פעם אחת בלבד.',jobs:[],complete:false};
 if(['eightfold','phenom','comeet-public'].includes(source.resolved?.kind)){return collectDiscovered({...source,type:'discover'});}
 if(source.type==='discover'){const r=await collectDiscovered(source);if(r.delegate){const result=await scanSourceInner(r.delegate);return {...result,resolved:r.resolved};}return r;}
 const start=new Date().toISOString();
 try{
 if(source.id==='iai')source={...source,type:'iai'};
 if(source.type==='pending')return {sourceId:source.id,state:'pending',message:'עמוד הקריירה אותר; חיבור איסוף אוטומטי עדיין לא הושלם.',jobs:[],complete:false,checkedAt:start};
 let jobs=[], complete=true, total=0, seenIds=[], retryAt=null;
 if(source.type==='workday'){
  const api=`${source.host}/wday/cxs/${source.tenant}/${source.board}`;
  let countryFacet=null,countryValue=null,graduateFacet=null;
  try{const meta=await getJSON(api+'/jobs',{limit:20,offset:0,appliedFacets:{},searchText:''});
   const flattened=[];function facets(list){for(const f of list||[]){if(f.facetParameter)flattened.push(f);if(f.values)facets(f.values);}}facets(meta.facets);
   for(const f of flattened){const v=f.values?.find(v=>/^(?:new college grad(?:uate)?s?|university graduates?|recent graduates?|graduates?|entry[- ]level|early career)$/i.test((v.descriptor||'').trim()));if(v){graduateFacet={parameter:f.facetParameter,id:v.id};break;}}
   for(const f of flattened){const exact=f.values?.filter(v=>v.id&&/^Israel$/i.test(v.descriptor||''));if(exact?.length){countryFacet=f.facetParameter;countryValue=exact.map(v=>v.id);break;}}
   if(!countryFacet)for(const f of flattened.filter(f=>/location|country/i.test(f.facetParameter))){const values=f.values?.filter(v=>v.id&&isIsraeli(v.descriptor));if(values?.length){countryFacet=f.facetParameter;countryValue=values.map(v=>v.id);break;}}
  }catch(e){throw e;}
  const appliedFacets=countryFacet?{[countryFacet]:countryValue}:{};
  let listings=[];
  for(let offset=0;offset<1000;offset+=20){
   const data=await getJSON(api+'/jobs',{limit:20,offset,appliedFacets,searchText:countryFacet?'':'Israel'});
   if(!Array.isArray(data.jobPostings))throw new Error('מבנה רשימת המשרות השתנה');
   if(offset===0)total=data.total;listings.push(...data.jobPostings);
   if(offset+data.jobPostings.length>=total || !data.jobPostings.length)break;
  }
  complete=listings.length>=total;
  // A malformed upstream row must not discard every valid job in the board.
  const validListing=j=>j&&typeof j.title==='string'&&typeof j.externalPath==='string'&&/^\/job\//.test(j.externalPath);
  if(listings.some(j=>!validListing(j)))complete=false;
  listings=listings.filter(validListing);
  seenIds=listings.map(j=>source.id+':'+j.externalPath.split('_').at(-1));
  const graduatePaths=new Set();let graduateComplete=true;
  if(graduateFacet&&countryFacet){
   try{for(let offset=0;offset<500;offset+=20){const data=await getJSON(api+'/jobs',{limit:20,offset,appliedFacets:{...appliedFacets,[graduateFacet.parameter]:[graduateFacet.id]},searchText:''});if(!Array.isArray(data.jobPostings))throw new Error('Invalid graduate listing');for(const j of data.jobPostings){if(!validListing(j)){complete=false;continue;}graduatePaths.add(j.externalPath);if(!listings.some(x=>x.externalPath===j.externalPath))listings.push(j);}if(offset+data.jobPostings.length>=data.total||!data.jobPostings.length)break;}}catch(e){graduateComplete=false;complete=false;retryAt=e.retryAt||retryAt;}
  }
  seenIds=listings.map(j=>source.id+':'+j.externalPath.split('_').at(-1));let detailBlocked=false;
  const candidates=listings.filter(j=>isRelevant(j.title));
  // Production refreshes reuse stored descriptions and rotate a bounded detail batch.
  // Every listing is still checked each run; new/missing descriptions are fetched first.
  const cached=new Map((source.existingJobs||[]).map(j=>[j.id,j]));
  const idOf=j=>source.id+':'+j.externalPath.split('_').at(-1);
  const detailTargets=Array.isArray(source.existingJobs)?workdayDetailTargets(candidates,cached,graduatePaths,idOf):null;
  jobs=await mapLimit(candidates,4,async j=>{
   const previous=cached.get(idOf(j));
   let d=null;if(!detailBlocked&&(!detailTargets||detailTargets.has(idOf(j))))try{d=(await getJSON(api+j.externalPath)).jobPostingInfo;if(!d?.jobDescription){d=null;complete=false;}}catch(e){complete=false;retryAt=e.retryAt||retryAt;if(/HTTP (?:401|403|429|247)/.test(e.message)||e.retryAt)detailBlocked=true;}
   const loc=workdayLocation(d,j.locationsText,previous?.location);
   if(!countryFacet&&!israel.test(loc+' '+j.externalPath))return null;
   return {id:idOf(j),sourceId:source.id,requisitionId:d?.jobReqId||previous?.requisitionId||null,careerLevel:graduatePaths.has(j.externalPath)?'graduate':!graduateComplete?previous?.careerLevel||null:null,title:j.title,location:loc,url:source.host+'/en-US/'+source.board+j.externalPath,description:d?plain(d.jobDescription||''):previous?.description||'',publishedAt:d?.startDate||previous?.publishedAt||null,publishedAge:d?.postedOn||j.postedOn||previous?.publishedAge||null,detailComplete:!!d||!!previous?.detailComplete,detailCheckedAt:d?new Date().toISOString():previous?.detailCheckedAt||null,requirements:d?null:previous?.requirements||null};
  });
 }
 if(source.type==='amazon'){
  let list=[];
  for(let offset=0;offset<1000;offset+=100){const d=await getJSON(`https://www.amazon.jobs/en/search.json?base_query=Annapurna&country=ISR&offset=${offset}&result_limit=100`);if(d.error||!Array.isArray(d.jobs))throw new Error('מבנה מקור Amazon השתנה');total=d.hits;list.push(...d.jobs);if(offset+d.jobs.length>=total||!d.jobs.length)break;}
  complete=list.length>=total;
  list=list.filter(j=>j.country_code==='ISR'&&/annapurna/i.test(j.company_name+' '+j.business_category));
  seenIds=list.map(j=>'amazon:'+j.id);
  jobs=list.filter(j=>isRelevant(j.title)).map(j=>({id:'amazon:'+j.id,sourceId:source.id,title:j.title,location:j.location||j.city,url:'https://www.amazon.jobs'+j.job_path,description:plain([j.description,j.basic_qualifications,'Preferred qualifications',j.preferred_qualifications].join('\n')),requirements:plain(j.basic_qualifications),publishedAt:j.posted_date||null,detailComplete:true}));
 }
 if(source.type==='rad'){
  let links=[];complete=false;
  for(let page=1;page<=15;page++){
   const url=page===1?source.url:source.url+`page/${page}/`;
   const html=await(await get(url)).text();
   const chunk=[...html.matchAll(/href="(https:\/\/www\.rad\.com\/career\/[^"?#]+\/?)"/g)].map(m=>m[1]).filter(u=>!u.includes('/page/')&&!u.includes('/feed/'));
   links.push(...chunk);
   if(!html.includes(`/career/page/${page+1}/`)){complete=true;break;}
  }
  links=[...new Set(links)];total=links.length;
  jobs=await mapLimit(links,4,async url=>{
   const html=await(await get(url)).text();let d=null;
   for(const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)){try{const obj=JSON.parse(m[1]);const arr=obj['@graph']||[obj];d=arr.find(x=>x['@type']==='JobPosting')||d;}catch{}}
   const title=plain(d?.title||html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||'');
   const body=plain(d?.description||html.match(/<div[^>]*class="[^"]*entry-content[^"]*"[^>]*>([\s\S]*?)<\/article>/)?.[1]||'');
   const loc=d?.jobLocation?.address;const location=loc?[loc.addressLocality,loc.addressCountry].filter(Boolean).join(', '):(/RAD Headquarters|Tel.Aviv|תל אביב/.test(body)?'Tel Aviv, Israel':'');
   if(!israel.test(location+' '+body)||!isRelevant(title))return null;
   return {id:'rad:'+url.split('/').filter(Boolean).at(-1),sourceId:source.id,title,location:location||'Israel',url,description:body,publishedAt:d?.datePosted||null,detailComplete:!!body};
  });
  seenIds=links.map(u=>'rad:'+u.split('/').filter(Boolean).at(-1));
 }

 if(source.type==='solaredge'){
  const base=source.url+'?country=Israel';
  const html=await(await get(base)).text();
  const m=html.match(/<script[^>]*data-drupal-selector="drupal-settings-json"[^>]*>([\s\S]*?)<\/script>/);
  if(!m)throw new Error('מבנה עמוד SolarEdge השתנה');
  const settings=JSON.parse(m[1]);const country=settings.positions?.Israel;
  if(!country)throw new Error('נתוני ישראל לא נמצאו');
  const list=Object.values(country).flatMap(cat=>Object.values(cat).flat());total=list.length;
  seenIds=list.map(j=>'solaredge:'+j.clean_pid);
  jobs=await mapLimit(list.filter(j=>isRelevant(j.pname)),4,async j=>{
   const url=base+'&position=comeet-'+j.clean_pid;let desc='';
   try{const detail=await(await get(url)).text();
   for(const m of detail.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)){try{const d=JSON.parse(m[1]);if(d['@type']==='JobPosting')desc=plain([d.description,d.qualifications].filter(Boolean).join('\n'));}catch{}}
   if(!desc){const section=detail.match(/class="[^"]*(?:job-description|position-description)[^"]*"[^>]*>([\s\S]*?)<\/article>/);if(section)desc=plain(section[1]);}
   }catch{}
   return {id:'solaredge:'+j.clean_pid,sourceId:source.id,title:j.pname,location:j.city+', Israel',url,description:desc,publishedAt:null,detailComplete:!!desc};
  });
 }
 if(source.type==='elbit'||source.type==='iai'){
 const elbit=source.type==='elbit';
 const rows=await getJSON(elbit?'https://elbitsystemscareer.com/cron/jobs.json':iaiFeedURL(await (await get(iaiBoard)).text()));
 if(!Array.isArray(rows)||!rows.length||rows.some(j=>elbit?!j.jobId||!j.jobTitle:!j.id||!j.tl))throw new Error('מבנה קובץ המשרות הרשמי השתנה');
 total=rows.length;seenIds=rows.map(j=>source.id+':'+(elbit?j.jobId:j.id));
 const decode=s=>plain(plain(String(s||'')).replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
 jobs=rows.map(j=>({id:source.id+':'+(elbit?j.jobId:j.id),sourceId:source.id,title:elbit?j.jobTitle:j.tl,location:elbit?(j.locationAddress||'ישראל - מיקום מפורט בתיאור המשרה'):(j.ct+' , ישראל'),url:elbit?'https://elbitsystemscareer.com/jobs/?jobId='+j.jobId:'https://jobs.iai.co.il/job/'+j.id+'/',description:decode(elbit?[j.description,j.requirements,j.skills].filter(Boolean).join('\n'):j.dc),publishedAt:elbit?j.openDate?.slice(0,10)||null:null,detailComplete:true}));
 }
 if(source.type==='qualcomm'){
 const d=await getJSON('https://careers.qualcomm.com/api/apply/v2/jobs?domain=qualcomm.com&location=Israel&start=0&num=100');
 if(!Array.isArray(d.positions))throw new Error('מקור Qualcomm דורש חיבור מותאם');
 complete=false;total=d.count||d.positions.length;
 jobs=d.positions.filter(j=>israel.test((j.locations||[]).join(' '))&&isRelevant(j.name)).map(j=>({id:'qualcomm:'+j.id,sourceId:source.id,title:j.name,location:(j.locations||[]).join(' · '),url:'https://careers.qualcomm.com/careers/job/'+j.id,description:plain(j.job_description||''),detailComplete:!!j.job_description,publishedAt:null}));
 seenIds=jobs.map(j=>j.id);
 }
 jobs=jobs.filter(Boolean);
 if(!jobs.length&&!(source.type==='workday'&&complete)) return {sourceId:source.id,state:'attention',message:'לא נאספו משרות רלוונטיות. נדרש אימות ידני לפני הסקת מסקנות.',jobs:[],complete:false,checkedAt:start,total};
 return {sourceId:source.id,state:complete?'ok':'partial',message:complete?'הרשימה נאספה בהצלחה. ההתאמה נקבעת לפי הטקסט הזמין.':'נאסף חלק מהמקור. הכיסוי עדיין אינו מלא.',jobs,complete,seenIds,checkedAt:start,total,...(retryAt?{retryAt}:{})};
 }catch(e){return {sourceId:source.id,state:'error',message:String(e.message||e),...(e.retryAt?{retryAt:e.retryAt}:{}),jobs:[],complete:false,checkedAt:start};}
}
