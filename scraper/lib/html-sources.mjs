import {load} from 'cheerio/slim';
import {plain} from './matching.mjs';
import {isIsraeli,fetchText,pooled} from './discovery.mjs';
import {readJobPDF} from './pdf-job.mjs';
const clean=value=>plain(value||'').replace(/\s+/g,' ').trim();
// A cross-post can confirm a location only, never that a job exists. Both
// the official board link and the employer requisition printed inside the
// current official posting must still match. Prefer any explicit job location.
export function checkedPostingLocation(config,url,body,now=Date.now()){
 if(!config.locationEvidence||new URL(url).origin!==new URL(config.url).origin)return null;
 const e=config.locationEvidence[new URL(url).pathname];if(!e||!/^\d+$/.test(e.ref))return null;
 const age=now-Date.parse(e.checkedAt);if(!(age>=0&&age<30*86400000))return null;
 return new RegExp('#\\s*'+e.ref+'\\b').test(body)?e:null;
}
// "23-12-2026": the day the employer's own site gives for the ad.
const cardDate=value=>{const m=/^(\d{2})-(\d{2})-(\d{4})$/.exec(value||'');return m?`${m[3]}-${m[2]}-${m[1]}`:null;};
function locationFromCard(card,config){if(!config.locationPattern)return '';const match=plain(card.find(config.contentSelector).map((_,e)=>card.find(e).html()).get().join('\n')||card.text()).match(new RegExp(config.locationPattern,'i'));return match?(match[1]||match[0]):'';}
function ldJobs($){const out=[];function walk(v){if(!v||typeof v!=='object')return;if(v['@type']==='JobPosting'||v['@type']?.includes?.('JobPosting'))out.push(v);for(const x of Object.values(v))if(x&&typeof x==='object')walk(x)}$('script[type="application/ld+json"]').each((_,e)=>{try{walk(JSON.parse($(e).html()))}catch{}});return out;}
function locationFrom($,config){if(config.locationSelector){const value=clean($(config.locationSelector).first().text());if(value)return value;}const meta=$('meta[property="og:description"]').attr('content')||'';const selected=$(config.contentSelector||'main, article');const body=plain(config.contentAll?selected.map((_,e)=>$.html(e)).get().join('\n'):selected.first().html()||'');if(config.locationPattern){const match=body.match(new RegExp(config.locationPattern,'i'));if(match)return match[1]||match[0];}const match=body.match(/(?:Location|מיקום|מקום העבודה|Job Location)\s*[:|\-]?\s*([^\n|]{2,100})/i);return match?.[1]||(/location/i.test(meta)?meta:'');}
export async function collectHTML(source,config){
 const {text,url:boardURL}=await fetchText(config.url||source.url);const $=load(text);let paginationComplete=true;
 if(config.nextPageSelector){
  let page=$,current=boardURL;const visited=new Set([boardURL]);
  for(let n=0;n<20;n++){
   const href=page(config.nextPageSelector).first().attr('href');if(!href)break;
   const next=new URL(href,current);if(next.origin!==new URL(boardURL).origin||visited.has(next.href)||config.pagePathPattern&&!new RegExp(config.pagePathPattern).test(next.pathname)){paginationComplete=false;break;}
   visited.add(next.href);
   try{const response=await fetchText(next.href);page=load(response.text);current=response.url;const cards=page(config.cardSelector);if(!cards.length){paginationComplete=false;break;}$(config.cardSelector).first().parent().append(cards.map((_,e)=>page.html(e)).get().join('\n'));}
   catch{paginationComplete=false;break;}
   if(n===19&&page(config.nextPageSelector).length)paginationComplete=false;
  }
 }
 $('script:not([type="application/ld+json"]),style,noscript,nav').remove();
 if(!config.preserveCardMarkup)$('footer,header').remove();
 if(config.excludeSelector)$(config.excludeSelector).remove();
 if(config.removeSelector)$(config.removeSelector).remove();
 if(config.inline){
 let unknown=0;const all=$(config.cardSelector).toArray();if(!all.length){if(config.emptyPattern&&new RegExp(config.emptyPattern,'i').test(clean($.root().text())))return {jobs:[],total:0,complete:true,seenIds:[]};throw new Error('לא זוהו כרטיסי משרות במבנה המאומת.');}
 const jobs=all.map((el,index)=>{const card=$(el);const title=clean(config.titleMap?.[card.attr(config.idAttribute||'id')]||card.find(config.titleSelector).first().text());const location=clean(config.locationAttribute?card.attr(config.locationAttribute):card.find(config.cardLocationSelector).first().text())||locationFromCard(card,config)||config.verifiedLocation||'';const description=plain(card.find(config.contentSelector).map((_,e)=>$.html(e)).get().join('\n')||'');if(!title||!description){unknown++;return null;}if(!location){unknown++;return null;}if(!isIsraeli(location)&&!/(?:^|[,\s])IL(?:$|[,\s])/.test(location))return null;const key=card.attr(config.idAttribute||'id')||title;return {id:source.id+':'+key,sourceId:source.id,title,location,url:boardURL+'#'+encodeURIComponent(key),description,requirements:null,publishedAt:cardDate(card.attr(config.dateAttribute||'')),detailComplete:description.length>100};}).filter(Boolean);
 return {jobs,total:all.length,complete:paginationComplete&&!unknown&&!!config.completeListing,seenIds:jobs.map(j=>j.id)};
 }
 const candidates=new Map();
 $(config.cardSelector||'a[href]').each((_,el)=>{const card=$(el);const anchor=el.name==='a'?card:card.find(config.linkSelector||'a[href]').first();const href=anchor.attr('href');if(!href)return;let url;try{url=new URL(href,boardURL);url.hash='';}catch{return;}if(!/^https?:$/.test(url.protocol))return;if(config.linkPattern&&!new RegExp(config.linkPattern,'i').test(url.href))return;
 const title=clean(config.titleSelector?card.find(config.titleSelector).first().text():anchor.text());const loc=clean(config.locationAttribute?card.attr(config.locationAttribute):config.cardLocationSelector?card.find(config.cardLocationSelector).first().text():'')||locationFromCard(card,config);
 if(!candidates.has(url.href)||title.length>(candidates.get(url.href).title||'').length)candidates.set(url.href,{url:url.href,title,location:loc,cardHTML:$.html(card)});
 });
 if(!candidates.size){if(config.emptySelector&&$(config.emptySelector).length)return {jobs:[],total:0,complete:true,seenIds:[]};if(config.emptyPattern&&new RegExp(config.emptyPattern,'i').test(clean($.root().text())))return {jobs:[],total:0,complete:true,seenIds:[]};throw new Error('לא זוהו כרטיסי משרות במבנה המאומת. נדרש לבדוק שינוי באתר.');}
 let failed=0,unlocated=0,documents=0;const entries=[...candidates.values()];
 // Polite detail reading: a job page already read is reused from the last scan; only new pages and the 3 oldest-read ones are fetched each run.
 const cachedByUrl=new Map((source.existingJobs||[]).filter(j=>j.url&&j.description&&j.detailComplete).map(j=>[j.url,j]));
 const refresh=new Set(entries.map(e=>e.url).filter(u=>cachedByUrl.has(u)).sort((x,y)=>(cachedByUrl.get(x).detailCheckedAt||'').localeCompare(cachedByUrl.get(y).detailCheckedAt||'')).slice(0,3));
 const reuse=u=>{const j=cachedByUrl.get(u);return j?{id:j.id,sourceId:j.sourceId,title:j.title,location:j.location,...(j.locationSourceUrl?{locationSourceUrl:j.locationSourceUrl}:{}),url:j.url,description:j.description,requirements:j.requirements||null,publishedAt:j.publishedAt||null,detailComplete:true,detailCheckedAt:j.detailCheckedAt||null}:null;};const jobs=(await pooled(entries.slice(0,config.limit||100),3,async entry=>{
 if(entry.location&&!isIsraeli(entry.location)&&!/(?:^|[,\s])IL(?:$|[,\s])/.test(entry.location))return null;
 if(config.documentLinks&&/\.pdf$/i.test(new URL(entry.url).pathname)){
  if(!entry.location){unlocated++;return null;}
  let description='';try{description=await readJobPDF(entry.url);}catch{documents++;}
  return {id:source.id+':'+entry.url,sourceId:source.id,title:entry.title,location:entry.location,url:entry.url,description,requirements:null,publishedAt:null,detailComplete:!!description};
 }
 if(cachedByUrl.has(entry.url)&&!refresh.has(entry.url))return reuse(entry.url);
 let detail,posting;try{const response=await fetchText(entry.url);
  // A job link that now redirects back to the board was taken down: it is not a failed read.
  if(response.url&&response.url!==entry.url&&new URL(response.url).pathname.replace(/\/$/,'')===new URL(boardURL).pathname.replace(/\/$/,''))return null;
  detail=load(response.text);posting=ldJobs(detail)[0];}catch{const kept=reuse(entry.url);if(kept)return kept;failed++;return null;}
 detail('script,style,noscript,nav,footer,header,form').remove();
 if(!posting&&detail('[itemscope][itemtype*="JobPosting"]').length){const scope=detail('[itemscope][itemtype*="JobPosting"]').first();posting={title:scope.find('[itemprop=title]').first().text(),description:scope.find('[itemprop=description]').first().html(),jobLocation:scope.find('[itemprop=jobLocation]').first().text()||scope.find('[itemprop=jobLocation] meta[content]').map((_,e)=>detail(e).attr('content')).get().join(', '),datePosted:scope.find('[itemprop=datePosted]').attr('content')};}
 const title=clean(posting?.title||(config.detailTitleSelector?detail(config.detailTitleSelector).first().text():detail('h1').first().text())||entry.title);
 if(!title||title.length>220){failed++;return null;}
 const structuredLocation=posting?.jobLocation?JSON.stringify(posting.jobLocation):'';const directLocation=structuredLocation&&structuredLocation!=='{}'&&structuredLocation!=='[]'?structuredLocation:entry.location||locationFrom(detail,config);
 const locEvidence=!directLocation&&config.locationEvidence?checkedPostingLocation(config,entry.url,detail(config.contentSelector).text()):null;
 const location=directLocation||locEvidence?.location||config.verifiedLocation||'';
 if(!location){unlocated++;return null;}if(!isIsraeli(location)&&!/(?:^|[,\s])IL(?:$|[,\s])/.test(location))return null;
 const content=plain(posting?.description||'').length>100?posting.description:(config.contentSelector?(config.contentAll?detail(config.contentSelector).map((_,e)=>detail.html(e)).get().join('\n'):detail(config.contentSelector).first().html()):detail('main,article').first().html())||posting?.description;const description=plain(content||'').trim();
 if(!description){failed++;return null;}
 return {id:source.id+':'+(posting?.identifier?.value||entry.url),sourceId:source.id,title,location:clean(location),...(locEvidence?{locationSourceUrl:locEvidence.source}:{}),url:entry.url,description,requirements:null,publishedAt:posting?.datePosted||null,detailComplete:description.length>100,detailCheckedAt:new Date().toISOString()};
 })).filter(Boolean);
 return {jobs,total:entries.length,complete:paginationComplete&&!failed&&!unlocated&&!documents&&entries.length<=(config.limit||100)&&!!config.completeListing,seenIds:jobs.map(j=>j.id),detailFailures:failed,unknownLocations:unlocated};
}
