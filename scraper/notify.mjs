// Phone alerts through ntfy.sh (free app for iPhone and Android, no account).
// Each experience level has a topic, optionally narrowed to one field:
//   eejobil-entry          every new no-experience job
//   eejobil-entry-dv       new no-experience jobs in Design Verification
// Quiet hours 22:00-07:00 Israel time: jobs found at night are sent in the morning.
export const TOPIC_PREFIX = 'eejobil';
export const NOTIFY_GROUPS = ['student', 'entry', 'oneTwo', 'threePlus', 'all'];
export const slug = id => String(id).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20);
export function topicsFor(job) {
  const groups = [...new Set([...(job.g || []).filter(g => NOTIFY_GROUPS.includes(g)), 'all'])];
  const out = [];
  for (const g of groups) {
    out.push(`${TOPIC_PREFIX}-${g.toLowerCase()}`);
    for (const c of job.cat || []) out.push(`${TOPIC_PREFIX}-${g.toLowerCase()}-${slug(c)}`);
  }
  return out;
}
export function quietNow(now = Date.now()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23'}).format(now));
  return hour >= 22 || hour < 7;
}
const MAX_PER_TOPIC = 8;

export async function sendAlerts(jobs, companyName, {endpoint = 'https://ntfy.sh/', siteUrl = 'https://ee-job-il.github.io/'} = {}) {
  const byTopic = new Map();
  for (const j of jobs) for (const t of topicsFor(j)) (byTopic.get(t) || byTopic.set(t, []).get(t)).push(j);
  let sent = 0, failed = 0;
  for (const [topic, list] of byTopic) {
    const messages = list.length > MAX_PER_TOPIC
      ? [{title: `${list.length} משרות חדשות`, message: list.slice(0, 6).map(j => `• ${j.t} · ${companyName(j.c)}`).join('\n') + '\n…', click: siteUrl}]
      : list.map(j => ({title: `${companyName(j.c)}: ${j.t}`.slice(0, 200), message: [j.l, j.y || '', 'לחצו לפתיחת המשרה באתר החברה'].filter(Boolean).join(' · '), click: j.u}));
    for (const m of messages) {
      try {
        const r = await fetch(endpoint, {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: AbortSignal.timeout(15000),
          body: JSON.stringify({topic, title: m.title, message: m.message, click: m.click, tags: ['zap']})});
        r.ok ? sent++ : failed++;
        await r.body?.cancel();
      } catch { failed++; }
    }
  }
  return {sent, failed, topics: byTopic.size};
}
