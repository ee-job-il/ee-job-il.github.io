import {collectEmbedded} from './embedded-sources.mjs';
import {collectHTML} from './html-sources.mjs';
import {plain} from './matching.mjs';
import {isTechnicalTitle} from './categories.mjs';
import {upstreamError} from './upstream-http.mjs';
import {collectionFetch} from './collection-budget.mjs';
import {listedAshbyRows} from './ashby-postings.mjs';
import {collectComeetPublic} from './comeet-public.mjs';
import {collectPhenom} from './phenom.mjs';
import {workdayGraduateIds} from './workday-graduate.mjs';
const ISRAEL=/\bIsrael\b|ישראל|\bHaifa\b|Herzliya|Tel.?Aviv|Yokne.?am|Petah|Jerusalem|Raanana|Rehovot|Netanya|Caesarea|Kfar.?Saba|Ramat.?Gan|Giv.?at.?Shmuel|Givatayim|Or.?Yehuda|Nes.?Ziona|Rosh.?Ha.?ayin|Tirat.?Carmel|Omer|Misgav|Karmiel|Dimona|Binyamina|Hod.?Hasharon|Kiryat|Holon|Modiin|Migdal.?Haemek|Be.?er.?Sheva|Beersheba|חיפה|תל אביב|הרצליה|יקנעם|ירושלים|רחובות|נתניה|פתח תקווה|כפר סבא|גבעת שמואל|גבעתיים|אור יהודה|ראש העין|הוד השרון|באר שבע|מודיעין|נס ציונה|משגב|כרמיאל|דימונה|עומר|טירת כרמל/i;
const RELEVANT=/flight test|test specialist|prototyp|lab technician|development technician|מעבדה|optics|optical|photonics|integration|\bintegrators?\b|אינטגרטור|אלקטרואופטיקה|אופטיקה|אינטגרציה|engineer|algorithm developer|signal analyst|design|verification|validation|fpga|firmware|hardware|\bHW\b|\bDFT\b|\bIC\b|silicon|\bchip\b|\bSoC\b|\b(?:CPU|GPU)\b[^,]*architect|test platform|reliability lab|system architect|hardware architect|chip architect|soc architect|electrical|electronics|embedded|מהנדס|מהנדסת|אלקטרוניקה|חשמל|בקרה|הנדסאי/i;
export const isEngineeringTitle=title=>RELEVANT.test(title||'')||isTechnicalTitle(title);
export const isIsraeli=value=>ISRAEL.test(value||'');
export function isIsraeliLocation(location){
 if(!location)return false;if(typeof location==='string')return isIsraeli(location);
 const country=location.country_code||location.countryCode||location.country;
 const code=country&&typeof country==='object'?(country.code||country.name):country;
 if(code&&/^[A-Za-z]{2,3}$/.test(code))return /^(IL|ISR)$/i.test(code);
 if(code&&typeof code==='string'&&!/^(Israel|ישראל)$/i.test(code))return false;
 return isIsraeli([code,location.city,location.name,location.addressLocality,location.state,location.region].filter(Boolean).join(' '));
}
export async function fetchText(url){
 for(let attempt=0;attempt<3;attempt++){
 const r=await collectionFetch(url,{headers:{'User-Agent':'EEJobsIL job index (+links to employer career sites)','Accept':'application/json,text/html'},signal:AbortSignal.timeout(20000)});
 if(r.status===247)throw new Error('אתר החברה דורש בדיקת דפדפן וחוסם כרגע איסוף אוטומטי (HTTP 247)');
 if(!r.ok){const error=upstreamError(r);if([502,503,504].includes(r.status)&&attempt<2&&!error.retryAt){await r.body?.cancel();await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));continue;}await r.body?.cancel();throw error;}
 const text=await r.text();if(text.includes('/.well-known/sgcaptcha/'))throw new Error('אתר החברה מציג בדיקת דפדפן/CAPTCHA; איסוף אוטומטי אינו זמין כרגע');if(text.length>12_000_000)throw new Error('המקור גדול מדי לסריקה');return {text,url:r.url||url};
 }
}

function links(html,base){return [...html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)].map(m=>{try{return new URL(m[1].replace(/&amp;/g,'&'),base).href}catch{return ''}}).filter(Boolean)}
export async function discover(source,depth=0){
 if(depth>2)return {kind:'directory',url:source.url,message:'נדרש חיבור מותאם למערכת הגיוס.'};
 if(source.resolved)return source.resolved;
 let response;try{response=await fetchText(source.url);}catch(e){if(/404/.test(e.message)&&new URL(source.url).pathname!=='/'){response=await fetchText(new URL('/',source.url).href);}else throw e;}
 let {text:html,url}=response;
 // Public Comeet configuration is sometimes loaded by a separate integration script.
 const integrations=links(html,url).filter(u=>{try{return new URL(u).origin===new URL(url).origin&&/comeet[^/]*\.js(?:[?#]|$)/i.test(u)}catch{return false}}).slice(0,2);
 for(const script of integrations){try{html+='\n'+(await fetchText(script)).text}catch{}}
 // Normalize JSON-escaped URLs and HTML quote entities before detecting ATS links.
 html=html.replaceAll('\\/','/').replace(/&quot;|&#34;/g,'"').replace(/&#39;/g,"'");
 let pages=[html],urls=links(html,url);
 const absolute=[...html.matchAll(/https?:\/\/[^\s"'<>\\]+/g)].map(m=>m[0]);
 const direct=[url,...urls,...absolute];
 for(const u of direct){
  const site=u.match(/(wd\d+)\.myworkdaysite\.com\/recruiting\/([\w-]+)\/([\w-]+)/);if(site)return {kind:'workday',tenant:site[2],host:'https://'+site[2]+'.'+site[1]+'.myworkdayjobs.com',board:site[3]};
  let a=u.match(/apply\.workable\.com\/([\w-]+)/);if(a)return {kind:'workable',board:a[1]};
  a=u.match(/jobs\.ashbyhq\.com\/([\w-]+)/);if(a)return {kind:'ashby',board:a[1]};
  a=u.match(/careers\.smartrecruiters\.com\/([\w-]+)/);if(a)return {kind:'smartrecruiters',board:a[1]};
  let m=u.match(/(?:job-boards|boards)\.greenhouse\.io\/(?:embed\/job_board\?for=)?([\w-]+)/);if(m)return {kind:'greenhouse',board:m[1]};
  m=u.match(/jobs\.(eu\.)?lever\.co\/([\w-]+)/);if(m)return {kind:'lever',board:m[2],eu:!!m[1]};
  m=u.match(/([\w-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)/);if(m)return {kind:'workday',tenant:m[1],host:'https://'+m[1]+'.'+m[2]+'.myworkdayjobs.com',board:m[3]};
 }
 let uid=html.match(/(?:company_uid|comeet_uid|companyUid|companyUID|company-uid)["']?\s*[:=]\s*["']([\w.]+)["']/)?.[1];
 let token=html.match(/(?:comeet[._])?token["']?\s*[:=]\s*["']([a-zA-Z0-9_-]{10,})["']/)?.[1];
 const board=direct.find(u=>/comeet\.(?:com|co)\/(?:jobs|careers)\/[^/]+\/[\w.]+/.test(u));
 if(board){const m=board.match(/comeet\.(?:com|co)\/(?:jobs|careers)\/([^/]+)\/([\w.]+)/);uid=uid||m?.[2];const p=await fetchText(board);pages.push(p.text);urls.push(...links(p.text,p.url));token=token||p.text.match(/(?:comeet[._])?token["']?\s*[:=]\s*["']([a-zA-Z0-9_-]{10,})["']/)?.[1];}
 for(const page of pages){
  const next=page.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);if(next){try{const root=JSON.parse(next[1]);let config=null;function walk(x){if(!x||typeof x!=='object')return;if(x.company_uid&&x.token)config={uid:x.company_uid,token:x.token};for(const v of Object.values(x))if(typeof v==='object')walk(v)}walk(root);if(config){uid=config.uid;token=config.token}}catch{}}
  uid=uid||page.match(/(?:company_uid|comeet_uid|companyUid|companyUID|company-uid)["']?\s*[:=]\s*["']([\w.]+)["']/)?.[1];
 }
 if(uid&&token)return {kind:'comeet',uid,token};
 // Comeet hosted boards are a complete public listing even without an API token.
 if(board || /comeet\.(com|co)\/jobs\//.test(url))return {kind:'comeet-html',url:board||url};
 if(/application\/ld\+json/.test(html)&&/JobPosting/.test(html))return {kind:'jsonld',url};
 // A single ATS iframe is safe to follow; no arbitrary recursive crawling.
 const ats=urls.find(u=>/greenhouse\.io|jobs\.(?:eu\.)?lever\.co|comeet\.(?:com|co)\/(?:jobs|careers)/.test(u));
 if(ats&&ats!==url)return discover({...source,url:ats,resolved:null},depth+1);
 const details=[...new Set(urls.filter(u=>{try{return new URL(u).origin===new URL(url).origin&&/\/(?:position|job|careers|career|jobs)\/[^/?#]+\/?(?:[?#].*)?$/i.test(new URL(u).pathname)&&!/(?:feed|thank|privacy|working-at|open-positions)/i.test(u)&&u!==url}catch{return false}}))];
 if(details.length)return {kind:'linked-jsonld',url};
 const careerLink=urls.find(u=>{try{return new URL(u).origin===new URL(url).origin&&u!==url&&!/\/(?:feed|page)\//i.test(u)&&/\/(?:careers?|jobs|join-us|join-our-team|positions)(?:[/?#]|$)/i.test(u)}catch{return false}});
 if(careerLink&&depth<2)return discover({...source,url:careerLink,resolved:null},depth+1);
 return {kind:'directory',url,message:'האתר נגיש. נדרש חיבור מותאם למערכת הגיוס.'};
}
function flattenLD(root){const result=[];function walk(x){if(!x||typeof x!=='object')return;if(x['@type']==='JobPosting'||Array.isArray(x['@type'])&&x['@type'].includes('JobPosting'))result.push(x);for(const v of Object.values(x))if(typeof v==='object')walk(v)}walk(root);return result;}
function jsonLD(html){const out=[];for(const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)){try{out.push(...flattenLD(JSON.parse(m[1])))}catch{}}return out;}
export async function collectDiscovered(source){
 const checkedAt=new Date().toISOString();
 try{
 const connection=await discover(source);if(!new Set(['directory','html','embedded','workday','greenhouse','lever','ashby','workable','smartrecruiters','comeet','comeet-html','linked-jsonld','jsonld','breezy','oracle','eightfold','comeet-public','phenom']).has(connection.kind))throw new Error('סוג חיבור לא נתמך');let list=[],complete=true,total=0;
 const mk=(id,title,location,url,description,requirements=null,publishedAt=null,detailComplete=true)=>({id:source.id+':'+id,sourceId:source.id,title:plain(title),location:plain(location),url,description:plain(description),requirements:requirements?plain(requirements):null,publishedAt,detailComplete});
 if(connection.kind==='embedded'){const result=await collectEmbedded(source,connection);list=result.jobs;total=result.total;complete=result.complete;}
 if(connection.kind==='html'){const result=await collectHTML(source,connection);list=result.jobs;total=result.total;complete=result.complete;}
 if(connection.kind==='directory')return {sourceId:source.id,state:'pending',checkedAt,message:connection.message,jobs:[],complete:false,resolved:connection};
 if(connection.kind==='workday')return {delegate:{...source,type:'workday',...connection},resolved:connection};
 if(connection.kind==='eightfold'){
 // Newest first: if a later page is refused, the jobs that are missed are the oldest ones, never a new posting.
 let all=[];for(let start=0;start<1000;start+=10){let text;const url=connection.host+'/api/pcsx/search?domain='+connection.domain+'&query=&location=Israel&start='+start+'&sort_by=timestamp';try{({text}=await fetchText(url));}catch(e){if(!all.length)throw e;
  // one polite retry after a pause before giving up on the remaining pages
  await new Promise(r=>setTimeout(r,15000));try{({text}=await fetchText(url));}catch{complete=false;break;}}const d=JSON.parse(text).data;if(!Array.isArray(d?.positions))throw new Error('מבנה Eightfold השתנה');all.push(...d.positions);total=Number(d.count);if(!d.positions.length||all.length>=total)break;}complete=all.length>=total;
 const seen=new Set();all=all.filter(j=>!seen.has(j.id)&&seen.add(j.id));
 const efCache=new Map((source.existingJobs||[]).filter(x=>x.description).map(x=>[x.id,x]));
 // The employer's own graduate tag from its Workday board, when it has one (NVIDIA).
 const gradIds=await workdayGraduateIds(source);
 // e.g. standardized "Yokne'am Illit, North District, IL" next to plain "Israel, Yokneam": check both
 list=await pooled(all.filter(j=>isIsraeli([...(j.locations||[]),...(j.standardizedLocations||[])].join(' '))&&isEngineeringTitle(j.name)),2,async j=>{let description=efCache.get(source.id+':'+j.id)?.description||'';if(!description)try{const {text}=await fetchText(connection.host+'/api/pcsx/position_details?position_id='+j.id+'&domain='+connection.domain);const d=JSON.parse(text).data;description=d?.jobDescription||'';}catch{}const job=mk(j.id,j.name,(j.locations?.length?j.locations:j.standardizedLocations||[]).join(' · '),new URL(j.positionUrl||'/careers/job/'+j.id,connection.host).href,description,null,j.postedTs?new Date(j.postedTs*1000).toISOString():null,!!description);const req=String(j.atsJobId||j.displayJobId||'').toUpperCase();job.requisitionId=req||null;job.careerLevel=gradIds?(gradIds.has(req)?'graduate':null):efCache.get(job.id)?.careerLevel||null;job.levelChecked=!!gradIds||!!efCache.get(job.id)?.levelChecked;return job;});
 }
 if(connection.kind==='breezy'){
 const {text}=await fetchText('https://'+connection.board+'.breezy.hr/json');const rows=JSON.parse(text);if(!Array.isArray(rows))throw new Error('מבנה Breezy השתנה');total=rows.length;
 list=await pooled(rows.filter(j=>isIsraeliLocation(j.location)),3,async j=>{let description=j.description||'';if(!description){try{const {text}=await fetchText(j.url||'https://'+connection.board+'.breezy.hr/p/'+j.id);const ld=jsonLD(text)[0];description=ld?.description||''}catch{}}return mk(j.id,j.name||j.title,JSON.stringify(j.location||{}),j.url||'https://'+connection.board+'.breezy.hr/p/'+j.id,description,null,null,!!description)});
 }
 if(connection.kind==='oracle'){
 let all=[];for(let offset=0;offset<1000;offset+=100){const {text}=await fetchText(connection.host+'/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;siteNumber='+connection.site+',limit=100,offset='+offset);const d=JSON.parse(text);const page=d.items?.[0]?.requisitionList;if(!Array.isArray(page))throw new Error('מבנה Oracle השתנה');all.push(...page);total=Number(d.items[0].TotalJobsCount||all.length);if(page.length<100||all.length>=total)break;}complete=all.length>=total;
 list=await pooled(all.filter(j=>isIsraeli(j.PrimaryLocation+' '+JSON.stringify(j.OtherLocations||[]))),3,async j=>{let desc='';try{const {text}=await fetchText(connection.host+'/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?onlyData=true&expand=all&finder=ById;Id='+j.Id);const d=JSON.parse(text);const x=d.items?.[0];desc=[x?.ExternalDescriptionStr,x?.ExternalQualificationsStr,x?.ExternalResponsibilitiesStr].filter(Boolean).join('\n');}catch{}return mk(j.Id,j.Title,j.PrimaryLocation,connection.host+'/hcmUI/CandidateExperience/en/sites/'+connection.site+'/job/'+j.Id,desc,null,j.PostedDate||null,!!desc)});
 }
 if(connection.kind==='greenhouse'){
  const {text}=await fetchText(`https://boards-api.greenhouse.io/v1/boards/${connection.board}/jobs?content=true`);const d=JSON.parse(text);if(!Array.isArray(d.jobs))throw new Error('מבנה Greenhouse השתנה');total=d.jobs.length;
  list=d.jobs.filter(j=>isIsraeli(j.location?.name+' '+JSON.stringify(j.offices||[]))).map(j=>mk(j.id,j.title,j.location?.name||'Israel',j.absolute_url,j.content,null,j.first_published||null,!!j.content));
 }
 if(connection.kind==='lever'){
  const {text}=await fetchText(`https://api.${connection.eu?'eu.':''}lever.co/v0/postings/${connection.board}?mode=json`);const d=JSON.parse(text);if(!Array.isArray(d))throw new Error('מבנה Lever השתנה');total=d.length;
  list=d.filter(j=>isIsraeli((j.categories?.location||'')+' '+(j.categories?.allLocations||[]).join(' '))).map(j=>{const sections=(j.lists||[]).map(s=>s.text+'\n'+plain(s.content)).join('\n');return mk(j.id,j.text,(j.categories?.allLocations||[j.categories?.location]).join(' · '),j.hostedUrl,[j.descriptionPlain||plain(j.description),sections,j.additionalPlain||plain(j.additional||'')].join('\n'),null,j.createdAt?new Date(j.createdAt).toISOString():null)});
 }

 if(connection.kind==='ashby'){
 const {text}=await fetchText('https://api.ashbyhq.com/posting-api/job-board/'+encodeURIComponent(connection.board));
 const result=listedAshbyRows(JSON.parse(text),connection.board,isIsraeliLocation);
 total=result.total;complete=result.complete;
 list=result.rows.map(j=>mk(j.id,j.title,j.location,j.url,j.description,null,j.publishedAt,!!j.description));
 }
 if(connection.kind==='workable'){
 const {text}=await fetchText('https://apply.workable.com/api/v1/widget/accounts/'+connection.board);const d=JSON.parse(text);if(!Array.isArray(d.jobs))throw new Error('מבנה Workable השתנה');total=d.jobs.length;
 list=await pooled(d.jobs.filter(j=>isIsraeliLocation({country:j.country,city:j.city})),4,async j=>{let desc='',level=j.experience||'';try{const {text}=await fetchText('https://apply.workable.com/api/v2/accounts/'+connection.board+'/jobs/'+j.shortcode);const d=JSON.parse(text);desc=[d.description,d.requirements].filter(Boolean).join('\n');level=d.experience||level;}catch{}const job=mk(j.shortcode,j.title,[j.city,j.country].filter(Boolean).join(', '),j.url||'https://apply.workable.com/'+connection.board+'/j/'+j.shortcode,desc,null,j.published_on||null,!!desc);
 // The employer's own experience level on Workable ('Entry level').
 job.careerLevel=/entry|graduate/i.test(level)?'graduate':null;return job;});
 }
 if(connection.kind==='smartrecruiters'){
 let all=[];for(let offset=0;offset<1000;offset+=100){const {text}=await fetchText('https://api.smartrecruiters.com/v1/companies/'+connection.board+'/postings?limit=100&offset='+offset);const d=JSON.parse(text);if(!Array.isArray(d.content))throw new Error('מבנה SmartRecruiters השתנה');all.push(...d.content);total=d.totalFound;if(all.length>=total||!d.content.length)break;}complete=all.length>=total;
 list=await pooled(all.filter(j=>(isIsraeliLocation(j.location))&&isEngineeringTitle(j.name)),4,async j=>{let desc='';try{const {text}=await fetchText('https://api.smartrecruiters.com/v1/companies/'+connection.board+'/postings/'+j.id);const d=JSON.parse(text);desc=Object.values(d.jobAd?.sections||{}).map(x=>x.title+'\n'+x.text).join('\n');}catch{}const job=mk(j.id,j.name,[j.location?.city,j.location?.country].filter(Boolean).join(', '),'https://jobs.smartrecruiters.com/'+connection.board+'/'+j.id,desc,null,j.releasedDate||null,!!desc);
 // The employer's own experience level on SmartRecruiters ('Entry Level').
 job.careerLevel=j.experienceLevel?.id==='entry_level'?'graduate':null;return job;});
 }
 if(connection.kind==='phenom'){const result=await collectPhenom(source,connection,isEngineeringTitle);list=result.jobs;total=result.total;complete=result.complete;}
 if(connection.kind==='comeet-public'){const result=await collectComeetPublic(source,connection,isEngineeringTitle);list=result.jobs;total=result.total;complete=result.complete;}
 if(connection.kind==='comeet'){
  const {text}=await fetchText(`https://www.comeet.co/careers-api/2.0/company/${connection.uid}/positions?token=${encodeURIComponent(connection.token)}&details=true`);const d=JSON.parse(text);if(!Array.isArray(d))throw new Error('מבנה Comeet השתנה');total=d.length;
  list=d.filter(j=>(isIsraeliLocation(j.location))).map(j=>{const sections=(j.details||[]).map(s=>s.name+'\n'+plain(s.value||'')).join('\n');return mk(j.uid,j.name,[j.location?.city,j.location?.country].filter(Boolean).join(', '),j.url_comeet_hosted_page||j.url_active_page||source.url,sections,null,j.time_created||null,!!sections)});
 }
 if(connection.kind==='comeet-html'){
  const {text:html,url}=await fetchText(connection.url);const all=links(html,url);const jobLinks=[...new Set(all.filter(u=>/comeet\.(?:com|co)\/jobs\/[^/]+\/[\w.]+\/[^/?]+\/[\w.]+/.test(u)))];
  if(!jobLinks.length)throw new Error('לא נמצאו משרות במבנה Comeet הנגיש. נדרשת בדיקה.');total=jobLinks.length;
  let unreadableDetails=0;
  list=await pooled(jobLinks.slice(0,150),4,async link=>{try{const {text}=await fetchText(link);const data=jsonLD(text)[0];if(!data?.title||!data.jobLocation){unreadableDetails++;return null;}const locations=JSON.stringify(data.jobLocation);if(!isIsraeli(locations))return null;const addresses=(Array.isArray(data.jobLocation)?data.jobLocation:[data.jobLocation]).map(l=>l?.address).filter(Boolean);return mk(link.split('/').filter(Boolean).at(-1),data.title,addresses.map(a=>[a.addressLocality,typeof a.addressCountry==='string'?a.addressCountry:a.addressCountry?.name].filter(Boolean).join(', ')).join(' · '),link,data.description,null,data.datePosted||null,!!data.description)}catch{unreadableDetails++;return null}});
  // Unknown details are not evidence that a previously stored job disappeared.
  complete=jobLinks.length<=150&&unreadableDetails===0;
 }
 if(connection.kind==='linked-jsonld'){
  const {text:html,url}=await fetchText(connection.url);
  const candidates=[...new Set(links(html,url).filter(u=>{try{return new URL(u).origin===new URL(url).origin&&/\/(?:position|job|careers|career|jobs)\/[^/?#]+\/?$/i.test(new URL(u).pathname)&&!/(?:feed|thank|privacy|working-at|open-positions)/i.test(u)&&u!==url}catch{return false}}))];
  let valid=0,failed=0;total=candidates.length;
  list=(await pooled(candidates.slice(0,60),3,async link=>{try{const {text}=await fetchText(link);if(!jsonLD(text).length){const page=pageJob(text);if(!page)return [];valid++;const where=page.text.match(ISRAEL)?.[0];if(!where&&!source.israelOnly)return [];return [mk(link,page.title,where||'Israel',link,page.text,null,null,true)];}return jsonLD(text).map(j=>{valid++;if(!isIsraeli(JSON.stringify(j.jobLocation||{})))return null;return mk(j.identifier?.value||link,j.title,JSON.stringify(j.jobLocation||{}),j.url||link,j.description,null,j.datePosted||null,!!j.description)})}catch{const prev=(source.existingJobs||[]).filter(j=>j.url===link&&j.description).map(j=>({id:j.id,sourceId:j.sourceId,title:j.title,location:j.location,url:j.url,description:j.description,requirements:j.requirements||null,publishedAt:j.publishedAt||null,detailComplete:!!j.detailComplete}));if(prev.length)return prev;failed++;return []}})).flat().filter(Boolean);
  // Every linked job page was read: the listing is complete.
  complete=candidates.length<=60&&failed===0;
  if(!valid)throw new Error('עמודי המשרות נגישים, אך לא נמצא מידע מובנה לאימות. נדרש מחבר מותאם.');
 }
 if(connection.kind==='jsonld'){
  const {text}=await fetchText(connection.url);const d=jsonLD(text);total=d.length;complete=d.length>0;
  list=d.filter(j=>isIsraeli(JSON.stringify(j.jobLocation||{}))).map(j=>mk(j.identifier?.value||j.url||j.title,j.title,JSON.stringify(j.jobLocation||{}),j.url||source.url,j.description,null,j.datePosted||null,!!j.description));
 }
 list=list.filter(Boolean);const seenIds=list.map(j=>j.id);const jobs=list.filter(j=>isEngineeringTitle(j.title));
 const noJobs=jobs.length===0;
 return {sourceId:source.id,state:complete?'ok':'partial',checkedAt,message:noJobs?(complete?'המקור נסרק. לא נמצאו כרגע משרות הנדסה רלוונטיות בישראל.':'המקור נסרק, אבל חלק מעמודי המשרות לא נקראו עד הסוף. משרות שכבר נמצאו נשמרות; ייתכן שחסרות משרות חדשות.'):complete?'המקור נאסף בהצלחה.':'המשרות נאספות, אבל לא כל עמודי המשרות נקראו בסריקה האחרונה, כך שייתכן שחסרה משרה. משרות שכבר נמצאו לא נמחקות.',jobs,complete,total,seenIds,resolved:connection};
 }catch(e){return {sourceId:source.id,state:'error',checkedAt,message:String(e.message||e),...(e.retryAt?{retryAt:e.retryAt}:{}),jobs:[],complete:false};}
}

// A plain job page without structured data: title from <h1>, text from the main content.
// Accepted only when it reads like a job ad (responsibilities / requirements).
function pageJob(html){
 const title=plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'').trim();
 const body=html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1]||'';
 const text=plain(body).slice(0,20000);
 if(!title||title.length>150||text.length<300)return null;
 if(!/requirements|responsibilit|qualifications|what you.ll do|דרישות|תיאור המשרה|תחומי אחריות/i.test(text))return null;
 return {title,text};
}
export async function pooled(items,n,fn){const out=[];let index=0;await Promise.all(Array.from({length:Math.min(items.length,n)},async()=>{while(index<items.length){const i=index++;out[i]=await fn(items[i],i)}}));return out;}
