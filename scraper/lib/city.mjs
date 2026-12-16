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
