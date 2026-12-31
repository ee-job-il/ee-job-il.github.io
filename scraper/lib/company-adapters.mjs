import {load} from 'cheerio/slim';
import {plain,classify} from './matching.mjs';
import {fetchText,isIsraeli,pooled} from './discovery.mjs';
import {collectionFetch} from './collection-budget.mjs';
export function parseGoogle(html){
 const match=html.match(/key: 'ds:1', hash: '[^']+', data:([\s\S]*?), sideChannel:/);
 if(!match)throw new Error('נתוני Google לא זוהו בעמוד הרשמי');
 const data=JSON.parse(match[1]);if(!Array.isArray(data[0])||!Number.isFinite(data[2]))throw new Error('מבנה Google השתנה');
 const $=load(html);const links=new Map();$('a[href]').each((_,e)=>{const href=$(e).attr('href');const id=href?.match(/jobs\/results\/(\d+)-/);if(id)links.set(id[1],new URL(href,'https://www.google.com/about/careers/applications/').href)});
 return {total:data[2],jobs:data[0].map(j=>{if(!j[0]||!j[1]||!Array.isArray(j[9])||!links.has(j[0]))throw new Error('רשומת Google חסרה מידע חיוני');return {id:'google:'+j[0],sourceId:'google',title:j[1],location:j[9].map(l=>l[0]).join(' · '),url:links.get(j[0]),description:plain([j[10]?.[1],j[3]?.[1],j[4]?.[1]].filter(Boolean).join('\n')),requirements:plain(j[19]?.[1]||j[4]?.[1]||''),publishedAt:null,detailComplete:!!j[19]?.[1]};})};
}
export async function collectGoogle(){let all=[],total=null;for(let page=1;page<=50;page++){const {text}=await fetchText('https://www.google.com/about/careers/applications/jobs/results/?location=Israel&page='+page);const d=parseGoogle(text);total=d.total;all.push(...d.jobs);if(!d.jobs.length||all.length>=total)break;}const jobs=[...new Map(all.map(j=>[j.id,j])).values()].filter(j=>isIsraeli(j.location));return {jobs,total,complete:jobs.length>=total,seenIds:jobs.map(j=>j.id)};}
export async function collectMicrosoft(){
 const {text}=await fetchText('https://www.microsoftrnd.co.il/jobs');const $=load(text);const listings=new Map();$('a[href*="JobDetails?JobSeqNo="]').each((_,e)=>{const a=$(e),id=a.attr('href').match(/JobSeqNo=(\d+)/)?.[1];if(!id)return;const card=a.closest('.information');listings.set(id,{id,title:a.text().trim(),location:card.find('.job-location').text().replace(/\|/g,'').trim(),publishedAt:card.find('.job-date').attr('aria-label')});});if(!listings.size)throw new Error('לא נמצאו משרות בלוח Microsoft ישראל');
 let failures=0;const jobs=(await pooled([...listings.values()],3,async j=>{try{const url='https://www.microsoftrnd.co.il/JobDetails?JobSeqNo='+j.id;const {text}=await fetchText(url);const d=load(text);const description=plain(d('.description').first().html()||'');if(description.length<100)throw new Error('תיאור משרה חסר');return {id:'microsoft:'+j.id,sourceId:'microsoft',title:j.title,location:j.location+' · Israel',url,description,requirements:null,publishedAt:j.publishedAt?new Date(j.publishedAt).toISOString():null,detailComplete:true};}catch{failures++;return null;}})).filter(Boolean);
 return {jobs,total:listings.size,complete:!failures,seenIds:jobs.map(j=>j.id)};
}
export async function scanCompany(source,collect){const checkedAt=new Date().toISOString();try{const r=await collect();return {...r,jobs:r.jobs.filter(j=>classify(j).fit!=='irrelevant'),sourceId:source.id,checkedAt,state:r.complete?'ok':'partial',message:r.complete?'לוח המשרות הרשמי נאסף בהצלחה.':'נאסף חלק מלוח המשרות הרשמי.'};}catch(e){return {sourceId:source.id,checkedAt,state:'error',jobs:[],complete:false,message:e.message,...(e.retryAt?{retryAt:e.retryAt}:{})};}}

export function parseNess(data){
 if(!Array.isArray(data.allOrderDetailsList)||!Number.isFinite(Number(data.getTotalCount)))throw new Error('מבנה Ness השתנה');
 const rows=data.allOrderDetailsList;
 const jobs=rows.filter(j=>!/SAP|תומכ|תומך|טכנאי.{0,12}(?:PC|מחש|רשת)|רכש IT/i.test(j.title)&&/הנדסת חשמל|אלקטרוניקה|פיתוח חומרה|בדיקות.{0,20}חומרה|embedded|board design|\bfpga\b|\bNPI\b|מעבדה Q&R|הנדסת חומרה|מהנדס.{0,15}(?:מערכת|אינטגרציה|חשמל|חומרה)|כרטיסים אלקטרוניים|\bPCBA?\b|\bBGA\b|הנדסאי.{0,6}חשמל|hardware engineer|electrical engineer/i.test(j.title+' '+j.posDescription)).map(j=>{if(!j.index||!j.title||!j.posDescription)throw new Error('רשומת Ness חסרה מידע');return {id:'ness:'+j.index,sourceId:'ness',title:j.title.trim(),location:j.posLocation+' · ישראל',url:'https://www.ness-tech.co.il/careers/job/'+j.index,description:plain(j.posDescription),requirements:null,publishedAt:null,detailComplete:true};});
 return {jobs,total:Number(data.getTotalCount),complete:rows.length>=Number(data.getTotalCount),seenIds:rows.map(j=>'ness:'+j.index)};
}
export async function collectNess(){const {text}=await fetchText('https://www.ness-tech.co.il/careers/api/Careers/GetAllItems');return parseNess(JSON.parse(text));}

export function parseEthernityPages(rows){
 if(!Array.isArray(rows))throw new Error('מבנה עמודי Ethernity השתנה');
 const byReq=new Map();
 for(const row of rows){
 if(!/https:\/\/ethernitynet\.com\/careers-4\/[^/]+/.test(row.link||''))continue;
 const title=plain(row.title?.rendered||'');if(/^IT System Engineer|Linux IT/i.test(title))continue;if(!isIsraeli(title+' '+row.link))continue;
 const $=load(row.content?.rendered||'');$('form,script,style').remove();const description=plain($.root().html()).split('Submit Application')[0].replace(/\[\/?(?:vc_|ninja_)[^\]]*\]/g,'').trim();if(description.length<100)continue;
 const req=title.match(/#(\d+)/)?.[1]||String(row.id);
 const job={id:'ethernity:'+req,sourceId:'ethernity',title,location:'Lod Business Park, Israel',url:row.link,description,requirements:null,publishedAt:null,detailComplete:true,availabilityUnverified:true};
 if(!byReq.has(req)||isIsraeli(row.link))byReq.set(req,job);
 }
 const jobs=[...byReq.values()];return {jobs,total:jobs.length,complete:false,seenIds:jobs.map(j=>j.id)};
}
export async function collectEthernity(){const {text}=await fetchText('https://ethernitynet.com/wp-json/wp/v2/pages?search=engineer&per_page=100');const r=parseEthernityPages(JSON.parse(text));if(!r.jobs.length)throw new Error('לא נמצאו עמודי משרות עם מיקום ישראל מאומת');return r;}
export async function scanInuitive(source){const checkedAt=new Date().toISOString();try{const {text}=await fetchText(source.url);const $=load(text);const section=$('#all-jobs');if(!section.length||!/Current openings/i.test(section.text()))throw new Error('מבנה עמוד המשרות השתנה');if(section.find('a[href],h3,h4,article,[data-job]').length)throw new Error('נמצאו רשומות חדשות; נדרש להתאים את איסוף הפרטים לפני פרסומן');return {sourceId:source.id,checkedAt,state:'ok',jobs:[],complete:true,seenIds:[],total:0,message:'עמוד הקריירה הרשמי נסרק. אזור Current openings ריק כרגע; אין בו משרות להצגה.'};}catch(e){return {sourceId:source.id,checkedAt,state:'error',jobs:[],complete:false,message:e.message};}}

export async function scanMaris(source){const checkedAt=new Date().toISOString();try{const {text}=await fetchText(source.url);const $=load(text);const links=$('a[href]').map((_,e)=>({url:$(e).attr('href'),label:$(e).text().trim()})).get().filter(x=>/See Position Details/i.test(x.label));if(!links.length)throw new Error('לא נמצאו קישורי המשרות במבנה הידוע');return {sourceId:source.id,checkedAt,state:'attention',jobs:[],complete:false,total:links.length,message:'נמצאו '+links.length+' תפקידים בעמוד הקריירה הרשמי, אך מיקום המשרות בישראל לא אומת. הן אינן מפורסמות במאגר עד לאימות המיקום והזמינות.'};}catch(e){return {sourceId:source.id,checkedAt,state:'error',jobs:[],complete:false,message:e.message};}}

// Endpoint published in the official Quantum Source careers page.
export function parseQuantumSource(rows){
 if(!Array.isArray(rows))throw new Error('מבנה לוח Quantum Source השתנה');
 let unknown=0;
 const jobs=rows.map(j=>{
  if(!j.id||!j.title||!j.location||!j.description||!j.applyUrl){unknown++;return null;}
  const url=new URL(j.applyUrl);if(url.protocol!=='https:'||url.hostname!=='qslabshr.careers.hibob.com'){unknown++;return null;}
  if(!isIsraeli(j.location))return null;
  return {id:'quantumsource:'+j.id,sourceId:'quantumsource',title:plain(j.title),location:plain(j.location),url:url.href,description:plain([j.description,j.responsibilities,j.requirements].filter(Boolean).join('\n')),requirements:plain(j.requirements||''),publishedAt:null,detailComplete:true};
 }).filter(Boolean);
 return {jobs,total:rows.length,complete:!unknown,seenIds:jobs.map(j=>j.id)};
}
export async function collectQuantumSource(){const {text}=await fetchText('https://hibob-wb-suf4.vercel.app/api/jobs');return parseQuantumSource(JSON.parse(text));}

// Toga Networks: its careers page (toga-jobs.hunterhrms.com) loads all open jobs in one request. An ad not touched for a year is dropped.
export function parseToga(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.some(j=>!j.jobId||!j.jobTitle))throw new Error('מבנה לוח Toga השתנה');
 const text=v=>plain(plain(v||''));
 const jobs=rows.filter(j=>now-Date.parse(j.updateDate||j.openDate)<365*86400000).map(j=>{const requirements=text(j.requirements);const description=[text(j.description),text(j.skills),'Requirements',requirements].filter(Boolean).join('\n');
  return {id:'toga:'+j.jobId,sourceId:'toga',title:text(j.jobTitle),location:(j.locationAddress||'Hod Hasharon').replace(/\s*\\\s*/g,' / ')+', Israel',url:'https://toga-jobs.hunterhrms.com/#'+j.jobId,description,requirements,publishedAt:j.openDate||null,detailComplete:description.length>100};});
 return {jobs,total:rows.length,complete:true,seenIds:jobs.map(j=>j.id)};
}
export async function collectToga(){
 const response=await collectionFetch('https://niloo-server-staging-3c42ff48f81a.herokuapp.com/actions-toga',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cmd:'get-jobs'}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('לוח Toga החזיר HTTP '+response.status);return parseToga(await response.json());
}
// Astronautics C.A. writes all its open jobs in one text on its careers page: a title, "תיאור התפקיד:", the ad, and an address to apply to.
export function parseAstronautics(html){
 const $=load(html);$('script,style,noscript').remove();
 const lines=plain($('body').html()||'').split('\n').map(l=>l.replace(/[\u200b\u00a0]/g,' ').trim()).filter(Boolean);
 const starts=lines.flatMap((l,i)=>/^תיאור התפקיד/.test(l)&&i?[i-1]:[]);
 if(!starts.length)throw new Error('לא זוהו משרות בעמוד הקריירה של Astronautics');
 const jobs=starts.map((from,k)=>{const end=lines.findIndex((l,i)=>i>from&&/^להגשת מועמדות|^jobs@/i.test(l)),title=lines[from];
  const description=lines.slice(from+1,Math.min(end<0?lines.length:end,starts[k+1]??lines.length)).join('\n');
  return {id:'astronautics:'+title,sourceId:'astronautics',title,location:'Israel',url:'https://www.astronautics.co.il/careers#'+encodeURIComponent(title),description,requirements:null,publishedAt:null,detailComplete:description.length>100};}).filter(j=>j.title.length<80);
 return {jobs,total:starts.length,complete:jobs.length===starts.length,seenIds:jobs.map(j=>j.id)};
}
export async function collectAstronautics(){return parseAstronautics((await fetchText('https://www.astronautics.co.il/careers')).text);}
export function parseAbraPage(payload){
 const data=payload?.data;
 if(payload?.success!==true||typeof data?.html!=='string'||!Number.isFinite(data.total)||!Number.isFinite(data.loaded)||typeof data.has_more!=='boolean')throw new Error('מבנה לוח Abra השתנה');
 const $=load(data.html);const listings=$('.career__our-careers-item').map((_,e)=>{
  const card=$(e),link=card.find('a.title').first(),href=link.attr('href');if(!href)throw new Error('קישור משרת Abra חסר');const url=new URL(href);
  if(url.protocol!=='https:'||url.hostname!=='www.abra-it.com'||!url.pathname.startsWith('/career/'))throw new Error('קישור משרת Abra לא תואם למקור הרשמי');
  const raw=card.find('.tags li').first().text().trim();
  // The official Israeli board uses Center alongside Haifa, Jerusalem and Ashkelon.
  const location=raw==='Center'?'מרכז הארץ, ישראל':raw;
  return {url:url.href,title:link.text().trim(),location};
 }).get();
 if(data.total>0&&!listings.length&&data.has_more)throw new Error('דף משרות Abra ריק למרות שיש עמודים נוספים');
 return {...data,listings};
}
export async function collectAbra(){
 const listings=new Map();let total=0,offset=0,complete=false,previousTotal=null;
 for(let page=0;page<100;page++){
  const form=new FormData();for(const [key,value] of Object.entries({action:'abra_ajax_filter_jobs',offset:String(offset),search:'',department:'',category:'',location:'',attendance:'',workplace_type:''}))form.append(key,value);
  const response=await collectionFetch('https://www.abra-it.com/wp-admin/admin-ajax.php',{method:'POST',body:form,signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw new Error('לוח Abra החזיר HTTP '+response.status);
  const data=parseAbraPage(await response.json());total=data.total;if(previousTotal!==null&&total!==previousTotal)throw new Error('לוח Abra השתנה במהלך האיסוף; נדרשת סריקה חוזרת');previousTotal=total;
  for(const entry of data.listings)listings.set(entry.url,entry);
  if(!data.has_more){complete=listings.size>=total;break;}
  if(data.loaded<=offset)throw new Error('דפדוף לוח Abra לא התקדם');offset=data.loaded;
 }
 let failures=0,unknown=0;
 const candidates=[...listings.values()].filter(j=>/engineer|fpga|hardware|embedded|verification|validation|electrical|אלקטר|מהנדס|אינטגר|חשמל|firmware|VLSI|ASIC|system/i.test(j.title));
 const jobs=(await pooled(candidates,3,async entry=>{
  if(!entry.location){unknown++;return null;}if(!isIsraeli(entry.location))return null;
  try{const {text}=await fetchText(entry.url);const $=load(text);const description=plain($('.position__description').html()||'');if(description.length<100)throw new Error('תיאור משרה חסר');return {id:'abra:'+entry.url,sourceId:'abra',...entry,description,requirements:null,publishedAt:null,detailComplete:true};}catch{failures++;return null;}
 })).filter(Boolean);
 return {jobs,total,complete:complete&&!failures&&!unknown,seenIds:jobs.map(j=>j.id),detailFailures:failures,unknownLocations:unknown,listed:listings.size};
}

// Public Talemetry JSON used by these employers' own career search pages.
export function parseTalemetry(data){
 if(!Number.isInteger(data.current_page)||!Number.isInteger(data.per_page)||data.per_page<1||!Number.isInteger(data.total_entries)||data.total_entries<0||!Array.isArray(data.entries))throw new Error('מבנה לוח Talemetry השתנה');
 for(const j of data.entries)if(!j.id||!j.title||!j.location||!j.permalink)throw new Error('רשומת משרה חסרה מידע');
 return data;
}
export async function collectTalemetry(source){
 const origin=source.id==='synaptics'?'https://careers.synaptics.com':'https://jobs.sanmina.com';
 let all=[],total=null,complete=false;
 for(let page=1;page<=80;page++){
  const {text}=await fetchText(origin+'/search/jobs.json?location=Israel&page='+page);const d=parseTalemetry(JSON.parse(text));
  if(d.current_page!==page||total!==null&&total!==d.total_entries)throw new Error('לוח המשרות השתנה במהלך הדפדוף');total=d.total_entries;all.push(...d.entries);
  if(all.length>=total){complete=true;break;}if(!d.entries.length)break;
 }
 let failed=0,unknown=0;const jobs=(await pooled(all,3,async j=>{
  const location=[j.location.locality,j.location.region_full,j.location.country].filter(Boolean).join(', ');
  if(!j.location.country){unknown++;return null;}if(!/^Israel$/i.test(j.location.country))return null;
  const url=origin+'/jobs/'+encodeURIComponent(j.id)+'-'+encodeURIComponent(j.permalink);let description='';
  try{const {text}=await fetchText(url);const $=load(text);description=plain($('.job-description,[itemprop=description]').first().html()||'');if(!description)failed++;}catch{failed++;}
  return {id:source.id+':'+j.id,sourceId:source.id,title:j.title,location,url,description,requirements:null,publishedAt:null,detailComplete:description.length>100};
 })).filter(Boolean);
 return {jobs,total,complete:complete&&!failed&&!unknown,seenIds:jobs.map(j=>j.id)};
}
export function parseSiemensPage(html,url){
 const $=load(html),entries=[];
 $('article.article--result').each((_,e)=>{const card=$(e),anchor=card.find('h3 a[href*="/JobDetail/"]').first();const href=anchor.attr('href');if(!href)throw new Error('כרטיס Siemens ללא קישור');const link=new URL(href,url);if(link.origin!=='https://jobs.siemens.com')throw new Error('קישור Siemens מחוץ למקור הרשמי');entries.push({id:link.pathname.split('/').at(-1),url:link.href,title:anchor.text().trim(),location:card.find('.list-item-location').first().text().replace(/\s+/g,' ').trim()});});
 const next=$('.paginationNextLink a').attr('href');if(!entries.length&&!/No jobs found|No results found|0 jobs/i.test($.root().text()))throw new Error('לא זוהו תוצאות Siemens');
 return {entries,next:next?new URL(next,url).href:null};
}
export async function collectSiemens(){
 let url='https://jobs.siemens.com/en_US/externaljobs/SearchJobs/Israel',all=new Map(),visited=new Set(),complete=false;
 for(let page=0;page<80;page++){
  if(visited.has(url)||!url.startsWith('https://jobs.siemens.com/en_US/externaljobs/SearchJobs/Israel'))throw new Error('דפדוף Siemens אינו תקין');visited.add(url);
  const {text}=await fetchText(url);const d=parseSiemensPage(text,url);for(const j of d.entries)all.set(j.id,j);
  if(!d.next){complete=true;break;}url=d.next;
 }
 let failures=0,unknown=0;
 const jobs=(await pooled([...all.values()],3,async j=>{
  if(!j.location){unknown++;return null;}if(!isIsraeli(j.location))return null;
  try{const {text}=await fetchText(j.url);const $=load(text);const description=plain($('.article__content__view__field__value').map((_,e)=>$.html(e)).get().join('\n'));if(description.length<100)throw new Error('תיאור Siemens חסר');return {...j,id:'siemens:'+j.id,sourceId:'siemens',description,requirements:null,publishedAt:null,detailComplete:true};}catch{failures++;return null;}
 })).filter(Boolean);
 return {jobs,total:all.size,complete:complete&&!failures&&!unknown,seenIds:jobs.map(j=>j.id)};
}

export function parseWindRiverPage(data){
 const pagination=data?.Pagination;if(data?.Success!==true||!Array.isArray(data.Results)||!pagination||!Number.isInteger(pagination.NofResults)||!Number.isInteger(pagination.NofPages)||!Number.isInteger(pagination.CurrentPage))throw new Error('מבנה לוח Wind River השתנה');
 const jobs=data.Results.map(row=>{const d=row.Document;if(!d?.jobrequisitionid?.[0]||!d?.title?.[0]||!Array.isArray(d.country)||!Array.isArray(d.location))throw new Error('רשומת Wind River חסרה מידע חיוני');const url=new URL(d.link?.[0]||'');if(url.origin!=='https://www.aptiv.com'||!url.pathname.startsWith('/en/jobs/search/open-positions/'))throw new Error('קישור המשרה אינו בלוח המעסיק הרשמי');if(!d.country.some(x=>/^(Israel|IL|ISR)$/i.test(x)))return null;if(!/wind\s*river/i.test((d.pbu||[]).join(' ')))return null;return {id:'windriver:'+d.jobrequisitionid[0],sourceId:'windriver',title:d.title[0],location:d.location.join(' · '),url:url.href,description:plain(d.jobdescription?.[0]||''),requirements:null,publishedAt:null,detailComplete:plain(d.jobdescription?.[0]||'').length>100};}).filter(Boolean);
 return {jobs,total:pagination.NofResults,pages:pagination.NofPages,page:pagination.CurrentPage};
}
export async function collectWindRiver(){
 const client='28fad22cfe584b879917858203dd97ce';let jobs=[],total=null,complete=false;const seenPages=new Set();
 for(let page=1;page<=100;page++){
 const response=await collectionFetch('https://aptivcareers.searchapi-na.hawksearch.com/api/v2/search/',{method:'POST',headers:{'Content-Type':'application/json','X-HawkSearch-ClientGuid':client},body:JSON.stringify({Keyword:'Wind river',FacetSelections:{language:['en'],country:['Israel']},PageNo:page,IndexName:'',IgnoreSpellcheck:true,IsInPreview:true,ClientGuid:client}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('לוח Wind River החזיר HTTP '+response.status);const d=parseWindRiverPage(await response.json());if(total!==null&&total!==d.total)throw new Error('לוח המשרות השתנה במהלך הדפדוף');total=d.total;if(seenPages.has(d.page))throw new Error('דפדוף לוח Wind River אינו מתקדם');seenPages.add(d.page);jobs.push(...d.jobs);if(!d.total||d.page>=d.pages){complete=true;break;}
 }
 const distinct=[...new Map(jobs.map(j=>[j.id,j])).values()];return {jobs:distinct,total:total||0,complete:complete&&distinct.every(j=>j.detailComplete),seenIds:distinct.map(j=>j.id)};
}
