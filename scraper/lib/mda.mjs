import {plain} from './matching.mjs';
import {fetchText,pooled} from './discovery.mjs';
import {collectionFetch} from './collection-budget.mjs';
const BOARD='https://recruiting.ultipro.ca/MAC5000MCDW/JobBoard/4f9bafdd-9002-4e06-975a-bcaae5edaf84/';
export function israeliLocations(row){return (row.Locations||[]).filter(l=>l.Address?.Country?.Code==='ISR');}
export function parseMDADetail(html,id){
 const match=html.match(/var opportunity = new US\.Opportunity\.CandidateOpportunityDetail\((\{[^\n]+\})\);/);
 if(!match)throw new Error('MDA: job detail data missing');
 const d=JSON.parse(match[1]);
 if(d.Id!==id||!d.Title||typeof d.OpportunityIsClosed!=='boolean')throw new Error('MDA: invalid job detail');
 if(d.OpportunityIsClosed)return null;
 const locations=israeliLocations(d);if(!locations.length)return null;
 if(!/engineer|design|verification|validation|firmware|hardware|embedded|VLSI|ASIC|FPGA|technician/i.test(d.Title))return null;
 const description=plain(d.Description||'');if(description.length<100)throw new Error('MDA: incomplete description');
 return {id:'satixfy:'+id,sourceId:'satixfy',title:d.Title,location:locations.map(l=>l.Address.City+', Israel').join(' · '),url:BOARD+'OpportunityDetail?opportunityId='+id,description,requirements:null,publishedAt:d.PostedDate||null,detailComplete:true};
}
export async function collectMDA(){
 let rows=[],total=null;
 for(let skip=0;skip<5000;skip+=50){
  const r=await collectionFetch(BOARD+'JobBoardView/LoadSearchResults',{method:'POST',headers:{'User-Agent':'EEJobsIL job index (+links to employer career sites)','Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({opportunitySearch:{Top:50,Skip:skip,QueryString:'',OrderBy:[],Filters:[]},matchCriteria:{PreferredJobs:[],Educations:[],LicenseAndCertifications:[],Skills:[],hasNoLicenses:false,SkippedSkills:[]}}),signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw new Error('MDA HTTP '+r.status);
  const d=await r.json();if(!Array.isArray(d.opportunities)||!Number.isInteger(d.totalCount))throw new Error('MDA: invalid board data');
  total=d.totalCount;rows.push(...d.opportunities);if(rows.length>=total||!d.opportunities.length)break;
 }
 const unique=[...new Map(rows.map(j=>[j.Id,j])).values()];
 const israel=unique.filter(j=>israeliLocations(j).length);let failures=0;
 const jobs=(await pooled(israel,3,async j=>{try{const {text}=await fetchText(BOARD+'OpportunityDetail?opportunityId='+j.Id);const job=parseMDADetail(text,j.Id);if(job)job.publishedAt=j.PostedDate||null;return job;}catch{failures++;return null;}})).filter(Boolean);
 return {jobs,total,complete:unique.length>=total&&!failures,seenIds:israel.map(j=>'satixfy:'+j.Id)};
}
