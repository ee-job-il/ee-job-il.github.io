import {PUSH_URL} from './push-config.js';
// "Something is wrong with this job": one tap on a fixed reason, no free text, so nothing personal can be sent.
// Reports are claims only. Once a day each one is checked against the company's own ad (see README).
export const REASONS = {closed: 'המשרה כבר נסגרה', link: 'הקישור לא עובד', level: 'רמת הניסיון לא נכונה', field: 'התחום לא נכון', location: 'המיקום לא נכון', unrelated: 'לא קשורה להנדסת חשמל'};
const sent = new Set(); // reported since the page opened, so the thanks stay when the list is drawn again
// A random number, so that one device reporting twice counts once.
let device;
function deviceId() {
  try { device ||= localStorage.getItem('reporter'); } catch {}
  device ||= crypto.randomUUID();
  try { localStorage.setItem('reporter', device); } catch {}
  return device;
}
export function setupReport(box, job) {
  const thanks = () => { const p = document.createElement('p'); p.textContent = '✓ תודה! נבדוק מול המודעה של החברה ונתקן.'; box.replaceChildren(p); };
  if (sent.has(job)) return thanks();
  const ask = document.createElement('button'), choices = document.createElement('div'), note = document.createElement('p');
  ask.type = 'button'; ask.className = 'report-ask'; ask.textContent = 'משהו לא נכון במשרה?'; ask.setAttribute('aria-expanded', 'false');
  choices.className = 'report-choices'; choices.hidden = true; note.hidden = true;
  box.setAttribute('aria-live', 'polite');
  ask.addEventListener('click', () => { choices.hidden = !choices.hidden; ask.setAttribute('aria-expanded', String(!choices.hidden)); });
  for (const [reason, label] of Object.entries(REASONS)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.reason = reason;
    b.addEventListener('click', async () => {
      const buttons = choices.querySelectorAll('button');
      for (const x of buttons) x.disabled = true;
      try {
        const r = await fetch(PUSH_URL + '/report', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({v: deviceId(), job, reason})});
        if (!r.ok || !(await r.json()).ok) throw new Error('not saved');
        sent.add(job); thanks();
      } catch {
        for (const x of buttons) x.disabled = false;
        note.hidden = false; note.textContent = 'הדיווח לא נשלח. נסו שוב בעוד דקה.';
      }
    });
    choices.append(b);
  }
  box.replaceChildren(ask, choices, note);
}
