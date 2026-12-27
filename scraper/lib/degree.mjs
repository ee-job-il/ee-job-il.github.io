// Decides whether a job's education requirements accept an electrical engineering background.
// 'ee'    – EE / electronics / computer engineering (degree or practical engineer), or a generic "engineering" degree, is accepted
// 'none'  – no degree is named, or a degree is named without a field
// 'other' – only other fields are named (e.g. computer science, mechanical, industrial engineering)
const DEGREE_ABBR=/\b(?:B\.?\s?Sc|M\.?\s?Sc|BS|MS|B\.S\.?|M\.S\.?|B\.E\.|Ph\.?\s?D)\b/;
const DEGREE_WORD=/\b(?:bachelor'?s?|master'?s?|degree|diploma|practical engineer(?:ing)?)\b|תואר|הנדסאי|טכנאי|השכלה/i;
// A requirement line that starts with "engineer (field)" (מהנדס.ת מכונות / אלק') names the degree field too.
const DEGREE={test:l=>DEGREE_ABBR.test(l)||DEGREE_WORD.test(l)||/^\s*[-•*]?\s*מהנדס/.test(l)};
const stripDegree=l=>l.replace(new RegExp(DEGREE_ABBR.source,'g'),'').replace(new RegExp(DEGREE_WORD.source,'gi'),'');
// Computer engineering (הנדסת מחשבים) is taught within EE faculties in Israel, and these roles accept EE graduates.
const EE=/אלק'|electrical|electical|electronic|\bEE\b|\bECE\b|\bCE\b|computer engineering|חשמל|אלקטרוניקה|אלקטרוניק|הנדסת מחשבים/i;
// "Engineering" listed on its own (not "Mechanical Engineering") accepts EE graduates.
const GENERIC=/(?:^|[\s,/(])(?:(?:in|of)\s+)?(?:an?\s+)?(?:relevant\s+|related\s+|technical\s+)?engineering(?:\s+(?:degree|field|discipline|sciences?|or|,)|\s*[,/.;()]|\s*$)/i;
const SPECIFIC_BEFORE=/(?:mechanical|software|industrial|aerospace|aeronautical|chemical|materials|civil|biomedical|computer|systems?|data|quality|manufacturing|process|optical|mechatronics|reliability|test)\s+$/i;
const HEB_GENERIC=/תואר\s+(?:אקדמי\s+)?הנדסי|השכלה\s+הנדסית|תואר[^\n]{0,30}?(?:ב)?הנדסה(?!\s*(?:מכונות|תעשי|אזרחית|כימית|ביו|תוכנה|אווירונאוטית|חומרים|מחשבים))/;
const FIELD=/engineering|science|computer|math|physics|statistics|econom|business|finance|logistic|chemistry|biology|information systems|הנדסת|מדעי|מתמטיקה|פיזיקה|כלכלה|מנהל עסקים|לוגיסטיקה|תעשייה|מכונות|מערכות מידע|כימיה|ביולוגיה|תוכנה|מחשבים|אופטיקה|מכטרוניקה/i;
function genericEngineering(line){
 for(const m of line.matchAll(new RegExp(GENERIC.source,'gi'))){if(!SPECIFIC_BEFORE.test(line.slice(0,m.index+m[0].search(/engineering/i))))return true;}
 return HEB_GENERIC.test(line);
}
// The words right after a degree mention name its field ("BS degree in X"); a field named later in the
// sentence ("... experience in software engineering") is about experience, not the degree.
function nearDegree(line){
 const out=[];for(const re of [new RegExp(DEGREE_ABBR.source,'g'),new RegExp(DEGREE_WORD.source,'gi')])for(const m of line.matchAll(re))out.push(line.slice(m.index,m.index+m[0].length+60));
 return out.join(' | ');
}
export function degreeStatus(text=''){
 const lines=text.split(/\n|;|•/).filter(l=>DEGREE.test(l));
 if(!lines.length)return 'none';
 if(lines.some(l=>EE.test(l)||genericEngineering(l)))return 'ee';
 if(!lines.some(l=>FIELD.test(stripDegree(nearDegree(l)))))return 'none';
 return 'other';
}
