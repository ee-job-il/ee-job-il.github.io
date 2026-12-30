// Region matching and the free-text search. Pure functions, so the tests can run them without a browser.
export const REGIONS = {
  north: /\bnorth(?:ern)?\b|krayot|haifa|חיפה|yokne.?am|יקנעם|nazareth|נצרת|karmiel|כרמיאל|migdal|מגדל העמק|tirat|טירת|misgav|משגב|caesarea|קיסריה|nesher|נשר|afula|עפולה|kiryat (?:shmona|bialik|ata|motzkin)|matam|מת"ם|bar.?lev|zichron|זכרון|ma.?alot|מעלות|tefen|תפן|\bacre\b|עכו|nahariya|נהריה|binyamina|בנימינה|yagur|יגור|t?zipp?orit|ציפורית|tel.?hai|תל.?חי|beit.?shean?|בית.?שאן|beit.?ha.?emek|בית.?העמק|gan.?ha.?shomron|גן.?השומרון|yizre.?el|jezreel|יזרעאל/i,
  center: /\bcent(?:er|ral)\b|hamerkaz|gush.?dan|shfela|yehud|be.?er.?ya.?akov|tel.?aviv|\bTLV\b|תל.?אביב|ramat.?gan|רמת.?גן|petah|petach|פתח|holon|חולון|rishon|ראשון|rehovot|רחובות|ness?.?ziona|נס.?ציונה|bnei.?brak|בני.?ברק|or.?yehuda|אור.?יהודה|airport city|קריית שדה התעופה|giv.?atayim|גבעתיים|\blod\b|לוד|ramla|רמלה|yavne|יבנה|shoham|שוהם|rosh.?ha.?ayin|ראש.?העין|modi.?in|מודיעין|bat.?yam|בת.?ים|giv.?at.?shmuel|יהוד|kiryat ono|קריית אונו|ashdod|אשדוד|gedera|גדרה/i,
  sharon: /\bsharon\b|emek.?hefer|herzliya|הרצליה|ramat.?hasharon|רמת.?השרון|ra.?anan|רעננה|kfar.?saba|kefar.?sava|כפר.?סבא|netanya|נתניה|hod.?hasharon|הוד.?השרון|kadima|קדימה|even.?yehuda|אבן.?יהודה|tzur.?yigal|צור.?יגאל|kfar.?yona|כפר.?יונה|hadera|חדרה|kfar.?netter|כפר.?נטר/i,
  jerusalem: /jerusalem|ירושלים|beit.?shemesh|בית.?שמש|mevaseret|מבשרת|har.?hotzvim|הר.?חוצבים/i,
  south: /\bsouth(?:ern)?\b|be.?er.?sheva|beersheba|באר.?שבע|\bomer\b|עומר|dimona|דימונה|sderot|שדרות|ashkelon|אשקלון|kiryat.?gat|קריית.?גת|eilat|אילת|yeruham|ירוחם|\barad\b|ערד|ofakim|אופקים|negev|נגב/i,
};

// Job data is mostly in English. Each row adds the Hebrew (and other English) names people type.
const PLACES = [
  [/tel.?aviv|\bTLV\b/i, 'תל אביב יפו ת"א tel aviv'], [/haifa|matam/i, 'חיפה haifa'], [/krayot/i, 'קריות'], [/yokne.?am/i, 'יקנעם יוקנעם yokneam'],
  [/peta[ch]?h?.?tik/i, 'פתח תקווה פ"ת petah tikva'], [/herzliya/i, 'הרצליה herzliya'], [/ra.?anan/i, 'רעננה raanana'], [/hod.?hasharon/i, 'הוד השרון'],
  [/ramat.?hasharon/i, 'רמת השרון'], [/ramat.?gan/i, 'רמת גן ר"ג'], [/giv.?atayim/i, 'גבעתיים givatayim'], [/holon/i, 'חולון'], [/rishon/i, 'ראשון לציון ראשל"צ'],
  [/rehovot/i, 'רחובות'], [/ness?.?ziona/i, 'נס ציונה'], [/kfar.?saba|kefar.?sava/i, 'כפר סבא כ"ס'], [/netanya/i, 'נתניה'], [/jerusalem/i, 'ירושלים'], [/be.?er.?sheva|beersheba/i, 'באר שבע ב"ש beer sheva'],
  [/kiryat.?gat/i, 'קריית גת'], [/kiryat.?bialik/i, 'קריית ביאליק'], [/kiryat.?shmona/i, 'קריית שמונה'], [/kiryat.?ata/i, 'קריית אתא'], [/karmiel/i, 'כרמיאל'], [/beit.?shean?/i, 'בית שאן'], [/gan.?ha.?shomron/i, 'גן השומרון'], [/mevaseret/i, 'מבשרת ציון'], [/migdal/i, 'מגדל העמק'], [/caesarea/i, 'קיסריה'], [/nesher/i, 'נשר'],
  [/misgav/i, 'משגב'], [/modi.?in/i, 'מודיעין'], [/\blod\b/i, 'לוד'], [/ramla/i, 'רמלה'], [/yavne/i, 'יבנה'], [/ashdod/i, 'אשדוד'], [/ashkelon/i, 'אשקלון'], [/sderot/i, 'שדרות'], [/dimona/i, 'דימונה'],
  [/bnei.?brak/i, 'בני ברק'], [/or.?yehuda/i, 'אור יהודה'], [/even.?yehuda/i, 'אבן יהודה'], [/yehud(?!a)/i, 'יהוד'], [/rosh.?ha.?ayin/i, 'ראש העין'], [/be.?er.?ya.?akov/i, 'באר יעקב'], [/hadera/i, 'חדרה'], [/kadima/i, 'קדימה צורן'],
  [/emek.?hefer/i, 'עמק חפר'], [/beit.?shemesh/i, 'בית שמש'], [/tirat/i, 'טירת כרמל'], [/nazareth/i, 'נצרת'], [/afula/i, 'עפולה'], [/shoham/i, 'שוהם'], [/airport city/i, 'איירפורט סיטי קריית שדה התעופה'],
  [/zichron/i, 'זכרון יעקב'], [/yagur/i, 'יגור'], [/tel.?hai/i, 'תל חי'], [/zipp?orit/i, 'ציפורית'], [/gedera/i, 'גדרה'], [/kfar.?netter/i, 'כפר נטר'], [/yizre.?el/i, 'יזרעאל'], [/eilat/i, 'אילת'], [/ma.?alot/i, 'מעלות'], [/nahariya/i, 'נהריה'], [/binyamina/i, 'בנימינה'],
];
const REGION_WORDS = {north: 'צפון', center: 'מרכז גוש דן', sharon: 'שרון', jerusalem: 'ירושלים', south: 'דרום נגב'};
const COMPANIES = {
  nvidia: 'אנבידיה אינבידיה נבידיה מלאנוקס mellanox', intel: 'אינטל', apple: 'אפל', amazon: 'אמזון אנאפורנה', qualcomm: 'קוואלקום', elbit: 'אלביט', rad: 'ראד', solaredge: 'סולאראדג סולארדג', medtronic: 'מדטרוניק',
  broadcom: 'ברודקום', marvell: 'מארוול מרוול', cisco: 'סיסקו', google: 'גוגל', microsoft: 'מיקרוסופט', samsung: 'סמסונג', sony: 'סוני אלטאיר', mobileye: 'מובילאיי', nextsilicon: 'נקסט סיליקון', speedata: 'ספידאטה', valens: 'ולנס',
  ceva: 'סיוה', nuvoton: 'נובוטון', tower: 'טאואר', wiliot: 'ויליוט', veriest: 'וריסט', cadence: 'קיידנס', synopsys: 'סינופסיס', siemens: 'סימנס', appliedmaterials: 'אפלייד מטיריאלס', nova: 'נובה', camtek: 'קמטק', ontoinnovation: 'אונטו',
  teradyne: 'טרדיין', ceragon: 'סרגון', radwin: 'רדווין', ribbon: 'ריבון אי סי איי', gilat: 'גילת', orbit: 'אורביט', telit: 'טלית', dfend: 'די פנד', rafael: 'רפאל', iai: 'התעשייה האווירית תעא', aeronautics: 'אירונאוטיקס', uvision: 'יוויז\'ן',
  bluebird: 'בלובירד', controp: 'קונטרופ', scd: 'סמי קונדקטור', elmo: 'אלמו', bird: 'בירד', innoviz: 'אינוויז', arbe: 'ארבה', vayyar: 'וייר', maytronics: 'מיטרוניקס', philips: 'פיליפס', insightec: 'אינסייטק', lumenis: 'לומניס', alma: 'עלמה',
  itamar: 'איתמר', nanox: 'ננוקס', electreon: 'אלקטריאון', ormat: 'אורמת', vishay: 'וישיי', flex: 'פלקס', allot: 'אלוט', audiocodes: 'אודיוקודס', harmonic: 'הרמוניק', abra: 'אברא', matrix: 'מטריקס', ness: 'נס', silicom: 'סיליקום',
  flytrex: 'פליטרקס', regulus: 'רגולוס', smartshooter: 'סמארטשוטר', micron: 'מיקרון', microchip: 'מיקרוצ\'יפ', altera: 'אלטרה', renesas: 'רנסאס', arm: 'ארם', motorola: 'מוטורולה', stratasys: 'סטרטסיס', eitanmedical: 'איתן מדיקל',
  kornit: 'קורנית', landacorp: 'לנדא', ti: 'טקסס אינסטרומנטס', harman: 'הרמן', infineon: 'אינפיניון', hp: 'אינדיגו', ethernity: 'אתרניטי', yaelgroup: 'קבוצת יעל', lumus: 'לומוס', enlight: 'אנלייט', betshemesh: 'מנועי בית שמש',
  unitronics: 'יוניטרוניקס', elspec: 'אלספק', supercom: 'סופרקום', xtend: 'אקסטנד', kla: 'קיי אל איי', gehealthcare: 'ג\'נרל אלקטריק', iec: 'חברת החשמל', noga: 'נגה',
  infinidat: 'אינפינידט', cardo: 'קארדו', liveu: 'לייביו', redler: 'רדלר', raphael: 'מגופים', magal: 'מגל', megoafek: 'מגו אפק', mergroup: 'קבוצת מר', mentee: 'מנטי', uveye: 'יובאיי', opsys: 'אופסיס', ophir: 'אופיר', acsmotion: 'איי סי אס',
};
// Matched against the job title and its fields, never the ad text, so a passing mention adds nothing.
const TERMS = [
  [/verif|\bdv\b/i, 'וריפיקציה אימות'], [/validation|\btest/i, 'ולידציה בדיקות'], [/hardware|\bhw\b|board/i, 'חומרה כרטיסים'], [/firmware|\bfw\b/i, 'קושחה'], [/embedded/i, 'משובצות אמבדד'], [/software|\bsw\b/i, 'תוכנה'],
  [/\banalog/i, 'אנלוגי'], [/\brf\b|antenna|radio/i, 'אנטנות רדיו'], [/physical design|layout|backend/i, 'תכנון פיזי בקאנד'], [/logic design|\brtl\b|\basic\b/i, 'תכנון לוגי'], [/chip|silicon|\bsoc\b|\bvlsi\b/i, 'שבבים צ\'יפים'],
  [/algorithm/i, 'אלגוריתמים אלגוריתם'], [/optic|photonic/i, 'אופטיקה'], [/laser/i, 'לייזר'], [/student|\bintern\b|סטודנט/i, 'סטודנט סטודנטית סטודנטים התמחות student'], [/junior|graduate/i, 'ג\'וניור בוגר בוגרים'], [/technician|טכנאי/i, 'טכנאי טכנאית technician'],
  [/practical engineer|הנדסאי/i, 'הנדסאי הנדסאית'], [/engineer|מהנדס/i, 'מהנדס מהנדסת engineer'], [/system/i, 'מערכת מערכות'], [/integrat|אינטגר/i, 'אינטגרציה אינטגרטור integration'], [/electrical|electric\b|חשמל/i, 'חשמל electrical'],
  [/electronic|אלקטרוני/i, 'אלקטרוניקה electronics'], [/power/i, 'הספק'], [/control|servo|בקרה/i, 'בקרה control'], [/robot/i, 'רובוטיקה'], [/process/i, 'תהליך'], [/product/i, 'מוצר'], [/manager|מנהל/i, 'מנהל מנהלת manager'], [/team lead|ראש.{0,4}צוות/i, 'ראש צוות'], [/architect/i, 'ארכיטקט'],
];

// Same spelling on both sides: no vowel points or quote marks, hyphens as spaces, doubled yod/vav as one.
export const norm = s => String(s || '').toLowerCase().replace(/[֑-ׇ'"`׳״’‘“”]/g, '').replace(/[-־–—_/·,()|]+/g, ' ').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/\s+/g, ' ').trim();
export function haystack(job, companyName = '') {
  const loc = String(job.l || ''), role = `${job.t} ${(job.cat || []).join(' ')}`;
  const extra = [COMPANIES[job.c], ...PLACES.filter(([re]) => re.test(loc)).map(x => x[1]), ...Object.keys(REGIONS).filter(k => REGIONS[k].test(loc)).map(k => REGION_WORDS[k]), ...TERMS.filter(([re]) => re.test(role)).map(x => x[1])];
  return norm([job.t, loc, companyName, role, ...extra, job.id, job.d].filter(Boolean).join(' '));
}
const wordTest = t => {
  // Short words (RF, DV, IC...) must stand alone, so "rf" doesn't match inside "perform".
  if (t.length > 3) return h => h.includes(t);
  const re = new RegExp(`(^|[^a-z0-9א-ת])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9א-ת])`);
  return h => re.test(h);
};
// Every word must appear. A Hebrew word also matches without its prefix letter: "בחיפה", "לאינטל".
export function queryTest(query) {
  const tests = norm(query).split(' ').filter(Boolean).map(t => {
    const whole = wordTest(t);
    if (!/^[בלמהוש][א-ת]{3,}$/.test(t) && !/^ב(?:תל|רמת|קרית|באר|נס|אור|הוד)$/.test(t)) return whole;
    const bare = wordTest(t.slice(1));
    return h => whole(h) || bare(h);
  });
  return h => tests.every(f => f(h));
}
