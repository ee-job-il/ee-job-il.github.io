// A recent listing is an observation, never a promise that hiring is still open.
export function recentlyObserved(job,source={},now=Date.now()){
 const at=Date.parse(job.sourceObservedAt||job.lastSeenAt||'');
 return job.status==='open'&&job.eligibleForListing!==false&&!job.availabilityUnverified&&
  ['ok','partial'].includes(source?.state)&&Number.isFinite(at)&&at<=now+5*60000&&now-at<=48*3600000;
}
export function observationLabel(job,source={},now=Date.now()){
 if(job.status==='closed')return 'נסגרה במקור';
 if(job.status==='missing')return 'לא מופיעה בלוח האחרון';
 if(job.eligibleForListing===false)return 'מידע שהתיישן';
 return recentlyObserved(job,source,now)?'נצפתה לאחרונה במקור':'נדרש אימות זמינות';
}
