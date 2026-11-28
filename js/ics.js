// CCN Calendar · iCalendar (RFC 5545): reading .ics files, and writing them for calendars kept on this device
// (calendars kept in the cloud are written by the kernel, op ics.export).
// © Computational Classnotes · CC BY-NC-SA 4.0
import { isValidZone, msToLocal, localString, WEEKDAY_CODES } from './recur.js';

const unescape = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

function unfold(text) {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n').filter(l => l.length);
}

function parseLine(line) {
  // NAME;PARAM=VALUE;PARAM="VALUE":value
  let i = 0, inQ = false;
  for (; i < line.length; i++) { const c = line[i]; if (c === '"') inQ = !inQ; else if (c === ':' && !inQ) break; }
  const head = line.slice(0, i), value = line.slice(i + 1);
  const [name, ...ps] = head.split(';');
  const params = {};
  for (const p of ps) { const j = p.indexOf('='); if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, ''); }
  return { name: name.toUpperCase(), params, value };
}

// a DTSTART-like value to {local, allDay, tz}
function readTime(prop, defaultTz) {
  const v = prop.value.trim();
  if (prop.params.VALUE === 'DATE' || /^\d{8}$/.test(v)) return { local: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`, allDay: true, tz: defaultTz };
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  if (m[7]) { // UTC: shown in the importer's zone
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    return { local: msToLocal(ms, defaultTz), allDay: false, tz: defaultTz };
  }
  let tz = prop.params.TZID || defaultTz;
  tz = tz.replace(/^\/+/, '');
  if (!isValidZone(tz)) tz = WINDOWS_ZONES[tz] || defaultTz;
  return { local: localString(+m[1], +m[2], +m[3], +m[4], +m[5]), allDay: false, tz };
}

function readRule(v) {
  const r = {}; for (const kv of v.split(';')) { const [k, x] = kv.split('='); if (k) r[k.toUpperCase()] = x; }
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.FREQ)) return null;
  const out = { freq: r.FREQ, interval: r.INTERVAL ? Math.min(999, Math.max(1, parseInt(r.INTERVAL, 10) || 1)) : 1 };
  if (r.BYDAY) out.byDay = r.BYDAY.split(',').filter(c => /^(-?[1-5])?(MO|TU|WE|TH|FR|SA|SU)$/.test(c));
  if (r.BYMONTHDAY) out.byMonthDay = r.BYMONTHDAY.split(',').map(Number).filter(n => n && Math.abs(n) <= 31);
  if (r.BYMONTH) out.byMonth = r.BYMONTH.split(',').map(Number).filter(n => n >= 1 && n <= 12);
  if (r.COUNT) out.count = Math.min(1000, parseInt(r.COUNT, 10));
  if (r.UNTIL) out.until = `${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}`;
  return out;
}

/** Read an .ics text into events in CCN Calendar's form (with uid, and recurringUid for changed occurrences). */
export function parseIcs(text, defaultTz) {
  const lines = unfold(text), events = [];
  let cur = null, depth = 0;
  for (const raw of lines) {
    const p = parseLine(raw);
    if (p.name === 'BEGIN' && p.value.toUpperCase() === 'VEVENT') { cur = { props: [] }; depth = 0; continue; }
    if (!cur) continue;
    if (p.name === 'BEGIN') { depth++; continue; }          // VALARM and the like
    if (p.name === 'END' && depth > 0) { depth--; continue; }
    if (p.name === 'END' && p.value.toUpperCase() === 'VEVENT') { events.push(cur.props); cur = null; continue; }
    if (depth === 0) cur.props.push(p);
  }
  const out = [];
  for (const props of events) {
    const get = n => props.find(p => p.name === n);
    const ds = get('DTSTART'); if (!ds) continue;
    const st = readTime(ds, defaultTz); if (!st) continue;
    let en = get('DTEND') ? readTime(get('DTEND'), st.tz) : null;
    const ev = { uid: (get('UID') || {}).value, title: unescape((get('SUMMARY') || { value: '' }).value).slice(0, 300) || '(No title)',
      description: unescape((get('DESCRIPTION') || { value: '' }).value).slice(0, 20000),
      location: unescape((get('LOCATION') || { value: '' }).value).slice(0, 500),
      allDay: st.allDay, start: st.local, timezone: st.tz };
    if (!en && get('DURATION')) {
      const m = get('DURATION').value.match(/P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?/);
      if (m) {
        const secs = ((+m[1] || 0) * 7 * 86400) + ((+m[2] || 0) * 86400) + ((+m[3] || 0) * 3600) + ((+m[4] || 0) * 60) + (+m[5] || 0);
        const base = Date.UTC(...st.local.split(/[-T:]/).map((x, i) => i === 1 ? +x - 1 : +x));
        const t = new Date(base + secs * 1000);
        en = { local: st.allDay ? t.toISOString().slice(0, 10) : t.toISOString().slice(0, 16) };
      }
    }
    if (en) ev.end = en.local;
    const rr = get('RRULE'); if (rr) { const r = readRule(rr.value); if (r) ev.rrule = r; }
    const exd = props.filter(p => p.name === 'EXDATE');
    if (exd.length) ev.exdates = exd.flatMap(p => p.value.split(',').map(v => readTime({ value: v, params: p.params }, st.tz)).filter(Boolean).map(t => st.allDay ? t.local.slice(0, 10) : t.local));
    const rid = get('RECURRENCE-ID');
    if (rid) { const t = readTime(rid, st.tz); if (t) { ev.originalStart = st.allDay ? t.local.slice(0, 10) : t.local; ev.recurringUid = ev.uid; ev.uid = ev.uid + '#' + ev.originalStart; } }
    const status = (get('STATUS') || {}).value; if (status) ev.status = ({ CONFIRMED: 'confirmed', TENTATIVE: 'tentative', CANCELLED: 'cancelled' })[status.toUpperCase()] || 'confirmed';
    const tr = (get('TRANSP') || {}).value; ev.busy = tr ? tr.toUpperCase() !== 'TRANSPARENT' : !st.allDay;
    const cls = (get('CLASS') || {}).value; if (cls && cls.toUpperCase() !== 'PUBLIC') ev.visibility = 'private';
    const url = get('URL'); if (url) ev.url = url.value.slice(0, 2000);
    const att = props.filter(p => p.name === 'ATTENDEE').map(p => ({ email: p.value.replace(/^mailto:/i, '').toLowerCase(), name: p.params.CN || '',
      status: ({ ACCEPTED: 'accepted', DECLINED: 'declined', TENTATIVE: 'tentative' })[(p.params.PARTSTAT || '').toUpperCase()] || 'needsAction' })).filter(a => a.email.includes('@'));
    if (att.length) ev.attendees = att.slice(0, 200);
    out.push(ev);
  }
  return out;
}

// ---- writing ----
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const enc = new TextEncoder(); const out = []; let cur = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 74) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n');
}
const t = (s, allDay) => allDay ? s.slice(0, 10).replace(/-/g, '') : s.slice(0, 16).replace(/[-:]/g, '') + '00';
function ruleText(r) {
  const p = ['FREQ=' + r.freq];
  if (r.interval > 1) p.push('INTERVAL=' + r.interval);
  if (r.byDay && r.byDay.length) p.push('BYDAY=' + r.byDay.join(','));
  if (r.byMonthDay && r.byMonthDay.length) p.push('BYMONTHDAY=' + r.byMonthDay.join(','));
  if (r.byMonth && r.byMonth.length) p.push('BYMONTH=' + r.byMonth.join(','));
  if (r.count) p.push('COUNT=' + r.count);
  if (r.until) p.push('UNTIL=' + r.until.replace(/-/g, '') + 'T235959Z');
  return p.join(';');
}

/** Write a calendar and its events as iCalendar text. */
export function toIcs(cal, events, release) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//Computational Classnotes//CCN Calendar ${release}//EN`, 'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:' + esc(cal.name), 'X-WR-TIMEZONE:' + (cal.timezone || 'UTC')];
  const sorted = [...events].sort((a, b) => (a.recurringEventId ? 1 : 0) - (b.recurringEventId ? 1 : 0));
  for (const e of sorted) {
    const dt = (k, s) => e.allDay ? `${k};VALUE=DATE:${t(s, true)}` : `${k};TZID=${e.timezone}:${t(s, false)}`;
    L.push('BEGIN:VEVENT', `UID:${e.recurringEventId || e.id}@ccn-calendar`, 'DTSTAMP:' + (e.updated || new Date().toISOString()).slice(0, 19).replace(/[-:]/g, '') + 'Z',
      dt('DTSTART', e.start), dt('DTEND', e.end), 'SUMMARY:' + esc(e.title || ''));
    if (e.description) L.push('DESCRIPTION:' + esc(e.description));
    if (e.location) L.push('LOCATION:' + esc(e.location));
    if (e.rrule) L.push('RRULE:' + ruleText(e.rrule));
    for (const x of e.exdates || []) L.push(dt('EXDATE', x));
    if (e.recurringEventId && e.originalStart) L.push(dt('RECURRENCE-ID', e.originalStart));
    L.push('STATUS:' + (e.status || 'confirmed').toUpperCase(), 'TRANSP:' + (e.busy ? 'OPAQUE' : 'TRANSPARENT'));
    if (e.visibility === 'private') L.push('CLASS:PRIVATE');
    for (const a of e.attendees || []) L.push(`ATTENDEE;CN=${esc(a.name || a.email)};PARTSTAT=${({ accepted: 'ACCEPTED', declined: 'DECLINED', tentative: 'TENTATIVE' })[a.status] || 'NEEDS-ACTION'}:mailto:${a.email}`);
    for (const m of e.reminders || []) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title || 'Reminder'), `TRIGGER:-PT${m}M`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

// The commonest Windows zone names (Outlook writes them) and their IANA equivalents.
const WINDOWS_ZONES = {
  'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest', 'Central European Standard Time': 'Europe/Warsaw',
  'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev', 'GTB Standard Time': 'Europe/Bucharest',
  'Russian Standard Time': 'Europe/Moscow', 'Turkey Standard Time': 'Europe/Istanbul', 'Israel Standard Time': 'Asia/Jerusalem',
  'Arab Standard Time': 'Asia/Riyadh', 'Arabian Standard Time': 'Asia/Dubai', 'Iran Standard Time': 'Asia/Tehran', 'India Standard Time': 'Asia/Kolkata',
  'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul', 'Singapore Standard Time': 'Asia/Singapore',
  'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland', 'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles',
  'Atlantic Standard Time': 'America/Halifax', 'SA Pacific Standard Time': 'America/Bogota', 'E. South America Standard Time': 'America/Sao_Paulo',
  'South Africa Standard Time': 'Africa/Johannesburg', 'Egypt Standard Time': 'Africa/Cairo', 'UTC': 'UTC'
};
export { WEEKDAY_CODES };
