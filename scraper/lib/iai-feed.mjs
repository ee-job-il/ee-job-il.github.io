// IAI publishes the current version of its JSON feed on its own careers
// page. Follow only that declaration, never synthesize a cache-busting URL.
export const iaiBoard='https://jobs.iai.co.il/jobs/';
export function iaiFeedURL(html){
 const m=html.match(/\b(?:const|let|var)\s+_jobsFile\s*=\s*("(?:[^"\\]|\\.)*")\s*;/);
 if(!m)throw Error('לא נמצא קישור רשמי לקובץ המשרות בעמוד התעשייה האווירית');
 const u=new URL(JSON.parse(m[1]),iaiBoard);
 if(u.origin!==new URL(iaiBoard).origin||u.username||u.password||u.hash||
    u.pathname!=='/wp-content/themes/tyco-wp/assets/json/jobs.json')throw Error('כתובת קובץ המשרות אינה תואמת למקור הרשמי');
 return u.href;
}
