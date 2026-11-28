// CCN Calendar · the two back ends behind one interface, call(op, payload):
//   CloudBackend  every operation goes to CCNCalendarKernel in the Wolfram Cloud (docs/api.md);
//   DeviceBackend calendars kept only in this browser, for use without an account.
// Plus the local store (IndexedDB) for the cache, the outbox of changes made offline, and device data.
// © Computational Classnotes · CC BY-NC-SA 4.0
import { isDate, isDateTime, localToMs, parseLocal, localString, dayNum, fromDayNum, isValidZone } from './recur.js';
import { toIcs } from './ics.js';

export const RELEASE = 'CAL 1.0a1';
export const KERNEL_URL = 'https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel';

// ---------------- IndexedDB: one key-value store ----------------
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('ccn-calendar', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
export const kv = {
  async get(k, dflt = null) { const d = await db(); return new Promise(r => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result === undefined ? dflt : q.result); q.onerror = () => r(dflt); }); },
  async set(k, v) { const d = await db(); return new Promise((r, j) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => r(v); t.onerror = () => j(t.error); }); },
  async del(k) { const d = await db(); return new Promise(r => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => r(); }); }
};

export class ApiError extends Error {
  constructor(code, message, status = 0, extra = {}) { super(message); this.code = code; this.status = status; Object.assign(this, extra); }
}

const b64 = s => { const bytes = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };

// ---------------- the cloud ----------------
export class CloudBackend {
  constructor(url = KERNEL_URL, token = '') { this.url = url; this.token = token; this.kind = 'cloud'; }
  async call(op, payload = {}) {
    const body = new URLSearchParams({ op, token: this.token || '', payload_b64: b64(JSON.stringify(payload)) });
    let res;
    try {
      res = await fetch(this.url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    } catch (e) { throw new ApiError('offline', 'The calendar service cannot be reached; changes are kept and sent when the connection returns.', 0); }
    let j;
    try { j = await res.json(); } catch { throw new ApiError('bad_answer', `The calendar service answered ${res.status} without JSON.`, res.status); }
    if (!j || j.ok !== true) {
      const err = (j && j.error) || { code: 'unknown', message: 'The calendar service refused the request.' };
      throw new ApiError(err.code, err.message, (j && j.status) || res.status, j && j.current ? { current: j.current } : {});
    }
    return j.data;
  }
}

// ---------------- this device only ----------------
const nowIso = () => new Date().toISOString().slice(0, 19) + 'Z';
const newId = p => p + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 20) : Math.random().toString(36).slice(2, 22));

/** Bring an event to the kernel's form (the same defaults as calNormEvent). */
export function normEvent(p, old, cal, uid) {
  const e = old ? { ...old } : {};
  const has = k => (k in p) || !old;
  if (has('title')) e.title = (String(p.title ?? '').slice(0, 300).trim()) || '(No title)';
  for (const [k, n] of [['description', 20000], ['location', 500], ['url', 2000]]) if (has(k)) e[k] = String(p[k] ?? '').slice(0, n);
  if (has('allDay')) e.allDay = !!p.allDay;
  if (has('timezone')) { const tz = p.timezone || cal.timezone; if (!isValidZone(tz)) throw new ApiError('bad_timezone', 'unknown time zone', 400); e.timezone = tz; }
  if (has('start')) e.start = p.start; if (has('end')) e.end = p.end;
  let st = e.start, en = e.end;
  if (e.allDay) {
    if (isDateTime(st)) st = st.slice(0, 10); if (isDateTime(en)) en = en.slice(0, 10);
    if (!isDate(st)) throw new ApiError('bad_time', "an all-day event's start is a date, YYYY-MM-DD", 400);
    const sd = (q => dayNum(q.y, q.m, q.d))(parseLocal(st));
    if (!isDate(en) || (q => dayNum(q.y, q.m, q.d))(parseLocal(en)) <= sd) { const q = fromDayNum(sd + 1); en = localString(q.y, q.m, q.d); }
  } else {
    if (isDate(st)) st += 'T09:00';
    if (!isDateTime(st)) throw new ApiError('bad_time', 'start is YYYY-MM-DDTHH:MM', 400);
    st = st.slice(0, 16);
    if (!isDateTime(en)) { const q = parseLocal(st); const t = new Date(Date.UTC(q.y, q.m - 1, q.d, q.h + 1, q.mi)); en = t.toISOString().slice(0, 16); } else en = en.slice(0, 16);
    if (localToMs(en, e.timezone) < localToMs(st, e.timezone)) throw new ApiError('bad_time', 'the event ends before it starts', 400);
  }
  e.start = st; e.end = en;
  if (has('rrule')) e.rrule = p.rrule && p.rrule.freq ? { interval: 1, byDay: [], byMonthDay: [], byMonth: [], count: null, until: null, ...p.rrule } : null;
  if (has('exdates')) e.exdates = (p.exdates || []).filter(x => isDate(x) || isDateTime(x)).slice(0, 1000);
  if (has('recurringEventId')) e.recurringEventId = p.recurringEventId || null;
  if (has('originalStart')) e.originalStart = p.originalStart || null;
  if (has('colour')) e.colour = /^#[0-9a-fA-F]{6}$/.test(p.colour || '') ? p.colour : '';
  if (has('status')) e.status = ['confirmed', 'tentative', 'cancelled'].includes(p.status) ? p.status : 'confirmed';
  if (has('visibility')) e.visibility = p.visibility === 'private' ? 'private' : 'default';
  if (has('busy')) e.busy = typeof p.busy === 'boolean' ? p.busy : !e.allDay;
  if (has('reminders')) e.reminders = [...new Set((p.reminders || []).filter(n => Number.isInteger(n) && n >= 0 && n <= 40320))].sort((a, b) => a - b).slice(0, 10);
  if (has('attendees')) e.attendees = (p.attendees || []).filter(a => a && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(a.email || '').trim()))
    .map(a => ({ email: a.email.trim().toLowerCase(), name: String(a.name || '').slice(0, 200), status: a.status || 'needsAction', optional: !!a.optional })).slice(0, 200);
  const now = nowIso();
  if (!old) { e.id = newId('ev'); e.created = now; e.createdBy = uid; e.rev = 0; }
  e.rev = (e.rev || 0) + 1; e.updated = now; e.updatedBy = uid;
  return e;
}

export class DeviceBackend {
  constructor() { this.kind = 'device'; }
  async load() {
    let d = await kv.get('device');
    if (!d) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const cal = { id: newId('cal'), name: 'Personal', colour: '#fa8f2b', description: '', timezone: tz, owner: 'device', teamId: null, teamRole: 'editor', archived: false, rev: 1, created: nowIso(), updated: nowIso(), events: {} };
      d = { user: { id: 'device', email: '', name: 'This device', timezone: tz, settings: {}, created: nowIso() }, calendars: { [cal.id]: cal } };
      await kv.set('device', d);
    }
    return d;
  }
  async save(d) { await kv.set('device', d); }
  meta(c) { const { events, ...m } = c; return { ...m, role: 'owner', eventCount: Object.keys(events).length }; }
  cal(d, id) { const c = d.calendars[id]; if (!c) throw new ApiError('not_found', 'no such calendar', 404); return c; }
  async call(op, p = {}) {
    const d = await this.load();
    const done = async v => { await this.save(d); return v; };
    switch (op) {
      case 'ping': return { kernel: 'device', release: RELEASE };
      case 'account.me': return { ...d.user, unread: 0, teams: [] };
      case 'account.update':
        if ('name' in p) d.user.name = String(p.name).slice(0, 200);
        if ('timezone' in p && isValidZone(p.timezone)) d.user.timezone = p.timezone;
        if ('settings' in p) d.user.settings = p.settings;
        return done(d.user);
      case 'account.export': return { user: d.user, exported: nowIso(), release: RELEASE, calendars: Object.values(d.calendars) };
      case 'calendar.list': return Object.values(d.calendars).filter(c => p.includeArchived || !c.archived).map(c => this.meta(c));
      case 'calendar.create': {
        if (!String(p.name || '').trim()) throw new ApiError('bad_field', 'the calendar needs a name', 400);
        const c = { id: newId('cal'), name: String(p.name).slice(0, 200), colour: p.colour || '#2b7bfa', description: String(p.description || ''), timezone: isValidZone(p.timezone) ? p.timezone : d.user.timezone,
          owner: 'device', teamId: null, teamRole: 'editor', archived: false, rev: 1, created: nowIso(), updated: nowIso(), events: {} };
        d.calendars[c.id] = c; return done(this.meta(c));
      }
      case 'calendar.update': case 'calendar.archive': {
        const c = this.cal(d, p.calendarId);
        for (const k of ['name', 'colour', 'description', 'timezone']) if (k in p) c[k] = p[k];
        if (op === 'calendar.archive') c.archived = p.archived !== false;
        c.rev++; c.updated = nowIso(); return done(this.meta(c));
      }
      case 'event.list': {
        const ids = p.calendarIds || Object.keys(d.calendars), out = {};
        for (const id of ids) { const c = d.calendars[id]; if (c) out[id] = { rev: c.rev, role: 'owner', events: Object.values(c.events), deleted: [] }; }
        return { calendars: out, invited: [], time: nowIso() };
      }
      case 'event.get': { const c = this.cal(d, p.calendarId); const e = c.events[p.eventId]; if (!e) throw new ApiError('not_found', 'no such event', 404); return e; }
      case 'event.create': { const c = this.cal(d, p.calendarId); const e = normEvent(p.event || {}, null, c, 'device'); c.events[e.id] = e; c.rev++; return done(e); }
      case 'event.update': {
        const c = this.cal(d, p.calendarId), old = c.events[p.eventId];
        if (!old) throw new ApiError('not_found', 'no such event', 404);
        const e = normEvent(p.event || {}, old, c, 'device'); c.events[e.id] = e; c.rev++; return done(e);
      }
      case 'event.delete': {
        const c = this.cal(d, p.calendarId); if (!c.events[p.eventId]) throw new ApiError('not_found', 'no such event', 404);
        const gone = [p.eventId, ...Object.values(c.events).filter(e => e.recurringEventId === p.eventId).map(e => e.id)];
        for (const g of gone) delete c.events[g]; c.rev++; return done({ deleted: gone });
      }
      case 'event.move': {
        const c = this.cal(d, p.calendarId), t = this.cal(d, p.toCalendarId), e = c.events[p.eventId];
        if (!e) throw new ApiError('not_found', 'no such event', 404);
        for (const x of Object.values(c.events)) if (x.id === e.id || x.recurringEventId === e.id) { delete c.events[x.id]; t.events[x.id] = x; }
        return done(e);
      }
      case 'event.search': {
        const q = String(p.q || '').toLowerCase(); const res = [];
        for (const c of Object.values(d.calendars)) if (!c.archived) for (const e of Object.values(c.events))
          if (`${e.title} ${e.description} ${e.location}`.toLowerCase().includes(q)) res.push({ ...e, calendarId: c.id });
        return res.sort((a, b) => b.start.localeCompare(a.start)).slice(0, 200);
      }
      case 'event.import': {
        const c = this.cal(d, p.calendarId); let n = 0, skipped = 0; const map = {};
        const evs = [...(p.events || [])].sort((a, b) => (a.recurringUid ? 1 : 0) - (b.recurringUid ? 1 : 0));
        for (const ev of evs) {
          try {
            const { recurringEventId, ...rest } = ev; const e = normEvent(rest, null, c, 'device');
            if (ev.uid && !ev.recurringUid) map[ev.uid] = e.id;
            if (ev.recurringUid) e.recurringEventId = map[ev.recurringUid] || null;
            c.events[e.id] = e; n++;
          } catch { skipped++; }
        }
        c.rev++; return done({ imported: n, skipped });
      }
      case 'ics.export': { const c = this.cal(d, p.calendarId); return { filename: c.name.replace(/\W+/g, '-') + '.ics', ics: toIcs(c, Object.values(c.events), RELEASE) }; }
      case 'inbox.list': case 'team.list': return [];
      default: throw new ApiError('not_on_device', 'This needs an account: teams, sharing, invitations and free/busy live in the cloud.', 400);
    }
  }
}
