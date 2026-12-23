import {extractExperience,mandatoryRequirements,optionalRequirements,hasRequirementsHeader} from './experience.mjs';
import {fieldIds,categoryMatches,roleFields} from './categories.mjs';
import {reviewedClassification} from './reviewed-classifications.mjs';
import {degreeStatus} from './degree.mjs';
export const fields = fieldIds;
export function plain(value = '') { return value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<\/(?:p|li|div|h\d)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&quot;|&#34;/g,'"').replace(/&#39;|&apos;|&#8217;/g,"'").replace(/&#x([0-9a-f]{1,6});/gi,(_,n)=>{const code=parseInt(n,16);return code<=0x10ffff?String.fromCodePoint(code):' ';}).replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n)).replace(/[ \t]+/g,' ').replace(/\n\s*\n/g,'\n').trim(); }
export function classify(job) {
 const title=job.title || '', text=plain(job.description), base=(title+' '+text).toLowerCase();
 let {fields:tags,relatedFields,fieldSource}=roleFields(title,text);
 // Generic employer descriptions and words such as "control" are not role evidence.
 const unrelatedTitle=/כלכל[ןנ]|חשב(?:ת|[\/\.].?ת)? שכר|הנהלת חשבונות|bookkeep|accountant|financial analyst|\bSAP\b|Salesforce|Mobile Automation Engineer|תרמודינמיקה|thermodynamics|בתחום מכניקה|מהנדס[.\/ת ]*מכונות|mechanical engineer/i.test(title);
 const commercialTitle=/רכש|ייבוא|יבוא|שיווק|הנהלת חשבונות|procurement|purchasing|marketing|\bGRC Engineer\b|Intelligence Analyst|\bRPAi?\b/i.test(title);
 const unrelatedEngineering=/\bcivil engineer(?:ing)?\b|\bfull[ -]?stack (?:software )?(?:developer|engineer)\b/i.test(title)&&!/embedded|firmware|hardware|electrical/i.test(title);
 // Office, warehouse and operations roles whose ad merely mentions the company's technology.
 const nonTechnical=/מחסנ|מלגז|רווחה|משאבי אנוש|גיוס(?!.*מהנדס)|נהג|טבח|מזכיר|לוגיסטיקה|warehouse|forklift|logistics|\bHR(?:BP)?\b|recruit|talent acquisition|human resources|\bpayroll\b|legal counsel|account executive|\bIT (?:and|infrastructure|manager|administrator|helpdesk|support|specialist)|help ?desk|system administrator|הגנת הסייבר|מומחה.*סייבר|social media|\bbuyer\b/i.test(title);
 if(unrelatedTitle||commercialTitle||unrelatedEngineering||nonTechnical){tags=[];relatedFields=[];fieldSource='title';}
 const senior=/\b(senior|sr\.?|staff|principal|manager|director|architect|lead|leader|vp)\b|\bhead of\b|מנהל[.\/ת]*|ראש[.\/ת]* (?:צוות|קבוצ|תחום)|בכיר[\/התים]*|מנוסה|סניור/i.test(title);
 const student=/\b(student|intern|internship|co.op)\b|סטודנט/i.test(title) || /currently (?:enrolled|pursuing)|active student|must be (?:currently )?an? (?:[\w./-]+ ){0,3}student\b/i.test(text);
 const full=job.detailComplete !== false;
 const requirementText=plain(job.requirements || text).split(/מה אנחנו מחפשים/).slice(-1)[0].split(/אולי יעניין אותך לדעת/)[0];
 const mandatory=mandatoryRequirements(requirementText);
 let {minYears,maxYears,experienceConflict,evidence,qualitative}=extractExperience(mandatory);
 // A higher-degree alternative with optional work experience is not a global minimum.
 const degreeAlternative=/or higher degree\s*\([^)]*(?:MSc|PhD)[^)]*\)[^\n]{0,150}experience[^\n]{0,100}(?:advantage|preferred)/i.test(mandatory);
 if(degreeAlternative){minYears=null;maxYears=null;experienceConflict=false;}
 const explicitZero=minYears===0||/no (?:(?:prior|previous|professional|work) )*experience (?:is )?(?:required|necessary)|without (?:prior )?experience|(?:ללא|אין) (?:צורך ב)?ניסיון|לא (?:נדרש|דרוש) ניסיון/i.test(mandatory.split('\n').filter(line=>!/preferred|advantage|nice.to.have|a plus|יתרון/i.test(line)).join('\n'))||/no (?:(?:prior|previous|professional|work) )*experience (?:is )?(?:required|necessary)/i.test(text.split(/(?:required|minimum|basic) qualifications/i)[0]);
 const recruitingJuniors=/\b(?:looking for|seeking|hiring)\b[^.\n]{0,100}\b(?:junior|graduate)(?:\s+[a-z-]+){0,4}\s+(?:engineers?|developers?)\b/i.test(text.replace(/\*+/g,''));
 const graduate=recruitingJuniors||job.careerLevel==='graduate'||/\b(new grad(?:uate)?|recent graduate|engineering graduate|graduate|entry.level|junior|jr\.?)\b/i.test(title)||/experience\s*\(\s*including academic projects|academic projects or internships/i.test(mandatory)||/\b(?:recent graduates?|new graduates?|entry.level (?:role|position))\b|המשרה פתוחה גם לבוגרים|מהנדס[.ת\/]*[^\n]{0,25}מתחיל[.ה]*/i.test(mandatory);
 const professionalExperience=evidence.some(line=>/(?:proven|prior professional|previous professional|industry|commercial|professional)\s+(?:[\w/-]+\s+){0,3}experience|(?:ניסיון|נסיון)\s+(?:מוכח|מקצועי|קודם|תעסוקתי)/i.test(line));
 // Explicitly optional experience is evidence; merely omitting years is not.
 const optionalExperience=/experience|ניסיון|נסיון/i.test(optionalRequirements(requirementText))||requirementText.split('\n').some(line=>/experience|ניסיון|נסיון/i.test(line)&&/preferred|advantage|nice.to.have|a plus|יתרון|not (?:mandatory|required)|אינ[וה] חובה|לא חובה/i.test(line));
 // A labelled requirements list that asks only for a degree, with no experience at all, is open to graduates.
 const degreeOnly=(!!plain(job.requirements||'').trim()||hasRequirementsHeader(requirementText))&&/degree|B\.?Sc|M\.?Sc|bachelor|master|תואר|הנדסאי/i.test(mandatory)&&!/experience|ניסיון|נסיון|years?\b|שנ(?:ים|ות|ה)\b|background|track record/i.test(mandatory);
 const optionalOnly=(optionalExperience||degreeOnly)&&minYears===null&&!qualitative&&!degreeAlternative;
 const ee=/electrical|electical|electronics|electronic engineering|computer engineering|(?:B\.?Sc|B\.?S\.?|Bachelor|degree)[^\n]{0,35}\b(?:EE|ECE)\b|הנדסת חשמל|הנדסת אלקטרוניקה/i.test(text);
 const conditionalGraduate=/(?:M\.?Sc|master.?s?|תואר שני)[^\n.;]{0,140}?(?:graduates?[^\n.;]{0,70})?(?:may be considered|without (?:prior )?(?:industry|professional)?\s*experience|ללא ניסיון)/i.test(mandatory)&&!/(?:B\.?Sc|Bachelor)[^\n.;]{0,100}(?:no (?:prior )?experience|without (?:prior )?experience)/i.test(mandatory);
 let fit='uncertain',reason='לא נמצאה דרישת ניסיון מפורשת. יש לבדוק את דרישות המשרה במקור.';
 const degree=degreeStatus(title+'\n'+plain(job.requirements||'')+'\n'+text);
 if(!tags.length){fit='irrelevant';reason='לא זוהה תחום רלוונטי להנדסת חשמל.';}
 // The site lists only jobs that accept an EE / electronics background (or name no specific degree).
 else if(degree==='other'){fit='irrelevant';reason='התואר הנדרש אינו הנדסת חשמל, אלקטרוניקה או הנדסת מחשבים.';}
 else if(student){fit='student';reason='מיועדת לסטודנטים או להתמחות.';}
 // The employer's own tag (Workday "New College Graduate") wins over wording like "proven experience".
 else if(job.careerLevel==='graduate'&&!senior){fit='entry';reason='המעסיק סימן את המשרה כמשרה לבוגרים חדשים (New College Graduate).';}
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
 return reviewedClassification(job,{classificationVersion:'2026-10-21.1',careerStage,classificationEvidence:classificationEvidence.slice(0,4),fields:tags,relatedFields,fieldSource,fit,reason,minYears,maxYears,experienceConflict,evidence:[...new Set(evidence)].slice(0,4),degreeMatch:ee,degreeStatus:degree,student,detailComplete:full});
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
