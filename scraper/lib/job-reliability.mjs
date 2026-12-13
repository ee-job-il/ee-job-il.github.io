import {recentlyObserved} from './job-observation.mjs';
// Retained records are not evidence that a listing is still available.
export function assessReliability(job,source={},now=Date.now()){
 const observed=job.sourceObservedAt||job.lastSeenAt;
 const time=Date.parse(observed||'');
 // A future or malformed timestamp cannot certify a fresh observation.
 const age=Number.isFinite(time)&&time<=now+5*60000?Math.max(0,now-time):Infinity;
 const stale=age>7*86400000;
 const expired=age>14*86400000;
 const unavailable=job.status==='closed'||job.status==='missing';
 const unverified=!!job.availabilityUnverified||stale||!['ok','partial'].includes(source.state);
 return {...job,availabilityUnverified:unverified,reliability:unavailable?job.status:expired?'expired':stale?'stale':unverified?'unverified':'listed',sourceObservedAt:observed||null,eligibleForListing:!unavailable&&!expired};
}

export function summarizeQuality(jobs,sources=[],now=Date.now()){
 const active=jobs.filter(j=>j.status==='open'&&j.eligibleForListing!==false&&!j.duplicateOf&&j.fit!=='irrelevant');
 const sourceById=new Map(sources.map(source=>[source.id||source.sourceId,source]));
 return {checkedAt:new Date(now).toISOString(),stored:jobs.length,active:active.length,
  recentlyObserved:active.filter(j=>recentlyObserved(j,sourceById.get(j.sourceId),now)).length,
  unverified:active.filter(j=>j.availabilityUnverified).length,
  incomplete:active.filter(j=>!j.detailComplete).length,
  unknownExperience:active.filter(j=>j.fit==='uncertain').length,
  undated:active.filter(j=>!j.publishedAt).length,
  duplicates:jobs.filter(j=>j.duplicateOf).length,
  possibleDuplicates:active.filter(j=>j.possibleDuplicateOf).length,
  expired:jobs.filter(j=>j.reliability==='expired').length,
  failedSources:sources.filter(s=>s.state==='error').length,
  partialSources:sources.filter(s=>s.state==='partial').length,
  fullSources:sources.filter(s=>s.state==='ok').length,
  pendingSources:sources.filter(s=>s.state==='pending').length,
  waitingSources:sources.filter(s=>['error','attention','pending'].includes(s.state)&&Date.parse(s.nextRetryAt||'')>now).length};
}
