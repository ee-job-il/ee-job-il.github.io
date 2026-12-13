import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {fetchText} from './discovery.mjs';
export function parseIEC(html,now=new Date()){
 const dayParts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>['year','month','day'].includes(x.type)).map(x=>[x.type,x.value]));
 const today=Number(dayParts.year+dayParts.month+dayParts.day);
 const match=html.match(/const orders = JSON\.parse\(`([\s\S]*?)`\)/);
 if(!match)throw new Error('רשימת המשרות של חברת החשמל לא זוהתה');
 const root=JSON.parse(match[1]);if(!root||Array.isArray(root)||typeof root!=='object')throw new Error('מבנה משרות לא תקין');
 const rows=Object.values(root),$=load(html);if(!rows.length||$('[data-order_id]').length!==rows.length)throw new Error('רשימת המשרות אינה שלמה');
 let complete=true;const jobs=[],seenIds=[];
 for(const j of rows){
  const url=new URL(j.link);if(url.origin!=='https://careers.iec.co.il'||!/^\/order\/\d+\/$/.test(url.pathname)||String(j.order_id)!==url.pathname.split('/')[2]||!j.name||!j.content)throw new Error('רשומת חברת החשמל חסרה מידע');
  seenIds.push('iec:'+j.order_id);
  const location=plain(j.areas||'').trim();if(!/חיפה|מרכז|השפלה|ירושלים|השרון|נגב|אילת/.test(location)){complete=false;continue;}
  if(j.last_date){const d=j.last_date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!d){complete=false;continue;}if(Number(d[3]+d[2]+d[1])<today)continue;}
  if(!/חשמל|אלקטרוניקה|תקשורת|מעבדה|בקרה|מחשוב/i.test(j.name))continue;
  jobs.push({id:'iec:'+j.order_id,sourceId:'iec',title:j.name.trim(),url:url.href,location:location+', ישראל',description:plain(j.content),requirements:null,publishedAt:null,detailComplete:true});
 }
 return {jobs,total:rows.length,complete,seenIds};
}
export async function collectIEC(){const {text}=await fetchText('https://careers.iec.co.il/');return parseIEC(text);}
