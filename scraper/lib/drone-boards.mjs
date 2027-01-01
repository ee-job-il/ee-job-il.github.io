import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {isIsraeli,fetchText,pooled,isEngineeringTitle} from './discovery.mjs';

// Boards that do not publish JobPosting JSON. Never turn a general CV form
// into a vacancy, use an employer address as a job city, or invent a date.
const ofek='https://ofek-air.com/קריירה/';
const propeller='https://propeller-drones.com/career/';
const clean=s=>plain(s||'').replace(/\s+/g,' ').trim();
export async function collectOfek(read=fetchText){
 const {text}=await read(ofek),$=load(text),grid=$('.jet-listing-grid__items[data-pages]').first();
 if(!grid.length)throw Error('מבנה לוח אופק לא זוהה');
 const cards=grid.find('.jet-listing-grid__item').toArray(),pages=grid.attr('data-pages');
 if(!cards.length)throw Error('לא זוהו כרטיסי משרה בלוח אופק');
 const seen=new Set();let complete=pages==='1';
 const jobs=(await pooled(cards,3,async el=>{
  const card=$(el),title=clean(card.find('h2').first().text()).replace(/^דרוש\/ה:\s*/,'');
  const href=card.find('a[href*="/job/"]').first().attr('href');
  if(!title||!href){complete=false;return null;}
  let link;try{link=new URL(href,ofek);}catch{complete=false;return null;}
  if(link.origin!=='https://ofek-air.com'||!/^\/job\/[^/]+\/?$/.test(link.pathname)){complete=false;return null;}
  const id='ofekair:'+link.href;seen.add(id);
  if(!isEngineeringTitle(title))return null;
  try{
   const d=load((await read(link.href)).text),post=d('.elementor-location-single').first();
   const detailTitle=clean(post.find('h1').first().text());
   const parts=post.find('.elementor-widget-text-editor').map((_,e)=>plain(d(e).html()||'')).get().filter(Boolean);
   const description=parts.join('\n');
   const loc=description.match(/(?:מקום העבודה|מיקום המשרה|מיקום)\s*[:\-]\s*([^\n.;]{2,60})|(?:עבודה|משרדי החברה|המשרדים|מקום העבודה)\s+ב(נתניה|תל אביב|חיפה|ירושלים)|ב(נתניה)\s+דרוש/);
   const location=(loc?.slice(1).find(Boolean)||'').trim();
   if(!detailTitle||description.length<65||!isIsraeli(location)){complete=false;return null;}
   return {id,sourceId:'ofekair',title:detailTitle,location,url:link.href,description,requirements:parts.length===2?parts[1]:null,publishedAt:null,detailComplete:parts.length>1};
  }catch{complete=false;return null;}
 })).filter(Boolean);
 return {jobs,seenIds:[...seen],complete,total:cards.length};
}

export function parsePropeller(text){
 const $=load(text),cards=$('section.elementor-inner-section:has(h2)').toArray();
 if(!cards.length&&$('section:has(ul.ruled) .kicker').length)return parsePropellerV2($);
 if(!cards.length&&$('.mc-mlist-copy').length)return parsePropellerV3($);
 if(!cards.length)throw Error('לא זוהו כרטיסי משרה בלוח פרופלור');
 const jobs=[],seen=new Set();let complete=true;
 for(const el of cards){
  const card=$(el);
  if(card.find('section.elementor-inner-section:has(h2)').length)continue;
  const title=clean(card.find('h2').first().text()),blocks=card.find('.elementor-widget-text-editor').map((_,e)=>plain($(e).html()||'')).get();
  const meta=blocks.find(v=>/מספר משרה/.test(v))||'';
  const ref=meta.match(/מספר משרה\s*[:#-]?\s*([A-Z0-9]+(?:[.-][A-Z0-9]+)*)\b/i)?.[1];
  const raw=(meta.match(/מיקום\s*[:\-]?\s*([^\n]{2,65})/)?.[1]||'').trim();
  if(!title||!ref||seen.has('propeller:'+ref)){complete=false;continue;}
  const id='propeller:'+ref;seen.add(id);
  if(!isEngineeringTitle(title))continue;
  const location=/^(?:פריסה ארצית|מרכז הארץ|רחבי הארץ|כל הארץ)$/.test(raw)?raw+', ישראל':raw;
  const description=blocks.filter(b=>b!==meta).join('\n');
  if(!isIsraeli(location)||description.length<50){complete=false;continue;}
  jobs.push({id,sourceId:'propeller',title,location,url:propeller,description,requirements:null,publishedAt:null,detailComplete:true});
 }
 if(!seen.size)throw Error('לא זוהו מספרי משרה בלוח פרופלור');
 return {jobs,seenIds:[...seen],complete,total:seen.size};
}
// The December 2026 redesign: each opening is a section with the job title as its kicker, a short
// description and a list of requirements. There is no job number, so the title is the id.
function parsePropellerV2($){
 const jobs=[],seen=[];
 for(const el of $('section:has(ul.ruled)').toArray()){
  const sec=$(el),title=clean(sec.find('.kicker').first().text());
  if(!title)continue;
  const id='propeller:'+title.replace(/\s+/g,'-');seen.push(id);
  if(!isEngineeringTitle(title))continue;
  const description=[sec.find('p.body').map((_,e)=>clean($(e).text())).get().join('\n'),...sec.find('ul.ruled li').map((_,e)=>'• '+clean($(e).text())).get()].join('\n');
  const place=description.match(/במרכז הארץ|בצפון|בדרום|פריסה ארצית/)?.[0]?.replace(/^ב/,'')||'';
  jobs.push({id,sourceId:'propeller',title,location:(place?place+', ':'')+'ישראל',url:propeller,description,requirements:null,publishedAt:null,detailComplete:true});
 }
 if(!seen.length)throw Error('לא זוהו כרטיסי משרה בלוח פרופלור');
 return {jobs,seenIds:seen,complete:true,total:seen.length};
}
// The late-December 2026 redesign: each opening is a ".mc-mlist-copy" block whose lead sentence
// says who is hired ("... מגייסת מדריך/ה להטסת רחפנים, ...") and a list of requirements.
function parsePropellerV3($){
 const jobs=[],seen=[];
 for(const el of $('.mc-mlist-copy').toArray()){
  const sec=$(el),lead=clean(sec.find('p.lead').first().text());
  const title=clean(lead.match(/מגייס(?:ת|ים)\s+([^,.]+)/)?.[1]||'');
  if(!title)continue;
  const id='propeller:'+title.replace(/\s+/g,'-');seen.push(id);
  if(!isEngineeringTitle(title))continue;
  const description=[lead,...sec.find('ul li').map((_,e)=>'• '+clean($(e).text())).get()].join('\n');
  const place=description.match(/במרכז הארץ|בצפון|בדרום|פריסה ארצית/)?.[0]?.replace(/^ב/,'')||'';
  jobs.push({id,sourceId:'propeller',title,location:(place?place+', ':'')+'ישראל',url:propeller,description,requirements:null,publishedAt:null,detailComplete:true});
 }
 if(!seen.length)throw Error('לא זוהו כרטיסי משרה בלוח פרופלור');
 return {jobs,seenIds:seen,complete:true,total:seen.length};
}
export async function collectPropeller(){return parsePropeller((await fetchText(propeller)).text);}
