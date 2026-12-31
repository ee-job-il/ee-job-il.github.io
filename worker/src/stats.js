// Usage numbers for the site's admin page. Each browser has a random number of its own (site/count.js), and
// every table is keyed by it, so a device that visits many times, or opens a job twice, is counted once.
// Kept in one Durable Object: its database handles simultaneous visits correctly, unlike KV.
const DAY = 86400000, KEEP_DAYS = 400, NEW_PER_HOUR = 100, OPENS_PER_DAY = 200;
const REASONS = ['closed', 'link', 'level', 'field', 'location', 'unrelated'], FLAGS_PER_DAY = 20, FLAGS_PER_HOUR = 40, FLAGS_KEPT = 3000, FLAG_DAYS = 30;
export const LEVELS = ['student', 'entry', 'oneTwo', 'threePlus', 'all'];
const VISITOR_LEVELS = ['student', 'entry', 'oneTwo', 'threePlus', 'unspecified', 'unknown', 'blocked'];
const KINDS = ['app', 'phone', 'computer'];
const SOURCES = ['shared-job', 'shared-site', 'google', 'linkedin', 'facebook', 'whatsapp', 'telegram', 'other', 'direct'];
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp\/|python|curl|wget/i;
// Networks of cloud and hosting companies, where automatic browsers run: Amazon, Google, Microsoft, Meta, Oracle, DigitalOcean, OVH, Hetzner,
// Linode, Vultr, Scaleway, Contabo, Leaseweb, Alibaba, Tencent, Huawei. Not Cloudflare, Akamai or Fastly: iPhones with Private Relay come through them.
const CLOUDS = new Set([16509, 14618, 15169, 396982, 8075, 32934, 31898, 14061, 16276, 24940, 63949, 20473, 12876, 51167, 60781, 45102, 37963, 45090, 132203, 136907]);
const ID = /^[0-9a-f-]{36}$/, JOB = /^[a-z0-9_.-]{1,60}:[^\s<>]{1,200}$/i;
const one = (list, value, other) => list.includes(value) ? value : other;
// The date in Israel, as YYYY-MM-DD.
export const israelDay = t => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit'}).format(t);
const daysBefore = (day, n) => new Date(Date.parse(day) - n * DAY).toISOString().slice(0, 10);

export class Stats {
  constructor(state) {
    this.sql = state.storage.sql;
    this.newBy = new Map(); // new devices per address in the current hour; in memory only, never stored
    for (const table of [
      'devices (id TEXT PRIMARY KEY, first TEXT, last TEXT, kind TEXT, source TEXT, level TEXT)',
      'visits (day TEXT, id TEXT, PRIMARY KEY (day, id))',
      'opens (id TEXT, job TEXT, day TEXT, PRIMARY KEY (id, job))',
      'flags (job TEXT, reason TEXT, id TEXT, at TEXT, PRIMARY KEY (job, reason, id))', // visitors' reports that something is wrong with a job
    ]) this.sql.exec(`CREATE TABLE IF NOT EXISTS ${table} WITHOUT ROWID`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS tries (at INTEGER)');
    // Added on 28.12.2026. A device without a country was counted before visitors had to touch the page, so it may be a robot:
    // it stays out of the numbers until it comes back and passes that check.
    for (const column of ['country', 'seen']) try { this.sql.exec(`ALTER TABLE devices ADD COLUMN ${column} TEXT`); } catch {} // already there
  }
  rows(query, ...values) { return this.sql.exec(query, ...values).toArray(); }
  number(query, ...values) { return this.rows(query, ...values)[0].n; }
  async fetch(request) {
    const {action, ...data} = await request.json();
    return Response.json(this[{visit: 'visit', open: 'open', report: 'report', flag: 'flag', flags: 'flags', forget: 'forget', tryPin: 'tryPin', pinOk: 'pinOk', pinReset: 'pinReset'}[action]](data, Date.now()) ?? {ok: true});
  }
  visit({v, level, kind, source, ip, country}, now) {
    const day = israelDay(now), known = this.rows('SELECT last, level, country FROM devices WHERE id = ?', v)[0];
    const newLevel = one(VISITOR_LEVELS, level, null);
    if (!known) {
      // A flood of made-up visitors from one address stops here. Generous, because a campus shares one address.
      const hour = Math.floor(now / 3600000);
      if (this.hour !== hour) { this.hour = hour; this.newBy.clear(); }
      const n = (this.newBy.get(ip) || 0) + 1;
      this.newBy.set(ip, n);
      if (n > NEW_PER_HOUR) return {ok: false};
      this.sql.exec('INSERT INTO devices (id, first, last, kind, source, level, country, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', v, day, day, one(KINDS, kind, 'computer'), one(SOURCES, source, 'other'), newLevel, country || '??', new Date(now).toISOString());
    } else if (known.last !== day || !known.country || (newLevel && newLevel !== known.level)) {
      this.sql.exec('UPDATE devices SET last = ?, kind = ?, level = ?, country = ?, seen = ? WHERE id = ?', day, one(KINDS, kind, 'computer'), newLevel || known.level, country || '??', new Date(now).toISOString(), v);
    }
    if (known?.last !== day) this.sql.exec('INSERT OR IGNORE INTO visits VALUES (?, ?)', day, v);
    if (this.cleaned !== day) {
      this.cleaned = day;
      const old = daysBefore(day, KEEP_DAYS);
      this.sql.exec('DELETE FROM visits WHERE day < ?', old);
      this.sql.exec('DELETE FROM opens WHERE day < ?', old);
      this.sql.exec('DELETE FROM devices WHERE last < ?', old);
    }
  }
  open({v, job}, now) {
    const day = israelDay(now);
    if (!this.rows('SELECT id FROM devices WHERE id = ?', v).length) return {ok: false};
    if (this.number('SELECT COUNT(*) n FROM opens WHERE id = ? AND day = ?', v, day) >= OPENS_PER_DAY) return {ok: false};
    this.sql.exec('INSERT OR IGNORE INTO opens VALUES (?, ?, ?)', v, job, day);
  }
  // Limited per device, per address and in total, so made-up reports can't flood the daily check.
  flag({v, job, reason, ip}, now) {
    const hour = Math.floor(now / 3600000), at = new Date(now).toISOString();
    if (this.flagHour !== hour) { this.flagHour = hour; this.flagsBy = new Map(); }
    const n = (this.flagsBy.get(ip) || 0) + 1;
    this.flagsBy.set(ip, n);
    this.sql.exec('DELETE FROM flags WHERE at < ?', new Date(now - FLAG_DAYS * DAY).toISOString());
    if (n > FLAGS_PER_HOUR || this.number('SELECT COUNT(*) n FROM flags') >= FLAGS_KEPT
      || this.number('SELECT COUNT(*) n FROM flags WHERE id = ? AND at > ?', v, new Date(now - DAY).toISOString()) >= FLAGS_PER_DAY) return {ok: false};
    this.sql.exec('INSERT OR REPLACE INTO flags (job, reason, id, at) VALUES (?, ?, ?, ?)', job, reason, v, at);
  }
  // For the scan: how many devices reported each thing, without the devices themselves.
  flags(_, now) {
    return {until: new Date(now).toISOString(), reports: this.rows('SELECT job, reason, COUNT(*) n, MAX(at) last FROM flags GROUP BY job, reason ORDER BY last DESC')};
  }
  // A device that turns out to be the admin's own is taken out of the numbers.
  forget({v}) { for (const table of ['devices', 'visits', 'opens']) this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, v); }
  // Every guess is written down before the code is checked, so guesses sent all at once are limited too.
  tryPin(_, now) {
    this.sql.exec('DELETE FROM tries WHERE at < ?', now - 3600000);
    if (this.number('SELECT COUNT(*) n FROM tries') >= 5) return {ok: false};
    this.sql.exec('INSERT INTO tries VALUES (?)', now);
  }
  pinReset() { this.sql.exec('DELETE FROM tries'); }
  pinOk() { this.sql.exec('DELETE FROM tries WHERE rowid = (SELECT MAX(rowid) FROM tries)'); }
  report(_, now) {
    const today = israelDay(now), week = daysBefore(today, 6), month = daysBefore(today, 29);
    const checked = 'id IN (SELECT id FROM devices WHERE country IS NOT NULL)';
    const people = from => this.number(`SELECT COUNT(DISTINCT id) n FROM visits WHERE day >= ? AND ${checked}`, from);
    const split = column => Object.fromEntries(this.rows(`SELECT ${column} k, COUNT(*) n FROM devices WHERE last >= ? AND country IS NOT NULL GROUP BY ${column}`, month).map(r => [r.k ?? 'none', r.n]));
    const perDay = new Map(this.rows(`SELECT day, COUNT(*) n FROM visits WHERE day >= ? AND ${checked} GROUP BY day`, month).map(r => [r.day, r.n]));
    const since = this.rows(`SELECT MIN(day) d FROM visits WHERE ${checked}`)[0].d;
    return {
      since, today: perDay.get(today) || 0, week: people(week), month: people(month), total: this.number('SELECT COUNT(*) n FROM devices WHERE country IS NOT NULL'),
      unchecked: this.number('SELECT COUNT(*) n FROM devices WHERE country IS NULL'),
      // The latest devices one by one, without their numbers, so the admin can see what the totals are made of.
      recent: this.rows('SELECT last, seen, kind, source, level, country, (SELECT COUNT(*) FROM visits WHERE id = devices.id) days, (SELECT COUNT(*) FROM opens WHERE id = devices.id) opened FROM devices ORDER BY last DESC, seen DESC LIMIT 40'),
      returning: this.number(`SELECT COUNT(*) n FROM (SELECT id FROM visits WHERE day >= ? AND ${checked} GROUP BY id HAVING COUNT(*) > 1)`, month),
      openers: this.number(`SELECT COUNT(DISTINCT id) n FROM opens WHERE day >= ? AND ${checked}`, month),
      // Days before the counting began are left out: they are unknown, not zero.
      daily: Array.from({length: 30}, (_, i) => daysBefore(today, 29 - i)).filter(d => since && d >= since).map(day => ({day, n: perDay.get(day) || 0})),
      levels: split('level'), kinds: split('kind'), sources: split('source'),
      jobs: this.rows(`SELECT job, COUNT(*) n FROM opens WHERE day >= ? AND ${checked} GROUP BY job ORDER BY n DESC, job LIMIT 40`, month),
      companies: this.rows(`SELECT substr(job, 1, instr(job, ':') - 1) company, COUNT(DISTINCT id) n FROM opens WHERE day >= ? AND ${checked} GROUP BY company ORDER BY n DESC, company LIMIT 40`, month),
    };
  }
}

// How many devices get alerts, by what each one chose. The admin's devices are counted apart.
export function alertNumbers(subs) {
  const all = Object.values(subs), devices = all.filter(s => !s.admin && s.groups?.length);
  const tally = (key, ids) => Object.fromEntries(ids.map(id => [id, devices.filter(s => (s[key] || []).includes(id)).length]));
  return {
    total: devices.length, admins: all.filter(s => s.admin).length, several: devices.filter(s => s.groups.length > 1).length,
    levels: tally('groups', LEVELS), allFields: devices.filter(s => !s.cats?.length).length,
    fields: tally('cats', [...new Set(devices.flatMap(s => s.cats || []))]),
  };
}

export const flaggedJobs = env => ask(env, 'flags');
const ask = async (env, action, data = {}) => (await env.STATS.get(env.STATS.idFromName('site')).fetch('https://stats/', {method: 'POST', body: JSON.stringify({action, ...data})})).json();

// Returns [body, status] for the routes here, or null for any other address.
export async function statsRoute(path, request, env, {origin, sha256, allSubs}) {
  if (request.method !== 'POST' || !['/visit', '/open', '/report', '/stats', '/pin'].includes(path)) return null;
  const body = await request.json(), v = ID.test(body.v) ? body.v : null;
  if (path === '/report') {
    if (request.headers.get('Origin') !== origin || BOT.test(request.headers.get('User-Agent') || 'bot') || CLOUDS.has(request.cf?.asn)) return [{ok: false}, 200];
    if (!v || typeof body.job !== 'string' || !JOB.test(body.job) || !REASONS.includes(body.reason)) return [{error: 'bad request'}, 400];
    return [await ask(env, 'flag', {v, job: body.job, reason: body.reason, ip: await sha256('ip:' + (request.headers.get('CF-Connecting-IP') || ''))}), 200];
  }
  if (path === '/visit' || path === '/open') {
    if (request.headers.get('Origin') !== origin || BOT.test(request.headers.get('User-Agent') || 'bot')) return [{ok: false}, 200];
    if (!v || (path === '/open' && !JOB.test(body.job))) return [{error: 'bad request'}, 400];
    if (path === '/open') return [await ask(env, 'open', {v, job: body.job}), 200];
    if (body.human !== true || CLOUDS.has(request.cf?.asn)) return [{ok: false}, 200];
    const ip = await sha256('ip:' + (request.headers.get('CF-Connecting-IP') || ''));
    return [await ask(env, 'visit', {v, level: body.level, kind: body.kind, source: body.source, ip, country: request.cf?.country}), 200];
  }
  const tokens = JSON.parse(await env.SUBS.get('adminTokens') || '[]');
  const signedIn = typeof body.adminToken === 'string' && tokens.includes(await sha256('tok:' + body.adminToken));
  // A new admin code, set only from a device that is already signed in. The old code is not needed, and other signed-in devices stay signed in.
  if (path === '/pin') {
    if (!signedIn) return [{error: 'unauthorized'}, 401];
    if (typeof body.newPin !== 'string' || !/^\d{6,20}$/.test(body.newPin)) return [{error: 'bad pin'}, 400];
    await env.SUBS.put('adminPin', await sha256('pin:' + body.newPin));
    await Promise.all([env.SUBS.delete('pinFails'), ask(env, 'pinReset')]); // guesses at the old code no longer lock the new one
    return [{ok: true}, 200];
  }
  let adminToken;
  if (body.adminPin) {
    if ((Number(await env.SUBS.get('pinFails')) || 0) >= 5 || !(await ask(env, 'tryPin')).ok) return [{error: 'locked'}, 429];
    const stored = await env.SUBS.get('adminPin');
    if (!stored || stored !== await sha256('pin:' + body.adminPin)) return [{error: 'wrong pin'}, 403];
    await ask(env, 'pinOk');
    adminToken = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
    await env.SUBS.put('adminTokens', JSON.stringify([await sha256('tok:' + adminToken), ...tokens].slice(0, 10)));
  } else if (!signedIn) return [{error: 'unauthorized'}, 401];
  if (v) await ask(env, 'forget', {v});
  const [report, subs, flags] = await Promise.all([ask(env, 'report'), allSubs(env), ask(env, 'flags')]);
  return [{...report, alerts: alertNumbers(subs), flags: flags.reports, ...(adminToken ? {adminToken} : {})}, 200];
}
