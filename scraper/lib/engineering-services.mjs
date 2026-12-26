import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {fetchText,pooled} from './discovery.mjs';

// Mixed IT/engineering boards require role-specific electronics evidence.
// A generic mention of integration or an IT systems title is not enough.
export function hardwareServiceRole(title,description){
 if(/(?:IT|Linux|Windows)\s+Systems?|System\s+Admin|סיסטם|מערכות מידע|SAP|DevOps|חשב[\/ת]* שכר|רכש|מכונות|מכני|זיווד|פלסטיקה|מנהל[\/ת]* ספקים/i.test(title))return false;
 const specific=/חומרה|אלקטרונ|חשמל|מבדק|\bRF\b|\bFPGA\b|\bASIC\b|\bRTL\b|\bVLSI\b|\bPCB\b|board design|firmware|embedded|electronic|hardware/i;
 const engineering=/מהנדס|הנדסאי|אינטגרטור|אינטגרציה|שילוב|engineer|integrat|validation|test/i;
 return specific.test(title)||engineering.test(title)&&specific.test(description);
}
function dateDMY(raw){const m=raw?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return null;const iso=`${m[3]}-${m[2]}-${m[1]}`;return Number.isNaN(Date.parse(iso))?null:iso;}
export function parseYael(html){
 const $=load(html),cards=$('.job_item');
 if(!cards.length)throw new Error('מבנה לוח קבוצת יעל השתנה');
 let invalid=0;const jobs=[],seenIds=[];
 cards.each((_,el)=>{
  const card=$(el),title=card.find('.job_title').first().text().trim();
  const info=new Map();card.find('.more_info span').each((_,e)=>{const t=$(e).text();const at=t.indexOf(':');if(at>=0)info.set(t.slice(0,at).trim(),t.slice(at+1).trim());});
  const url=card.find('[data-copy]').first().attr('data-copy'),id=info.get('מספר משרה')||info.get('Job number');
  if(!id||!title||!url||!new RegExp('^https://yaelgroup\\.com/jobs/(?:order|korn_order)/'+id+'/$').test(url)){invalid++;return;}
  seenIds.push('yaelgroup:'+id);
  const description=plain(card.find('.job_description').first().html()||'');
  if(!hardwareServiceRole(title,description))return;
  const place=info.get('מיקום')||info.get('אזור')||info.get('Location')||info.get('Area');
  if(!place||description.length<80){invalid++;return;}
  jobs.push({id:'yaelgroup:'+id,sourceId:'yaelgroup',title,location:place+' · ישראל',url,description,requirements:null,publishedAt:dateDMY(info.get('תאריך פרסום')||info.get('Date published')),detailComplete:true,recruitingCompany:info.get('חברה מגייסת')||info.get('Recruitment company')||null});
 });
 // The board lists two kinds of openings: Yael's own (order) and its defense-industry staffing ones
 // (korn_order, where the hardware jobs are). Now and then the page is served without the korn_order
 // part; such a page is not a complete listing, so it must not close those jobs.
 const hasKorn=cards.toArray().some(el=>/\/jobs\/korn_order\//.test($(el).find('[data-copy]').first().attr('data-copy')||''));
 return {jobs,total:cards.length,seenIds,complete:!invalid&&hasKorn};
}
export async function collectYael(){return parseYael((await fetchText('https://yaelgroup.com/jobs/')).text);}

export function parseLogicaList(html){
 const $=load(html),rows=new Map();
 // Current layout: li.watu-jobs__card with data-title / data-field attributes.
 $('li.watu-jobs__card').each((_,el)=>{const card=$(el),url=card.find('.watu-jobs__title a[href]').first().attr('href');if(!/^https:\/\/(?:www\.)?logica-it\.com\/jobs\/\d+\/$/.test(url||''))return;
  const title=(card.attr('data-title')||card.find('.watu-jobs__title').text()).trim();
  const profession=[card.attr('data-field'),card.find('.watu-jobs__meta-sub').text()].filter(Boolean).join(' · ').trim();
  rows.set(url,{url,title,location:card.find('.watu-jobs__meta-place').text().trim(),profession});});
 // Previous layout.
 if(!rows.size)$('a[href]').each((_,el)=>{const a=$(el),url=a.attr('href');if(!/^https:\/\/(?:www\.)?logica-it\.com\/jobs\/\d+\/$/.test(url||''))return;
  const copy=a.clone();copy.find('.metas,svg').remove();const title=copy.text().trim();
  rows.set(url,{url,title,location:a.find('.location').text().trim(),profession:a.find('.profession').text().trim()});});
 if(!rows.size)throw new Error('מבנה לוח Logica-IT השתנה');
 return {rows:[...rows.values()],hasMore:!!$('a.next,a.next.page-numbers').length};
}
export function parseLogicaDetail(html,entry){
 const $=load(html),content=$('.watu-jobs__text,.job_text').first().clone();content.find('form,script,style').remove();
 const description=plain(content.html()||'');const title=$('h1.watu-jobs__job-title').first().text().trim()||content.find('h3').first().text().trim()||entry.title;
 // Logica-IT recruits only for Israeli clients; some postings omit the city.
 const location=entry.location||$('.watu-jobs__meta-place').first().text().trim()||'ישראל (העיר לא צוינה)';
 if(description.length<100)throw new Error('פרטי משרת Logica-IT חסרים');
 if(!hardwareServiceRole(title,description))return null;
 return {id:'logica:'+entry.url.match(/\/jobs\/(\d+)/)[1],sourceId:'logica',title,location:/ישראל/.test(location)?location:location+' · ישראל',url:entry.url,description,requirements:null,publishedAt:null,detailComplete:true};
}
export async function collectLogica(){
 const listing=parseLogicaList((await fetchText('https://logica-it.com/jobs/')).text);let failures=0;
 const candidates=listing.rows.filter(j=>hardwareServiceRole(j.title,j.profession));
 const jobs=(await pooled(candidates,3,async entry=>{try{return parseLogicaDetail((await fetchText(entry.url)).text,entry);}catch{failures++;return null;}})).filter(Boolean);
 return {jobs,total:listing.rows.length,seenIds:listing.rows.map(j=>'logica:'+j.url.match(/\/jobs\/(\d+)/)[1]),complete:!listing.hasMore&&!failures};
}

export function parseRST(html){
 const $=load(html),headings=$('h5').toArray(),jobs=[];
 for(let i=0;i<headings.length;i++){
  const title=$(headings[i]).text().trim(),m=title.match(/^(\d+)\.\s+(.+)/);if(!m)continue;
  const parts=[];let k=i+1;for(;k<headings.length&&!/^\d+\.\s/.test($(headings[k]).text().trim());k++)parts.push($(headings[k]).text().trim());
  const description=parts.join('\n'),location=description.match(/Work location:\s*([^\n]+)/i)?.[1]?.trim();
  if(!location||description.length<100)throw new Error('פרטי משרת RST חסרים');
  // First two listings explicitly locate the shared Israeli careers board.
  if(!/Israel/i.test(location)&&!/Northern area/i.test(location))throw new Error('מיקום RST אינו מזוהה');
  jobs.push({id:'rst:'+m[1],sourceId:'rst',title:m[2],location:/Israel/i.test(location)?location:location+' · Israel',url:'https://rst-tech.co.il/?page_id=227',description,requirements:null,publishedAt:null,detailComplete:true});
 }
 if(!jobs.length)throw new Error('מבנה לוח RST השתנה');
 return {jobs,total:jobs.length,seenIds:jobs.map(j=>j.id),complete:true};
}
export async function collectRST(){return parseRST((await fetchText('https://rst-tech.co.il/?page_id=227')).text);}
