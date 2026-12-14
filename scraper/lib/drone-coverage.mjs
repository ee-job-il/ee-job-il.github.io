// Sources without a public vacancy board remain visible as pending, never as jobs.
export const droneSources = [
 ['exodigo','Exodigo','https://www.comeet.com/jobs/exodigo/89.005','חישה, RF ומערכות מיפוי'],
 ['airwayz','Airwayz','https://www.airwayz.co/','שליטה ובקרה במרחב האווירי'],
 ['flightops','FlightOps','https://www.flightops.io/about/#careers','אוטונומיה ושליטה בציי רחפנים'],
 ['cando','Cando Drones','https://cando.co.il/eg-cando/contact-us/','מערכי רחפנים אוטונומיים'],
 ['propeller','Propeller Drones','https://propeller-drones.com/career/','רחפנים וניסויי טיסה'],
 ['flytech','FlyTech IL','https://www.flytechil.com/','פתרונות אוויריים ומיפוי'],
 ['ofekair','אופק צילומי אוויר','https://ofek-air.com/קריירה/','מיפוי וחישה אווירית'],
 ['growings','GroWings Robotx','https://growings.com/about','רובוטיקה ואוטונומיה חקלאית']
].map(([id,name,url,sector])=>({id,name,url,sector,type:'discover',color:'#377b83',industries:['drones','autonomy']}));

export const restoredDroneSources = new Set(['bluebird','sightec','tevel']);
// Only these two previous failures were our parser/connector, not an
// employer throttle. Permit one verification of the repaired parser.
export function repairedBoardRevision(id,state={}){
 const revision='hebrew-board-2026-11-18';
 if(state.collectorRevision===revision||state.retryAt||
   /403|401|429|captcha|בדיקת דפדפן|retry.after/i.test(state.message||''))return null;
 if(id==='propeller'&&state.state==='pending'&&state.failureKind==='connection')return revision;
 if(id==='ofekair'&&state.state==='error'&&state.message?.includes('לא נמצא מידע מובנה לאימות'))return revision;
 return null;
}
export const droneConnections = {
 bluebird:{kind:'html',url:'https://bluebird-uav.com/career/',cardSelector:'h2 a[href*="/career/"]',linkPattern:'/career/[^/]+/$',contentSelector:'main',contentAll:true,nextPageSelector:'a.next',pagePathPattern:'/career/page/',completeListing:true,
 // The official employer page supplies only its Israeli site, not a job-specific city.
 verifiedLocation:'ישראל - כתובת החברה בעמק חפר; מיקום המשרה לא צוין בנפרד'},
 sightec:{kind:'html',url:'https://sightec.com/career/',cardSelector:'a[href*="/career/"]',linkPattern:'/career/[^/]+/$',contentSelector:'.entry-content',locationPattern:'(Ramat Gan, Israel)',verifiedLocation:'רמת גן, ישראל',completeListing:true}
};
