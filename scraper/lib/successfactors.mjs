import {isTechnicalTitle} from './categories.mjs';
import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {fetchText,pooled} from './discovery.mjs';

const boards={ormat:'https://careers.ormat.com/search/',novocure:'https://careers.novocure.com/search/',qualitest:'https://careers.quality-ai.com/search/'};
export function officialPostedAt(html){
 const $=load(html);const raw=$('meta[itemprop="datePosted"]').attr('content');
 if(!raw)return null;const date=new Date(raw);return Number.isFinite(date.getTime())?date.toISOString():null;
}
export function parseSuccessFactors(html,url){
 const $=load(html),rows=new Map();
 const total=Number(html.match(/jobRecordsFound:\s*parseInt\("(\d+)"\)/)?.[1]||$.root().text().match(/Results\s+\d+\s*[–-]\s*\d+\s+of\s+(\d+)/)?.[1]);
 if(!Number.isFinite(total))throw new Error('ספירת משרות SuccessFactors לא זוהתה');
 $('a.jobTitle-link').each((_,e)=>{const a=$(e),link=new URL(a.attr('href'),url);if(link.origin!==new URL(url).origin||!link.pathname.includes('/job/'))throw new Error('קישור משרה אינו בלוח המעסיק');
 const card=a.closest('tr.data-row,.job-tile');
 const location=card.find('.jobLocation,[id$="desktop-section-location-value"]').first().text().trim();
 const title=a.text().trim();if(!title||!location)throw new Error('רשומת משרה חסרה כותרת או מיקום');
 rows.set(link.href,{url:link.href,title,location});});
 if(total>0&&!rows.size)throw new Error('לוח המשרות לא זוהה');
 return {total,rows:[...rows.values()]};
}
export async function collectSuccessFactors(source){
 const board=boards[source.id];if(!board)throw new Error('לוח לא מוגדר');
 let total=null,all=new Map(),complete=true;
 for(let offset=0;offset<1000;offset+=25){
  let page;try{const {text}=await fetchText(board+'?startrow='+offset);page=parseSuccessFactors(text,board);}catch(e){if(!all.size)throw e;complete=false;break;}
  if(total===null)total=page.total;
  const previous=all.size;for(const row of page.rows)all.set(row.url,row);
  if(all.size>=total)break;
  if(all.size===previous||!page.rows.length){complete=false;break;}
 }
 complete=complete&&all.size>=total;
 const israeli=[...all.values()].filter(j=>/,\s*IL(?:\s*,|\s*$)/.test(j.location)&&!/,\s*US(?:\s*,|\s*$)/.test(j.location));
 const seenIds=israeli.map(j=>source.id+':'+new URL(j.url).pathname.split('/').filter(Boolean).at(-1));
 const relevant=/engineer|hardware|firmware|embedded|software|electronics|validation|verification|fpga|technician|integrator|test|\bQA\b|NPI|מהנדס|הנדסאי|טכנאי|תוכנה|חשמל|אלקטרוניקה|בקרה/i;
 const jobs=(await pooled(israeli.filter(j=>(relevant.test(j.title)||isTechnicalTitle(j.title))),3,async j=>{
  try{const {text}=await fetchText(j.url),$=load(text);const description=plain($('.jobdescription').first().html()||'');if(description.length<100)throw new Error('תיאור חסר');
   return {id:source.id+':'+new URL(j.url).pathname.split('/').filter(Boolean).at(-1),sourceId:source.id,title:j.title,location:j.location.replace(/,\s*\d{5,}\s*$/,'').replace(/,\s*IL\b/,', Israel'),url:j.url,description,requirements:null,publishedAt:officialPostedAt(text),detailComplete:true};
  }catch{complete=false;return null;}
 })).filter(Boolean);
 return {jobs,total,complete,seenIds};
}
