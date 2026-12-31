// The order and pace in which Workday boards are read.
// Workday limits all its boards together, and asking many of them at once (as we used to) got nearly all refused.
// So they are read one at a time, and after two refusals the rest wait for the next run.
const MIN=60000;
export const LANE_REFUSALS=2;
export function workdayRetryAt(result,now){
 const asked=Date.parse(result.retryAt||'');
 return new Date(Math.max(now+30*MIN,Number.isFinite(asked)?asked:0)).toISOString();
}
export function workdayOrder(list,previous,openJobs,now){
 const time=v=>Date.parse(v||'')||0;
 return list.filter(s=>{
  const p=previous[s.id]||{};
  if(time(p.nextRetryAt)>now)return false;
  const worked=['ok','partial'].includes(p.state)&&!p.pendingDetails;
  return now-time(p.checkedAt)>=(worked?55:25)*MIN;
 // Longest since a successful read goes first (counted up to three days), so no board is left behind by bad luck.
 // Boards with open jobs in Israel count that time three times.
 }).map(s=>({s,wait:Math.min(now-time(previous[s.id]?.lastSuccessAt),3*24*60*MIN)*(openJobs(s.id)?3:1)}))
  .sort((a,b)=>b.wait-a.wait).map(x=>x.s);
}
export async function runWorkdayLane(order,scan,{sleep=ms=>new Promise(r=>setTimeout(r,ms)),stop=()=>false}={}){
 let refusals=0;const waiting=[];
 for(let i=0;i<order.length;i++){
  if(refusals>=LANE_REFUSALS||stop()){waiting.push(...order.slice(i));break;}
  const r=await scan(order[i]);
  const refused=r?.rateLimited||/HTTP 429/.test(r?.message||'');
  if(refused)refusals++;
  if(i<order.length-1&&refusals<LANE_REFUSALS)await sleep(refused?30000:1500);
 }
 return waiting;
}
