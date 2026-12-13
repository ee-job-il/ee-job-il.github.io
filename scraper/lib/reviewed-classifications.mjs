import reviews from '../data/classification-review.json' with {type:'json'};
// A reviewed decision expires when the employer changes the job text.
export function reviewFingerprint(job){const text=[job.title,job.requirements,job.description].map(x=>String(x||'').replace(/\s+/g,' ').trim()).join('|');let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
export function reviewedClassification(job,result){const review=reviews[job.id];if(!review||review.fingerprint!==reviewFingerprint(job))return result;return {...result,...review.decision,classificationVersion:'2026-10-23.review-1',classificationReviewedAt:review.reviewedAt,classificationReviewSource:'individual_employer_text_review'};}
