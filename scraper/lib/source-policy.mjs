// Collection failures never certify freshness or erase a known working connection.
const HOUR=3600000;
export function failureKind(message=''){
 if(/\b429\b|rate.?limit/i.test(message))return 'rate_limit';
 if(/\b(?:401|403|247)\b|captcha|בדיקת דפדפן/i.test(message))return 'access';
 if(/unexpected token|not valid json|נתוני JSON|JSON לא תקין/i.test(message))return 'response';
 return 'temporary';
}
export function collectionPolicy(result,previous={},now=Date.now()){
 if(['ok','partial','alias'].includes(result.state))return {consecutiveFailures:0,nextRetryAt:Date.parse(result.retryAt||'')>now?result.retryAt:null,failureKind:null,incidentStartedAt:null,partialSince:result.state==='partial'?(previous.state==='partial'?previous.partialSince||previous.checkedAt||new Date(now).toISOString():new Date(now).toISOString()):null};
 if(!['error','attention','pending','noboard'].includes(result.state))return {};
 const consecutiveFailures=Math.min(20,Math.max(0,Number(previous.consecutiveFailures)||0)+1);
 const kind=['pending','noboard'].includes(result.state)?'connection':failureKind(result.message);
 // Companies with no careers board are hidden from the site and rechecked once a day.
 if(result.state==='noboard')return {consecutiveFailures,nextRetryAt:new Date(now+24*HOUR).toISOString(),failureKind:kind,partialSince:null,incidentStartedAt:previous.incidentStartedAt||new Date(now).toISOString()};
 const base=kind==='connection'?6*HOUR:kind==='access'?2*HOUR:kind==='rate_limit'?HOUR:15*60000;
 // Blocked sources are retried at least every two hours, so they reconnect soon after a block lifts.
 const delay=Math.min(kind==='connection'?6*HOUR:2*HOUR,base*2**Math.min(consecutiveFailures-1,5));
 const requested=Date.parse(result.retryAt||'');
 return {consecutiveFailures,nextRetryAt:new Date(Math.max(now+delay,Number.isFinite(requested)?requested:0)).toISOString(),failureKind:kind,partialSince:null,incidentStartedAt:['error','attention','pending'].includes(previous.state)?previous.incidentStartedAt||previous.checkedAt||new Date(now).toISOString():new Date(now).toISOString()};
}
export function deferredCollection(sourceId,previous={},now=Date.now()){
 const retry=Date.parse(previous.nextRetryAt||'');
 if(!Number.isFinite(retry)||retry<=now||!['error','attention','pending','noboard','partial'].includes(previous.state))return null;
 return {sourceId,state:'deferred',complete:false,count:0,checkedAt:previous.checkedAt,nextRetryAt:previous.nextRetryAt,
  message:'לא בוצעה בקשה חדשה: ממתינים לפני ניסיון נוסף במקור. המידע הקודם נשמר.'};
}
export function shouldRediscover(result,resolved){
 // Re-discovery cannot fix access restrictions, rate limits or an HTML error page.
 return !!resolved&&result.state==='error'&&/\b(?:404|410)\b/.test(result.message||'');
}
export function cacheDetailsFor(source){return ['workday','apple','discover'].includes(source.type);}
