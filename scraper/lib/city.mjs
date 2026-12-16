// Some boards (Elbit) give only "Israel" as the location while the ad text names the site.
// We take the city from the ad text so the region filter finds the job.
const CITIES = [
 ['חיפה', /חיפה|\bHaifa\b/i], ['יקנעם', /יקנעם|\bYokne.?am\b/i], ['כרמיאל', /כרמיאל|\bKarmiel\b/i], ['נשר', /\bNesher\b|(?:^|[\s,(])נשר(?=[\s,.)]|$)/i],
 ['מגדל העמק', /מגדל העמק|Migdal Ha.?Emek/i], ['קיסריה', /קיסריה|\bCaesarea\b/i], ['קריית ביאליק', /קריית ביאליק|קרית ביאליק|Kiryat Bialik/i],
 ['תל אביב', /תל.?אביב|\bTel.?Aviv\b/i], ['רמת גן', /רמת.?גן|\bRamat.?Gan\b/i], ['פתח תקווה', /פתח.?תקו?וה|\bPetah?.?Tikva\b/i],
 ['חולון', /חולון|\bHolon\b/i], ['ראשון לציון', /ראשון.?לציון|\bRishon\b/i], ['רחובות', /רחובות|\bRehovot\b/i], ['נס ציונה', /נס.?ציונה|Ness?.?Ziona/i],
 ['יבנה', /יבנה|\bYavne\b/i], ['אשדוד', /אשדוד|\bAshdod\b/i], ['מודיעין', /מודיעין|\bModi.?in\b/i], ['לוד', /(?:^|[\s,(])לוד(?=[\s,.)]|$)/],
 ['הרצליה', /הרצליה|\bHerzliya\b/i], ['רמת השרון', /רמת.?השרון|Ramat.?Hasharon/i], ['רעננה', /רעננה|\bRa.?anana\b/i], ['כפר סבא', /כפר.?סבא|Kfar.?Saba/i],
 ['נתניה', /נתניה|\bNetanya\b/i], ['הוד השרון', /הוד.?השרון|Hod.?Hasharon/i],
 ['ירושלים', /ירושלים|\bJerusalem\b/i], ['בית שמש', /בית.?שמש|Beit.?Shemesh/i],
 ['באר שבע', /באר.?שבע|Be.?er.?Sheva|Beersheba/i], ['שדרות', /שדרות|\bSderot\b/i], ['דימונה', /דימונה|\bDimona\b/i], ['אשקלון', /אשקלון|\bAshkelon\b/i],
];
// Only a location that names no place at all (just "Israel" or a broad region) is filled in from the ad.
const GENERIC = /ישראל|\bIsrael\b|\bISR\b|\bIL\b|מיקום מפורט בתיאור המשרה|העיר לא צוינה במודעה|אזור|המרכז|הצפון|הדרום|גוש דן|השרון|השפלה|[\s,.·()\-–]/gi;
const isGeneric = text => !String(text).replace(GENERIC, '');
export function locationWithCity(location, description) {
 const loc = String(location || '');
 if (!isGeneric(loc)) return loc;
 const found = CITIES.filter(([, re]) => re.test(description || '')).map(([name]) => name);
 if (!found.length || found.length > 3) return loc;
 return `${found.join(' · ')}, ישראל (לפי תיאור המשרה)`;
}

// Locations are shown in English on every card, so the list reads the same way everywhere.
// Longer names come first so "חיפה והקריות" is not read as "חיפה".
const PHRASES = [
 [/ישראל\s*-\s*מיקום מפורט בתיאור המשרה/, 'Israel (see job ad)'],
 [/ישראל\s*-\s*כתובת החברה בעמק חפר;?\s*מיקום המשרה לא צוין בנפרד/, 'Emek Hefer, Israel (company address)'],
 [/\s*\((?:העיר לא צוינה(?: במודעה)?)\)/, ''],
 [/\(לפי תיאור המשרה\)/, '(per job ad)'],
];
const NAMES = [
 ['חיפה והקריות', 'Haifa & Krayot'], ['חיפה והצפון', 'Haifa & North'], ['ירושלים יו"ש', 'Jerusalem'],
 ['תל[ -]אביב[ -]*-?[ -]*יפו', 'Tel Aviv-Yafo'], ['תל[ -]אביב', 'Tel Aviv'], ['קרי?ית[ -]ביאליק', 'Kiryat Bialik'],
 ['קרי?ית[ -]גת', 'Kiryat Gat'], ['קרי?ית[ -]שמונה', 'Kiryat Shmona'], ['קרי?ית[ -]אתא', 'Kiryat Ata'],
 ['מגדל העמק', 'Migdal HaEmek'], ['רמת[ -]השרון', 'Ramat HaSharon'], ['הוד[ -]השרון', 'Hod HaSharon'], ['אזור השרון', 'Sharon'],
 ['רמת[ -]גן', 'Ramat Gan'], ['פתח[ -]תקו?וה', 'Petah Tikva'], ['ראשון[ -]לציון', 'Rishon LeZion'], ['נס[ -]ציונה', 'Ness Ziona'],
 ['כפר[ -]סבא', 'Kfar Saba'], ['בית[ -]שמש', 'Beit Shemesh'], ['באר[ -]שבע', 'Beer Sheva'], ['באר[ -]יעקב', "Be'er Ya'akov"],
 ['קדימה[ -]צורן', 'Kadima-Tzoran'], ['אבן[ -]יהודה', 'Even Yehuda'], ['אור[ -]יהודה', 'Or Yehuda'], ['משגב עם', 'Misgav Am'],
 ['גוש דן', 'Gush Dan'], ['עמק חפר', 'Emek Hefer'], ['ראש[ -]העין', 'Rosh HaAyin'], ['זכרון יעקב', "Zichron Ya'akov"],
 ['חיפה', 'Haifa'], ['יקנעם', 'Yokneam'], ['כרמיאל', 'Karmiel'], ['נשר', 'Nesher'], ['קיסריה', 'Caesarea'], ['חולון', 'Holon'],
 ['רחובות', 'Rehovot'], ['יבנה', 'Yavne'], ['אשדוד', 'Ashdod'], ['אשקלון', 'Ashkelon'], ['מודיעין', 'Modiin'], ['לוד', 'Lod'],
 ['רמלה', 'Ramla'], ['הרצליה', 'Herzliya'], ['רעננה', "Ra'anana"], ['נתניה', 'Netanya'], ['חדרה', 'Hadera'], ['ירושלים', 'Jerusalem'],
 ['שדרות', 'Sderot'], ['דימונה', 'Dimona'], ['יהוד', 'Yehud'], ['משגב', 'Misgav'], ['נצרת', 'Nazareth'], ['עפולה', 'Afula'],
 ['טירת כרמל', 'Tirat Carmel'], ['נהריה', 'Nahariya'], ['עכו', 'Acre'], ['מעלות', "Ma'alot"], ['תפן', 'Tefen'], ['שוהם', 'Shoham'],
 ['גבעתיים', 'Givatayim'], ['בני[ -]ברק', 'Bnei Brak'], ['אילת', 'Eilat'], ['ערד', 'Arad'], ['עומר', 'Omer'],
 ['השרון', 'Sharon'], ['שרון', 'Sharon'], ['השפלה', 'Shfela'], ['מרכז', 'Center'], ['צפון', 'North'], ['דרום', 'South'], ['ישראל', 'Israel'],
].map(([he, en]) => [new RegExp(`(^|[^א-ת])${he}(?=$|[^א-ת])`, 'g'), en]);
export function englishLocation(location) {
 let s = String(location || '');
 if (!/[א-ת]/.test(s)) return s;
 for (const [re, en] of PHRASES) s = s.replace(re, en);
 for (const [re, en] of NAMES) s = s.replace(re, (m, pre) => pre + en);
 return s.replace(/\s+/g, ' ').trim();
}
