import {load} from 'cheerio/slim';
import {plain,classify} from './matching.mjs';
import {pooled} from './discovery.mjs';
import {collectionFetch} from './collection-budget.mjs';
import fallback from '../data/rafael-fallback.json' with {type:'json'};

const BOARD='https://www.drushim.co.il/%D7%93%D7%A8%D7%95%D7%A9%D7%99%D7%9D-27381-%D7%A8%D7%A4%D7%90%D7%9C/';
const FALLBACK_MAX_AGE=14*24*60*60*1000;
const relevant=/optics|optical|photonics|integration|אלקטרואופטיקה|אופטיקה|אינטגרציה|engineer|design|verification|validation|fpga|firmware|hardware|electrical|אלקטרוניקה|חשמל|מהנדס|הנדסאי|בקרה|מערכת|אלגוריתם|אלגוריתמי|RF|DSP|ASIC|SoC|Board/i;

async function fetchHtml(url){
 for(let attempt=0;attempt<3;attempt++){
  const response=await collectionFetch(url,{headers:{'User-Agent':'EEJobsIL job index (+links to employer career sites)','Accept':'text/html'},signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw new Error('מקור הגיב HTTP '+response.status);
  const html=await response.text();
  if(html.length>1000)return html;
 }
 throw new Error('המקור החזיר עמוד ריק');
}

// Israel Aerospace Industries: its own careers site shows automated visitors a browser check, which we respect.
// Like Rafael, it also publishes openings on its public Drushim page; only that part of its openings can be shown.
const IAI_BOARD='https://www.drushim.co.il/%D7%93%D7%A8%D7%95%D7%A9%D7%99%D7%9D-183961-%D7%AA%D7%A2%D7%A9%D7%99%D7%99%D7%94-%D7%90%D7%95%D7%95%D7%99%D7%A8%D7%99%D7%AA/';
const IAI_NAME='התעשייה האווירית';
export async function collectIAIPublic(fetchPage=fetchHtml){
 const profile=nextData(await fetchPage(IAI_BOARD))?.props?.pageProps?.profile;
 if(!Array.isArray(profile?.jobs)||profile.name!==IAI_NAME)throw new Error('מבנה לוח התעשייה האווירית בדרושים השתנה');
 const rows=profile.jobs.filter(j=>j?.companyName===IAI_NAME&&j.id&&j.title&&j.jobUrl);
 let failures=0;
 const jobs=(await pooled(rows,2,async row=>{
  try{
   const url=new URL(row.jobUrl,'https://www.drushim.co.il');
   if(url.origin!=='https://www.drushim.co.il')throw new Error('קישור המשרה אינו בלוח');
   const detail=nextData(await fetchPage(url.href))?.props?.pageProps?.job;
   if(detail?.companyName!==IAI_NAME)throw new Error('פרטי המשרה לא אומתו');
   const description=plain([...(detail.description||[]),'דרישות התפקיד',...(detail.requirements||[])].join('\n'));
   if(description.length<40)throw new Error('תיאור המשרה חסר');
   return {id:'iai:drushim-'+row.id,sourceId:'iai',title:plain(row.title),location:(detail.cities||row.cities||[]).join(' · ')||'ישראל',url:url.href,description,requirements:plain((detail.requirements||[]).join('\n'))||null,publishedAt:detail.publishedDate||row.publishedAtIso||null,detailComplete:true,availabilityUnverified:true};
  }catch{failures++;return null;}
 })).filter(Boolean).filter(j=>classify(j).fit!=='irrelevant');
 if(rows.length&&failures===rows.length)throw new Error('פרטי המשרות של התעשייה האווירית לא נקראו');
 return {jobs,total:rows.length,complete:false,seenIds:rows.map(j=>'iai:drushim-'+j.id)};
}

function nextData(html){
 const $=load(html),raw=$('#__NEXT_DATA__').text();
 if(!raw)throw new Error('נתוני לוח רפאל לא נמצאו');
 return JSON.parse(raw);
}

export function parseRafaelBoard(html){
 const profile=nextData(html)?.props?.pageProps?.profile;
 if(!Array.isArray(profile?.jobs))throw new Error('מבנה לוח רפאל השתנה');
 const rows=profile.jobs.filter(j=>j?.companyName==='רפאל');
 if(!rows.length)throw new Error('לא נמצאו משרות רפאל בלוח הציבורי');
 for(const j of rows)if(!j.id||!j.title||!j.jobUrl||!j.externalApplyUrl)throw new Error('רשומת רפאל חסרה מידע חיוני');
 return rows;
}

export function parseRafaelDetail(html){
 const job=nextData(html)?.props?.pageProps?.job;
 if(!job||job.companyName!=='רפאל'||!job.id||!job.title)throw new Error('פרטי משרת רפאל לא אומתו');
 return job;
}

function officialUrl(value){
 const url=new URL(value);
 if(url.protocol!=='https:'||url.hostname!=='career.rafael.co.il')throw new Error('קישור ההגשה אינו שייך לרפאל');
 return url.href;
}

export function activeRafaelFallback(now=Date.now()){
 const capturedAt=Date.parse(fallback.capturedAt);
 if(!Number.isFinite(capturedAt)||now<capturedAt||now-capturedAt>FALLBACK_MAX_AGE)return null;
 const jobs=(Array.isArray(fallback.jobs)?fallback.jobs:[]).filter(job=>{
  try{return job?.id?.startsWith('rafael:')&&job.sourceId==='rafael'&&job.availabilityUnverified===true&&officialUrl(job.url)&&job.title&&job.location&&job.description;}
  catch{return false;}
 });
 if(!jobs.length)return null;
 return {capturedAt:fallback.capturedAt,jobs:jobs.map(job=>({...job,sourceObservedAt:fallback.capturedAt}))};
}

export async function collectRafael(){
 const rows=parseRafaelBoard(await fetchHtml(BOARD));
 const candidates=rows.filter(j=>relevant.test(j.title+' '+(j.description||'')));
 let failures=0;
 const jobs=(await pooled(candidates,4,async row=>{
  try{
   const detail=parseRafaelDetail(await fetchHtml(new URL(row.jobUrl,'https://www.drushim.co.il').href));
   const description=plain([...(detail.description||[]),'דרישות התפקיד',...(detail.requirements||[])].join('\n'));
   if(description.length<40)throw new Error('תיאור המשרה חסר');
   return {id:'rafael:'+detail.id,sourceId:'rafael',title:plain(detail.title),location:(detail.cities||row.cities||[]).join(' · ')||'ישראל',url:officialUrl(detail.externalApplyUrl),description,requirements:plain((detail.requirements||[]).join('\n'))||null,publishedAt:detail.publishedDate||row.publishedAtIso||null,publishedAge:detail.publishedAt||row.publishedAt||null,detailComplete:true,availabilityUnverified:true,secondarySourceUrl:new URL(row.jobUrl,'https://www.drushim.co.il').href};
  }catch{failures++;return null;}
 })).filter(Boolean).filter(j=>classify(j).fit!=='irrelevant');
 if(!jobs.length)throw new Error('לא נאספו משרות רפאל רלוונטיות');
 return {jobs,total:rows.length,listed:rows.length,detailFailures:failures,complete:false,seenIds:rows.map(j=>'rafael:'+j.id)};
}

export async function scanRafael(source){
 const checkedAt=new Date().toISOString();
 try{
  const result=await collectRafael();
  return {...result,sourceId:source.id,checkedAt,state:'partial',message:'אתר הקריירה הרשמי של רפאל חוסם איסוף שרת. המשרות אומתו דרך לוח ציבורי עדכני שמפנה להגשה באתר רפאל; הזמינות מסומנת כלא מאומתת ישירות.'};
 }catch(error){
  const active=activeRafaelFallback();
  if(active)return {sourceId:source.id,checkedAt,sourceObservedAt:active.capturedAt,state:'partial',jobs:active.jobs,complete:false,total:active.jobs.length,seenIds:active.jobs.map(j=>j.id),message:`החיבור החי לרפאל נחסם (${String(error.message||error)}). מוצג צילום מאומת מ-${active.capturedAt}, והזמינות מסומנת כלא מאומתת ישירות.`};
  return {sourceId:source.id,checkedAt,state:'error',jobs:[],complete:false,message:String(error.message||error)};
 }
}
