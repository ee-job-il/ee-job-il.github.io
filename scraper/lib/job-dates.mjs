export function publicationTime(value){const time=typeof value==='string'&&value.trim()?Date.parse(value):NaN;return Number.isFinite(time)&&time<=Date.now()+86400000?time:null;}
export function publicationAgeDays(value){const match=typeof value==='string'&&value.trim().match(/^(?:posted\s+)?(\d{1,4})\s*\+\s*days?\s+ago$/i);return match?Number(match[1]):null;}
export function publicationLabel(value,age,precision){const time=publicationTime(value);if(time!==null)return (precision==='relative-day'?'פורסמה בסביבות: ':'פורסמה: ')+new Date(time).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem',day:'2-digit',month:'2-digit',year:'numeric'});const days=publicationAgeDays(age)??publicationAgeDays(value);return days!==null?'פורסמה לפני '+days+' יום לפחות':'תאריך פרסום לא נמסר במקור';}
export function israelDay(value){const n=typeof value==='number'?value:Date.parse(value);if(!Number.isFinite(n))return null;const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(n);const part=k=>parts.find(p=>p.type===k)?.value;return Date.UTC(+part('year'),+part('month')-1,+part('day'))/86400000;}
export function discoveredWithin(job,range='all',now=Date.now()){if(range==='all')return true;const day=israelDay(job.firstSeenAt),today=israelDay(now);if(day===null||day>today)return false;return today-day<({today:1,three:3,week:7}[range]||0);}
export function jobDateLabel(job,now=Date.now()){
 const official=publicationTime(job.publishedAt),seen=publicationTime(job.firstSeenAt),time=official??seen;
 if(time===null||(!official&&publicationAgeDays(job.publishedAge)!==null))return publicationLabel(job.publishedAt,job.publishedAge,job.publicationPrecision);
 if(official!==null&&job.publicationPrecision==='relative-day')return publicationLabel(job.publishedAt,job.publishedAge,job.publicationPrecision);
 const days=israelDay(now)-israelDay(time),relative=days===0?'היום':days===1?'אתמול':days>1&&days<7?'לפני '+days+' ימים':'';
 const date=new Date(time).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem',day:'2-digit',month:'2-digit',year:'numeric'});
 return (official!==null?'פורסמה':'נמצאה באתר')+(relative?' '+relative+' · ':': ')+date;
}
export function newestPublished(a,b){const x=publicationTime(a.publishedAt)??publicationTime(a.firstSeenAt),y=publicationTime(b.publishedAt)??publicationTime(b.firstSeenAt);if(x===null&&y===null)return a.title.localeCompare(b.title);if(x===null)return 1;if(y===null)return -1;return y-x||a.title.localeCompare(b.title);}

// Relative ages are anchored when observed, never recalculated on every page view.
export function preservePublication(raw,previous={},observedAt=new Date().toISOString()){
 const exact=publicationTime(raw.publishedAt),old=publicationTime(previous.publishedAt);
 if(exact!==null){const relative=raw.publicationPrecision==='relative-day'||(exact===old&&previous.publicationPrecision==='relative-day');return {...raw,publishedAt:new Date(exact).toISOString(),publicationPrecision:relative?'relative-day':'date',publicationObservedAt:relative?(raw.publicationObservedAt||previous.publicationObservedAt||observedAt):observedAt};}
 if(old!==null)return {...raw,publishedAt:previous.publishedAt,publicationPrecision:previous.publicationPrecision||'date',publicationObservedAt:previous.publicationObservedAt||observedAt};
 const age=String(raw.publishedAge||raw.publishedAt||'').trim();
 let days=null;
 if(/^(?:posted\s+)?today$/i.test(age))days=0;
 else if(/^(?:posted\s+)?yesterday$/i.test(age))days=1;
 else {const m=age.match(/^(?:posted\s+)?(\d{1,3})\s+days?\s+ago$/i);if(m)days=Number(m[1]);}
 if(days!==null){const now=new Date(observedAt);now.setUTCDate(now.getUTCDate()-days);return {...raw,publishedAt:now.toISOString(),publicationPrecision:'relative-day',publicationObservedAt:observedAt};}
 return {...raw,publishedAt:null,publicationObservedAt:previous.publicationObservedAt||observedAt};
}
