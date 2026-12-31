import {extractExperience,requirementSections,mandatoryRequirements,optionalRequirements,hasRequirementsHeader} from './experience.mjs';
import {fieldIds,isHardwareTitle,roleFields} from './categories.mjs';
import {reviewedClassification} from './reviewed-classifications.mjs';
import {degreeStatus} from './degree.mjs';
export const fields = fieldIds;
// Some employers send the ad with its HTML escaped ("&lt;li&gt;"), sometimes twice. Undo that first, so the tags are removed like any others.
const ESCAPED_TAG=/&(?:amp;)*lt;\/?(?:p|li|ul|ol|div|br|strong|b|em|i|u|span|h[1-6]|a|table|t[rdh]|tbody|font|section|script|style)\b/i;
const unescapeTags=value=>{for(let n=0;n<3&&ESCAPED_TAG.test(value);n++)value=value.replace(/&amp;(?=(?:amp|lt|gt|quot|nbsp|apos|[mn]dash|bull|rsquo|lsquo|[lr]dquo|#\d+|#x[0-9a-f]+);)/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');return value;};
const ENTITIES={ndash:'–',mdash:'—',rsquo:"'",lsquo:"'",ldquo:'"',rdquo:'"',bull:'•',middot:'·',hellip:'…',lt:'<',gt:'>',ensp:' ',emsp:' ',thinsp:' ',zwnj:'',lrm:'',rlm:'',shy:'',reg:'®',trade:'™',deg:'°',plusmn:'±',micro:'µ',times:'×',ge:'≥',le:'≤',eacute:'é'};
export function plain(value = '') { return unescapeTags(value).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<\/(?:p|li|div|h\d)>|<br\s*\/?>/gi,'\n').replace(/<!--[\s\S]*?-->/g,' ').replace(/<\/?[a-z!][^>]*>/gi,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&quot;|&#34;/g,'"').replace(/&#39;|&apos;|&#8217;/g,"'").replace(/&#x([0-9a-f]{1,6});/gi,(_,n)=>{const code=parseInt(n,16);return code<=0x10ffff?String.fromCodePoint(code):' ';}).replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n)).replace(/&([a-z]+);/gi,(m,n)=>ENTITIES[n.toLowerCase()]??m).replace(/[ \t]+/g,' ').replace(/\n\s*\n/g,'\n').trim(); }
// The short text shown on the job card: the requirements when the ad lists them, otherwise the role's description without the
// company introduction above it, and only as a last resort the ad from its start.
const ROLE_HEADING=/^\W*(?:(?:about the |the )?(?:role|job|position)(?: (?:description|overview|summary))?|(?:key |main |your |primary )?(?:responsibilities|duties)(?: include)?|job description|what (?:you.ll|you will|will you)(?: be)? do(?:ing)?|in this role.*|your role.*|תיאור (?:ה)?(?:משרה|תפקיד)|במסגרת התפקיד|תחומי אחריות|מה עושים.*)\W*$/i;
export function jobExcerpt(job){
 const listed=plain(job.requirements||''),text=plain(job.description||'');
 if(listed.length>40)return listed;
 const sections=requirementSections(text);
 if(sections.explicit)return sections.kept.trim();
 const lines=text.split('\n'),start=lines.findIndex(line=>line.length<90&&ROLE_HEADING.test(line));
 return start>0&&lines.slice(start+1).join(' ').length>80?lines.slice(start+1).join('\n').trim():text;
}
export function classify(job) {
 const title=job.title || '', text=plain(job.description), base=(title+' '+text).toLowerCase();
 const degree=degreeStatus(title+'\n'+plain(job.requirements||'')+'\n'+text);
 let {fields:tags,relatedFields,fieldSource}=roleFields(title,text,degree);
 // Generic employer descriptions and words such as "control" are not role evidence.
 const unrelatedTitle=/יועצ?[ץת./]*\S* משפטי|legal counsel|כלכל[ןנ]|חשב(?:ת|[\/\.].?ת)? שכר|הנהלת חשבונות|bookkeep|accountant|financial analyst|\bSAP\b|Salesforce|Mobile Automation Engineer|תרמודינמיקה|thermodynamics|בתחום מכניקה|מהנדס[.\/ת ]*מכונות|(?<!electro.?)mechanical engineer/i.test(title);
 const commercialTitle=/רכש|ייבוא|יבוא|שיווק|הנהלת חשבונות|procurement|purchasing|marketing|\bGRC Engineer\b|Intelligence Analyst|\bRPAi?\b/i.test(title);
 const unrelatedEngineering=/\b(?:civil|structural) engineer(?:ing)?\b|\bfull[ -]?stack (?:software )?(?:developer|engineer)\b/i.test(title)&&!/embedded|firmware|hardware|electrical/i.test(title);
 // Office, warehouse and operations roles whose ad merely mentions the company's technology.
 const nonTechnical=/מחסנ|מלגז|רווחה|משאבי אנוש|גיוס(?!.*מהנדס)|נהג|טבח|מזכיר|לוגיסטיקה|warehouse|forklift|logistics|\bHR(?:BP)?\b|recruit|talent acquisition|human resources|\bpayroll\b|legal counsel|account executive|\bIT (?:and|infrastructure|manager|administrator|helpdesk|support|specialist)|help ?desk|system administrator|הגנת הסייבר|מומחה.*סייבר|social media|\bbuyer\b/i.test(title);
 // Machining, purchasing, planning, contracts, construction and safety: not electrical engineering, whatever the ad mentions.
 const otherTrade=/\bCNC\b|(?:^|\s)חרט|כרסם|פלנר|\bplanner\b|קניינ|קניין|מחסן|חוזים|\bEHS\b|(?:ממונה|מנהל)[.\/ת]{0,3}\s*בטיחות|בינוי|\bPMO\b|\bpilot\b|חשבונות|תפ["״']?י(?![א-ת])|פיתוח ארגוני|אחזקת מכונות|מפעל מתכת|מערכות נפיצות|account (?:manager|specialist)|customer relations|business development|פיתוח עסקי|sonographer|brand designer|industrial waste|aeromechanic|מפעיל[.\/ת]*\s+(?:שו"ב|חדר)/i.test(title)&&!/חשמלאי|electrician/i.test(title);
 const mechanical=/\bmechanical\b|מכאני|מכונאי/i.test(title)&&!/electro|electric|electronic|opto|mechatronic|אלקטרו|חשמל/i.test(title);
 // Software operations and office IT, unless the title is about hardware ("Hardware Security Architect", "Google Cloud Silicon").
 const softwareOperations=/devops|secops|site reliability|big data|cyber ?security|(?<!google )\bcloud\b|microsoft 365|information technology|\biOS\b|\bicloud\b|\bback-?end\b(?! design)|vulnerability|security engineer|manual qa|IT portfolio|configuration (?:control|management|&)|scrum|network operations|\bnetwork\b.*\bintegrator|תמיכה טכנית/i.test(title)&&!isHardwareTitle(title)&&!/physical design/i.test(title);
 // "Automation Engineer" is also the usual title for testing web software.
 const webTestAutomation=/automation/i.test(title)&&!isHardwareTitle(title)&&/selenium|playwright|cypress|appium/i.test(text)&&!/\bPLC\b|hardware|embedded|firmware|electrical|electronics|חומרה|אלקטרוניקה|חשמל/i.test(text+plain(job.requirements||''));
 if(unrelatedTitle||commercialTitle||unrelatedEngineering||nonTechnical||otherTrade||mechanical||softwareOperations||webTestAutomation){tags=[];relatedFields=[];fieldSource='title';}
 const senior=/\b(senior|sr\.?|staff|principal|manager|director|architect|lead|leader|vp)\b|\bhead of\b|מנהל[.\/ת]*|ראש[.\/ת]* (?:צוות|קבוצ|תחום)|בכיר[\/התים]*|מנוסה|סניור/i.test(title);
 const student=/\b(student|intern|internship|co.op)\b|סטודנט/i.test(title) || /currently (?:enrolled|pursuing)|active student|must be (?:currently )?an? (?:[\w./-]+ ){0,3}student\b/i.test(text);
 const full=job.detailComplete !== false;
 // Some boards file the duties under "requirements" while the real list is in the ad itself.
 const listed=plain(job.requirements||''),misfiled=listed&&!/experience|years?\b|degree|B\.?Sc|ניסיון|נסיון|שנ(?:ים|ות)\b|תואר/i.test(listed)&&hasRequirementsHeader(text);
 const requirementText=(misfiled?text:listed||text).split(/מה אנחנו מחפשים/).slice(-1)[0].split(/אולי יעניין אותך לדעת/)[0];
 const mandatory=mandatoryRequirements(requirementText);
 let {minYears,maxYears,experienceConflict,evidence,qualitative}=extractExperience(mandatory);
 // A higher-degree alternative with optional work experience is not a global minimum.
 const degreeAlternative=/or higher degree\s*\([^)]*(?:MSc|PhD)[^)]*\)[^\n]{0,150}experience[^\n]{0,100}(?:advantage|preferred)/i.test(mandatory);
 if(degreeAlternative){minYears=null;maxYears=null;experienceConflict=false;}
 const explicitZero=minYears===0||/no (?:(?:prior|previous|professional|work) )*experience (?:is )?(?:required|necessary)|without (?:prior )?experience|(?:ללא|אין) (?:צורך ב)?ניסיון|לא (?:נדרש|דרוש) ניסיון/i.test(mandatory.split('\n').filter(line=>!/preferred|advantage|nice.to.have|a plus|יתרון/i.test(line)).join('\n'))||/no (?:(?:prior|previous|professional|work) )*experience (?:is )?(?:required|necessary)/i.test(text.split(/(?:required|minimum|basic) qualifications/i)[0]);
 // A board's own "junior" tag says nothing against a minimum of years that the ad itself requires.
 const taggedGraduate=job.careerLevel==='graduate'&&!(minYears>=1);
 const recruitingJuniors=/\b(?:looking for|seeking|hiring)\b[^.\n]{0,100}\b(?:junior|graduate)(?:\s+[a-z-]+){0,4}\s+(?:engineers?|developers?)\b/i.test(text.replace(/\*+/g,''));
 const graduate=recruitingJuniors||taggedGraduate||/\b(new grad(?:uate)?|recent graduate|engineering graduate|graduate|entry.level|junior|jr\.?)\b/i.test(title)||/experience\s*\(\s*including academic projects|academic projects or internships/i.test(mandatory)||/\b(?:recent graduates?|new graduates?|entry.level (?:role|position))\b|המשרה פתוחה גם לבוגרים|מהנדס[.ת\/]*[^\n]{0,25}מתחיל[.ה]*/i.test(mandatory);
 const professionalExperience=evidence.some(line=>/(?:proven|prior professional|previous professional|industry|commercial|professional)\s+(?:[\w/-]+\s+){0,3}experience|(?:ניסיון|נסיון)\s+(?:מוכח|מקצועי|קודם|תעסוקתי)/i.test(line));
 // Explicitly optional experience is evidence; merely omitting years is not.
 const optionalExperience=/experience|ניסיון|נסיון/i.test(optionalRequirements(requirementText))||requirementText.split('\n').some(line=>/experience|ניסיון|נסיון/i.test(line)&&/preferred|advantage|nice.to.have|a plus|יתרון|not (?:mandatory|required)|אינ[וה] חובה|לא חובה/i.test(line));
 // A labelled requirements list that asks only for a degree, with no experience at all, is open to graduates.
 const degreeOnly=(!!plain(job.requirements||'').trim()||hasRequirementsHeader(requirementText))&&/degree|B\.?Sc|M\.?Sc|bachelor|master|תואר|הנדסאי/i.test(mandatory)&&!/experience|ניסיון|נסיון|years?\b|שנ(?:ים|ות|ה)\b|background|track record/i.test(mandatory);
 const optionalOnly=(optionalExperience||degreeOnly)&&minYears===null&&!qualitative&&!degreeAlternative;
 const ee=/electrical|electical|electronics|electronic engineering|computer engineering|(?:B\.?Sc|B\.?S\.?|Bachelor|degree)[^\n]{0,35}\b(?:EE|ECE)\b|הנדסת חשמל|הנדסת אלקטרוניקה/i.test(text);
 const conditionalGraduate=/(?:M\.?Sc|master.?s?|תואר שני)[^\n.;]{0,140}?(?:graduates?[^\n.;]{0,70})?(?:may be considered|without (?:prior )?(?:industry|professional)?\s*experience|ללא ניסיון)/i.test(mandatory)&&!/(?:B\.?Sc|Bachelor)[^\n.;]{0,100}(?:no (?:prior )?experience|without (?:prior )?experience)/i.test(mandatory);
 let fit='uncertain',reason='לא נמצאה דרישת ניסיון מפורשת. יש לבדוק את דרישות המשרה במקור.';
 // Embedded jobs that ask only for a computer science or software degree are shown too, under the Embedded field alone.
 const softwareEmbedded=degree==='other'&&fieldSource==='title'&&tags.includes('Embedded')&&/computer science|software engineering|מדעי המחשב|הנדסת תוכנה/i.test(plain(job.requirements||'')+'\n'+text);
 if(softwareEmbedded){tags=['Embedded'];relatedFields=[];}
 if(!tags.length){fit='irrelevant';reason='לא זוהה תחום רלוונטי להנדסת חשמל.';}
 // The site lists only jobs that accept an EE / electronics background (or name no specific degree).
 else if(degree==='other'&&!softwareEmbedded){fit='irrelevant';reason='התואר הנדרש אינו הנדסת חשמל, אלקטרוניקה או הנדסת מחשבים.';}
 else if(student){fit='student';reason='מיועדת לסטודנטים או להתמחות.';}
 // The employer's own tag (Workday "New College Graduate") wins over wording like "proven experience".
 else if(taggedGraduate&&!senior){fit='entry';reason='המעסיק סימן את המשרה כמשרה לבוגרים חדשים (New College Graduate).';}
 else if(senior || /\bExperienced\b/i.test(title) || job.careerLevel==='experienced' || (minYears!==null && minYears>0)){fit='experienced';reason=minYears?`נדרשות לפחות ${minYears} שנות ניסיון לפי הטקסט שנאסף.`:'המעסיק מציין תפקיד מנוסה או מוביל.';}
 else if((qualitative||/resource for colleagues with less experience/i.test(text))&&!explicitZero&&(!graduate||professionalExperience)){fit='experienced';reason='נדרש ניסיון מקצועי או מעשי, אך מספר השנים לא צוין.';}
 // Without the full description, a title that names graduates is still the employer's own statement.
 else if(!full&&/\b(new grad(?:uate)?s?|graduates?)\b/i.test(title)){fit='entry';reason='כותרת המשרה מיועדת לבוגרים. תיאור המשרה המלא לא נאסף, כדאי לבדוק את יתר הדרישות במקור.';}
 else if(!full){fit='uncertain';reason='אתר החברה לא איפשר לקרוא את תיאור המשרה, ולכן אי אפשר לקבוע את דרישת הניסיון. פתחו את המודעה במקור.';}
 else if((explicitZero || graduate || optionalOnly) && (ee || !/computer science|מדעי המחשב|software engineering|mechanical engineering|הנדסת מכונות|civil engineering/i.test(text)) && !conditionalGraduate){fit='entry';reason=explicitZero?'הטקסט מאפשר מועמדות ללא ניסיון קודם. יש לבדוק גם את יתר הדרישות.':optionalOnly?(optionalExperience?'הניסיון מצוין כיתרון בלבד, ולא זוהתה דרישת ניסיון מחייבת. יש לבדוק גם את יתר הדרישות.':'בדרישות החובה מופיע רק תואר, בלי דרישת ניסיון. יש לבדוק גם את יתר הדרישות.'):job.careerLevel==='graduate'?'המעסיק מסווג את המשרה כמיועדת לבוגרים (New College Graduate).':'המשרה מיועדת לג׳וניור או לבוגרים, ולא זוהתה דרישת ניסיון מספרית.';}
 if(conditionalGraduate&&minYears===null){fit='uncertain';reason='אפשרות ללא ניסיון הוזכרה לבעלי תואר שני בלבד. יש לבדוק התאמה להשכלה וליתר הדרישות.';}
 if(experienceConflict){fit='uncertain';reason='נמצאו דרישות ניסיון סותרות. יש לבדוק את החלופות במודעה המקורית.';}
 if(minYears!==null&&maxYears!==null&&!experienceConflict&&!['student','uncertain','irrelevant'].includes(fit))reason=`טווח הניסיון שצוין בדרישות החובה: ${minYears}-${maxYears} שנים. יש לבדוק גם את יתר הדרישות.`;
 if(!ee && fit==='uncertain'&&(explicitZero||graduate||optionalOnly)&&!conditionalGraduate&&!experienceConflict)reason='לא נדרש ניסיון, אבל התואר המבוקש אינו הנדסת חשמל (למשל מדעי המחשב, מתמטיקה או מכונות). לכן המשרה לא סווגה כמתאימה ללא ניסיון.';
 else if(!ee && fit==='uncertain')reason+=' התאמת התואר לא אומתה.';
 const classificationEvidence=[...new Set(evidence)].slice(0,4);
 if(student||senior||(/\b(?:junior|jr\.?|graduate|entry.level)\b/i.test(title)&&fit==='entry'))classificationEvidence.unshift(title);
 if(fit==='entry'&&job.careerLevel==='graduate')classificationEvidence.unshift('סיווג המעסיק: New College Graduate');
 if(fit==='entry'&&!classificationEvidence.length){const line=text.split('\n').find(line=>/no .*experience|without .*experience|ללא ניסיון|looking for.*(?:junior|graduate)|recent graduates?|new graduates?|פתוחה גם לבוגרים/i.test(line));if(line)classificationEvidence.push(line.slice(0,450));}
 const careerStage=fit==='student'?'student':fit==='entry'?'graduate':fit==='experienced'?(senior?'senior':'experienced'):'uncertain';
 return reviewedClassification(job,{classificationVersion:'2026-12-31.5',careerStage,classificationEvidence:classificationEvidence.slice(0,4),fields:tags,relatedFields,fieldSource,fit,reason,minYears,maxYears,experienceConflict,evidence:[...new Set(evidence)].slice(0,4),degreeMatch:ee,degreeStatus:degree,student,detailComplete:full});
}

export function experienceGroup(job){if(job.fit==='student')return 'student';if(job.fit==='entry')return 'entry';if(job.minYears!==null&&job.minYears!==undefined&&job.minYears>=1&&job.minYears<=2)return 'oneTwo';if(job.minYears>=3)return 'threePlus';if(job.fit==='experienced')return 'unspecified';return 'unknown';}

// Category membership is an overlap with the employer's range. A minimum without
// an explicit ceiling stays open ended; absent years never invent a range.
export function experienceGroups(job){
 if(job.fit==='student')return ['student'];
 // The employer's site did not let us read the description: shown in its own group, not as "unclear".
 if(job.fit==='uncertain'&&job.detailComplete===false&&plain(job.description||'').length<100)return ['blocked'];
 if(job.fit==='uncertain'||job.fit==='irrelevant')return ['unknown'];
 const groups=job.fit==='entry'?['entry']:[];
 if(Number.isFinite(job.minYears)){
  const upper=Number.isFinite(job.maxYears)?job.maxYears:Infinity;
  if(job.minYears<=2&&upper>=1)groups.push('oneTwo');
  if(upper>=3)groups.push('threePlus');
 }
 return groups.length?groups:[experienceGroup(job)];
}
export function experienceLabel(job){
 if(Number.isFinite(job.minYears))return Number.isFinite(job.maxYears)?`${job.minYears}-${job.maxYears} שנות ניסיון`:`${job.minYears}+ שנות ניסיון`;
 return '';
}
