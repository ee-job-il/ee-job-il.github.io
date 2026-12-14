import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {fetchText} from './discovery.mjs';
export function parseMatrix(html){
 const $=load(html),cards=$('.job-item[job-id]');if(!cards.length)throw new Error('לוח משרות Matrix לא זוהה');
 const jobs=[],seenIds=[];
 cards.each((_,e)=>{
  const card=$(e),id=card.attr('job-id'),title=card.find('h2.job-title a').first().text().trim();
  const url=new URL(card.attr('data-soc-url'));if(url.origin!=='https://www.matrix.co.il'||!url.pathname.startsWith('/jobs/')||!/^\d+$/.test(id)||!title)throw new Error('רשומת Matrix אינה תקינה');
  const location=card.find('.job-areas').text().trim();
  const content=card.clone();content.find('button,h2,.job-areas,.job-buttons,.add-to-my-jobs-id,.add-to-my-jobs-alert').remove();
  const description=plain(content.html()||'');seenIds.push('matrix:'+id);
  if(!/חיפה|קריות|שרון|צפון|דרום|מרכז|השפלה|ירושלים|תל אביב|כל הארץ/.test(location))return;
  if(!/הנדסת חשמל|אלקטרוניקה|\bFPGA\b|\bASIC\b|\bVLSI\b|\bPCB\b|\bRTL\b|firmware|embedded|post[ -]silicon|electrical engineering|hardware engineer|board design/i.test(title+' '+description))return;
  jobs.push({id:'matrix:'+id,sourceId:'matrix',title,url:url.href,location:location+', ישראל',description,requirements:null,publishedAt:null,detailComplete:description.length>100});
 });
 // The all-jobs page renders the whole board on one page (no pagination); any malformed card throws above.
 return {jobs,total:cards.length,complete:true,seenIds};
}
export async function collectMatrix(){const {text}=await fetchText('https://www.matrix.co.il/jobs/tag/all-jobs/');return parseMatrix(text);}
