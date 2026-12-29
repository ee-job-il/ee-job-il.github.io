// Requirements are interpreted conservatively: numbers are never invented from a job title.
export function requirementSections(text){
 // A "Nice to Have" heading glued to the end of the line before it is still a heading.
 const lines=text.replace(/(\w)[ \t]+(Nice to Have|Preferred Qualifications)[ \t]*:?[ \t]*$/gm,'$1\n$2').replace(/\u00a0/g,' ').replace(/[\u2028\u2029]/g,'\n').split('\n');
 const required=/^\s*(?:requirements\s*[-–—:]\s*must[ -]haves?|must[ -]haves?|minimum qualifications|basic qualifications|required qualifications|required skills\s*&\s*experience|(?:key |job |position |education )?requirements|(?:requirements|skills)\s*(?:&|and)\s*(?:qualifications|experience)|qualifications|what (?:you should have|we.re looking for|we need to see|you.ll need|you bring)|all you need is|דרישות(?: התפקיד| חובה)?|מה אנחנו מחפשים)\s*:?\s*$/i;
 const optional=/^\s*(?:requirements\s*[-–—:]\s*advantages?|preferred (?:qualifications|skills|experience|requirements|knowledge(?:\/experience)?)(?:\s*\([^)]*\))?|desired (?:qualifications|skills(?:\s*&\s*experience)?)|nice[ -]to[ -]haves?|advantages?(?:\s*\([^)]*\))?|bonus points|ways to stand out(?: from the crowd)?|יתרונות?|יתרון יינתן ל?)\s*:?\s*$/i;
 const desired=/^\s*desired (?:qualifications|skills(?:\s*&\s*experience)?)\s*:?\s*$/i;
 const collect=first=>{let include=true;const kept=[],skipped=[];
  for(const line of first<0?lines:lines.slice(first+1)){
   if(required.test(line)){include=true;continue;}
   // Some employers title their only requirements list "Desired skills".
   if(optional.test(line)&&!(first<0&&desired.test(line))){include=false;continue;}
   (include?kept:skipped).push(line);
  }
  return {kept:kept.join('\n'),skipped:skipped.join('\n')};};
 const first=lines.findIndex((line,i)=>required.test(line)&&lines.slice(i+1).some(l=>l.trim()&&!required.test(l)));
 let result=collect(first);
 // A requirements header followed by almost nothing (e.g. an empty template footer) is not the real list.
 if(first>=0&&result.kept.replace(/[^\p{L}\d]/gu,'').length<40)return {...collect(-1),explicit:false};
 return {...result,explicit:first>=0};
}
export function mandatoryRequirements(text){return requirementSections(text).kept;}
export function optionalRequirements(text){return requirementSections(text).skipped;}
export function hasRequirementsHeader(text){return requirementSections(text).explicit;}
export function normalizeExperience(text){
 // Words between the number and "years" that do not change its meaning: "8+ overall years", "5 full years".
 text=text.replace(/(\d\s*\+?)\s+(?:overall|total|full|solid|relevant|consecutive)\s+(?=years?\b)/gi,'$1 ')
  // "5 שנים ומעלה ניסיון", "3 שנים לפחות של ניסיון", "ותק של 4 שנים"
  .replace(/(שנ(?:ים|ות|תיים|ה))\s+(?:ומעלה|לפחות|ויותר|לכל הפחות)\s+(?:של\s+)?(?=ניסיון|נסיון)/g,'$1 ')
  .replace(/(^|[\s-])ו?ותק(?=\s+(?:של\s+)?(?:לפחות\s+|יותר\s+מ\s*-?\s*|מעל\s+)?\d)/gm,'$1ניסיון')
  .replace(/(\d)\s+or\s+more\s+(?=years?\b)/gi,'$1+ ')
  // "(more years is an advantage)" does not make the stated minimum optional.
  .replace(/\((?:more|additional|extra)\s+years?[^()]*\)/gi,'');
 const words={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20};
 return text
  // "18 months" and "1.5 years" are read as whole years (rounded down), never as "5 years".
  .replace(/\b(\d{2})\+?\s*months?(?=\s+(?:of\s+)?(?:[\w/-]+\s+){0,4}experience)/gi,(m,n)=>Number(n)>=12?Math.floor(n/12)+' years':m)
  .replace(/\b(\d{1,2})\.\d(?=\s*\+?\s*(?:years?|yrs?|שנים|שנות)(?![a-z]))/gi,'$1')
  .replace(/שנה\s*(?:-|–|עד|או)\s*שנתיים/g,'1-2 שנות').replace(/שנה\s*(?:-|–|עד)\s*(?:שלוש|3)\s+שנ(?:ים|ות)/g,'1-3 שנות')
  .replace(/שנתיים/g,'2 שנות').replace(/(?:שלוש|שלושה)\s+שנ(?:ים|ות)/g,'3 שנות').replace(/(?:ארבע|ארבעה)\s+שנ(?:ים|ות)/g,'4 שנות').replace(/(?:חמש|חמישה)\s+שנ(?:ים|ות)/g,'5 שנות').replace(/שנה(?=\s+(?:ניסיון|נסיון))/g,'1 שנות').replace(/(?:לפחות\s+)?שנה(?=\s+לפחות|\s+כ[א-ת]|\s+בתעשייה)/g,'1 שנות').replace(/ניסון/g,'ניסיון').replace(/[‐‑‒–—−]/g,'-').replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)(?=\s*(?:to\s+\w+\s+)?(?:\+|plus)?\s*(?:years?|yrs?)\b)/gi,m=>String(words[m.toLowerCase()])).replace(/בין\s+(\d{1,2})\s+ל[-\s]?(\d{1,2})/g,'$1-$2').replace(/(\d)\s+עד\s+(\d)/g,'$1-$2').replace(/between\s+(\d{1,2})\s+and\s+(\d{1,2})/gi,'$1-$2').replace(/(\d)\s+to\s+(\d)/gi,'$1-$2').replace(/\bplus\b/gi,'+').replace(/\b(?:a minimum of|minimum of|at least)\s+/gi,'');
}
// "Experience in A, B, or C - Advantage": the closing tag covers the whole list, not only its last item.
// A line that also states years, or whose last part is a requirement of its own, is still read part by part.
function optionalList(line){
 const m=line.match(/^(.*),\s*(?:or|and|and\/or|או)\s+([^,]*?)\s*-\s*(?:(?:an?\s+)?(?:big\s+|strong\s+|significant\s+)?advantage|a plus|יתרון)\s*[.*]*\s*$/i);
 return !!m&&!/\d\s*\+?\s*(?:years?|yrs?|שנ)|\b(?:must|required|mandatory|proven)\b|חובה/i.test(m[1])&&!/experience|knowledge|familiarity|proficien|ability|degree|ניסיון|נסיון|ידע|היכרות|תואר/i.test(m[2]);
}
export function extractExperience(requirements){
 const normalized=normalizeExperience(requirements);const evidence=[],values=[],upperBounds=[],mandatoryClauses=[];
 for(const original of normalized.split(/\n|;|[.!?](?=\s+(?:[A-Z]|\d{1,2}\s*\+\s*years?\b))|[.](?=\s+[א-ת])|\s-\s(?!\s*(?:an?|is|will|would|strong|big|huge|great|major|significant|considered|definite|clear|preferred|advantage)\b)(?=[^\n]*\b(?:an? (?:strong |big |significant )?advantage|a plus)\b)|(?<=experience)\s*-\s*(?=Experience\b)/)){
  // An optional specialization in parentheses does not make the preceding
  // experience requirement optional: "proven experience ... (יתרון לניסיון עם ...)".
  if(optionalList(original))continue;
  const scoped=original.replace(/\((?:יתרון ל|(?:an? )?advantage (?:for|with)|preferred (?:experience|knowledge) (?:in|with))[^()]*\)/gi,'');
  // Keep mandatory clauses even when a later comma-delimited clause is optional.
  for(const clause of scoped.split(/,\s*(?=[^,]*(?:preferred|advantage|a plus|יתרון))/i)){
   if(/preferred|advantage|nice.to.have|a plus|יתרון/i.test(clause))continue;
   mandatoryClauses.push(clause);
   // "With 20 years of leadership ..., we are positioned to ..." is about the company, not the candidate.
   if(/^\s*with\s+(?:over\s+|more than\s+)?\d{1,3}\+?\s*years\b/i.test(clause)&&/\b(?:we|our)\b/i.test(clause))continue;
   const patterns=[
    // A requirement line that opens with the years: "5+ years in system engineering", "3+ years of board design".
    /^\s*(?:[-•·*–▪●o]\s*)*(?:over\s+|more than\s+|minimum\s+)?\+?(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\+?\s*(?:years?|yrs?)[’']?\s+(?!old\b|ago\b|remaining\b|left\b|until\b|from\b|to graduat|contract\b|warranty\b|program\b)(?=[a-z])/gi,
    /\b(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\+?\s*(?:years?|yrs?)\s+(?:(?:in|of)\s+(?:software\/hardware validation|software validation|hardware validation|multidisciplinary systems R&D|optomechanical design)|hands.on\s+in\s+electro.optical|coding\s+in|as\s+(?:an?\s+)?(?:NPI|process|test|validation|software|hardware)\s+(?:or\s+\w+\s+)?engineer)/gi,
    // "Bachelor's degree or equivalent, with 12+ years in embedded software"
    /(?:degree|B\.?Sc|M\.?Sc|bachelor|master)[^\n]*?,\s*(?:and\s+|with\s+|plus\s+)+(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\+?\s*years?\s+in\s/gi,
    /(?:עבודה\s+בבקרת\s+איכות\s+לפחות\s+|לפחות\s+)(\d{1,2})\s*שנות\s*(?:בתכנות\s+וייצור|[–-]\s*חובה)/g,
    /\+?\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\+?\s*(?:years?|yrs?)[’']?(?:\s+of)?\s+(?:(?!years?\b|degree\b)[^\n.;:]){0,110}?(?:experience|working\s+(?:in|on|with)|(?:embedded\s+)?(?:software|firmware|hardware)\s+(?:design|development)|(?:logic|rtl|asic|fpga|processor)\s+(?:design|verification)|expertise|background|professional services|field engineering|systems integration)/gi,
    /(?:experience|ניסיון|נסיון)[^\n.;]{0,70}?\b(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\+?\s*(?:years?|yrs?|שנים|שנות|שנה)/gi,
    /(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\+?\s*שנ(?:ות|ים|ת|ה)\s*(?:ניסיון|נסיון)/g,
   ];
   for(const pattern of patterns)for(const m of clause.matchAll(pattern)){
    // "2 years of studies remaining" (student jobs) is time left at university, not experience.
    if(/\b(?:remaining|left|(?:before|until|to|till) graduat\w*|of stud(?:y|ies))\b/i.test(clause.slice(m.index)))continue;
    const prefix=clause.slice(0,m.index);
    if(/\b(?:company|organization|our team|global leader)\b.{0,200}\b(?:has|have|with)\s*(?:over\s*)?$/i.test(prefix)&&!/\b(?:candidate|you|must|required|qualifications)\b/i.test(prefix))continue;
    const upperOnly=/(?:up to|at most|maximum(?: of)?|עד)\s*$/i.test(clause.slice(0,m.index));
    // Hebrew job advertisements occasionally render the endpoints in RTL order.
    const reversed=m[2]&&Number(m[2])<Number(m[1])&&/[א-ת]/.test(clause);
    const lower=upperOnly?0:reversed?Number(m[2]):Number(m[1]);
    values.push(lower);
    // "1-3 years in leadership" next to "7+ years in DFT" limits the leadership part only.
    const partial=/leadership|management|managing|\bas an? (?:team )?lead|ניהול/i.test(clause);
    if(upperOnly)upperBounds.push({years:Number(m[1]),partial});
    else if(m[2]&&!/\d\s*\+/.test(m[0]))upperBounds.push({years:reversed?Number(m[1]):Number(m[2]),partial});
    evidence.push(clause.trim().slice(0,450));
   }
  }
 }
 const minYears=values.length?Math.max(...values):null;
 // An overall career minimum and a shorter specialist background can coexist.
 const overall=normalized.match(/\b(\d{1,2})\+?\s*years\s+of\s+(?:related|overall|total)\s+professional\s+experience/i);
 const limits=upperBounds.filter(b=>!(b.partial&&b.years<minYears)).map(b=>b.years);
 const upper=overall&&Number(overall[1])===minYears?null:limits.length?Math.min(...limits):null;
 const experienceConflict=upper!==null&&minYears!==null&&upper<minYears;
 const maxYears=experienceConflict?null:upper;
 const qualitative= /(?:proven|previous|prior|professional|industry|commercial|hands.on|significant|solid|extensive|demonstrated|multiple years|several years)\s+(?:[\w/-]+\s+){0,5}experience|experience\s+(?:as|in|with|developing|designing|implementing|working|building|writing|mentoring)|\brelated experience|experience and (?:proficiency|knowledge|familiarity)|(?:^|\n)\s*[-•·*]?\s*(?:prior |previous )?experience\s+(?:identifying|verifying|using|on|of|at|within|across)\b|(?:ניסיון|נסיון)\s+(?!ללא|יתרון)(?:של\s+(?:לפחות\s+)?(?:\d|שנה)|מוכח|קודם|מעשי|מקצועי|רלוונטי|תעסוקתי|טכני|ב[א-ת]|כ[א-ת]|ו[א-ת]|פיתוח|[א-ת]+\s+מוכח)/i.test(mandatoryClauses.join('\n')); 
 if(qualitative&&!evidence.length)for(const clause of mandatoryClauses)if(/experience|ניסיון|נסיון/i.test(clause)&&! /experience or (?:a )?(?:strong interest|interest)/i.test(clause))evidence.push(clause.trim().slice(0,450));
 return {minYears,maxYears,experienceConflict,evidence:[...new Set(evidence)].slice(0,4),qualitative};
}
