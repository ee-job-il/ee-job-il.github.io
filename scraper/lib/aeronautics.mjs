import {isTechnicalTitle} from './categories.mjs';
import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {fetchText,pooled} from './discovery.mjs';
import {parseAssignedArray} from './embedded-sources.mjs';
const board='https://career.aeronautics-sys.com/open-positions/';
export function parseAeronautics(html){
 const rows=parseAssignedArray(html,'window.tyco__JS_smdi');
 return rows.map(j=>{const url=new URL(j.link);if(url.origin!==new URL(board).origin||!/^\/open-positions\/[\w.]+\/?$/.test(url.pathname)||!j.title)throw new Error('רשומת Aeronautics אינה תקינה');return {title:j.title,url:url.href,id:url.pathname.split('/').filter(Boolean).at(-1)};});
}
export async function collectAeronautics(){
 const {text}=await fetchText(board),rows=parseAeronautics(text);let complete=true;
 const relevant=/engineer|hardware|firmware|embedded|validation|integration|מהנדס|הנדסאי|טכנאי|אינטגרציה|אלקטרוניקה/i;
 const jobs=(await pooled(rows.filter(j=>(relevant.test(j.title)||isTechnicalTitle(j.title))),3,async j=>{try{
  const {text}=await fetchText(j.url),$=load(text);const description=plain($('.position-content-content').html()||'');
  const location=description.match(/מיקום\s*:\s*([^\n]{2,120})/)?.[1]?.trim();
  if(!description||!location||!/(יבנה|מודיעין|ישראל|Israel|Yavne|Modiin)/i.test(location)){complete=false;return null;}
  return {id:'aeronautics:'+j.id,sourceId:'aeronautics',title:j.title,url:j.url,location,description,requirements:null,publishedAt:null,detailComplete:description.length>100};
 }catch{complete=false;return null;}})).filter(Boolean);
 return {jobs,total:rows.length,complete,seenIds:rows.map(j=>'aeronautics:'+j.id)};
}
