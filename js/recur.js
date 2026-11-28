// CCN Calendar · time zones and recurrence
// The same rules as the kernel's calRuleDays and calOccurrences (kernel/ff_ccncalendarkernel.nb),
// so that the page and the kernel agree on every occurrence.
// © Computational Classnotes · CC BY-NC-SA 4.0

const fmtCache = new Map();
function partsFormatter(tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** The wall-clock parts of an instant (ms) in a zone: {y, m, d, h, mi, s, wd} (wd 0 = Monday). */
export function zoned(ms, tz) {
  const o = {};
  for (const p of partsFormatter(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  const wdMap = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: wdMap[o.weekday] };
}

function offsetMs(ms, tz) {
  const z = zoned(ms, tz);
  return Date.UTC(z.y, z.m - 1, z.d, z.h, z.mi, z.s) - Math.floor(ms / 1000) * 1000;
}

/** The instant (ms) of a wall-clock time in a zone. */
export function zonedToMs(y, m, d, h = 0, mi = 0, s = 0, tz = 'UTC') {
  const guess = Date.UTC(y, m - 1, d, h, mi, s);
  const o1 = offsetMs(guess, tz);
  let t = guess - o1;
  const o2 = offsetMs(t, tz);
  if (o2 !== o1) t = guess - o2;
  return t;
}

export function isValidZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

// ---- local strings "YYYY-MM-DD" and "YYYY-MM-DDTHH:MM" ----
export const pad2 = n => String(n).padStart(2, '0');
export function parseLocal(str) {
  const n = str.split(/[-T:]/).map(Number);
  return { y: n[0], m: n[1], d: n[2], h: n[3] || 0, mi: n[4] || 0, s: n[5] || 0 };
}
export function localString(y, m, d, h, mi) {
  const date = `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
  return h === undefined || h === null ? date : `${date}T${pad2(h)}:${pad2(mi)}`;
}
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isDateTime = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s);
export function localToMs(str, tz) { const p = parseLocal(str); return zonedToMs(p.y, p.m, p.d, p.h, p.mi, p.s, tz); }
export function msToLocal(ms, tz, dateOnly = false) {
  const z = zoned(ms, tz);
  return dateOnly ? localString(z.y, z.m, z.d) : localString(z.y, z.m, z.d, z.h, z.mi);
}

// ---- day numbers (days since 1970-01-01, in no zone) ----
export const dayNum = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
export function fromDayNum(n) { const t = new Date(n * 86400000); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
export const weekday = n => ((n % 7) + 7 + 3) % 7; // 0 = Monday; 1970-01-01 was a Thursday
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const WEEKDAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function nthWeekdays(y, m, code) {
  const wd = WEEKDAY_CODES.indexOf(code.slice(-2));
  if (wd < 0) return [];
  const ord = code.slice(0, -2);
  const first = dayNum(y, m, 1), dim = daysInMonth(y, m), all = [];
  for (let n = first; n < first + dim; n++) if (weekday(n) === wd) all.push(n);
  if (ord === '') return all;
  const o = parseInt(ord, 10);
  if (!Number.isInteger(o) || Math.abs(o) < 1 || Math.abs(o) > all.length) return [];
  return [all[o > 0 ? o - 1 : all.length + o]];
}

const MAX_OCCURRENCES = 2000;

/** The local start days (day numbers) of a series: its own start, then each later day of the rule. */
export function ruleDays(ev, lastDay) {
  const sp = parseLocal(ev.start), startDay = dayNum(sp.y, sp.m, sp.d), r = ev.rrule;
  if (!r) return [startDay];
  const interval = Math.max(1, r.interval || 1);
  const count = Number.isInteger(r.count) ? r.count : Infinity;
  const untilDay = isDate(r.until) ? (p => dayNum(p.y, p.m, p.d))(parseLocal(r.until)) : Infinity;
  const byDay = r.byDay || [], byMD = r.byMonthDay || [], byMonth = r.byMonth || [];
  const out = [startDay];
  let done = false;
  const uniqSort = a => [...new Set(a)].sort((x, y) => x - y);
  const monthDays = (y, m, list) => {
    const dim = daysInMonth(y, m);
    return list.map(d => (d < 0 ? dim + 1 + d : d)).filter(d => d >= 1 && d <= dim).map(d => dayNum(y, m, d));
  };
  for (let k = 0; !done && k < 20000; k++) {
    let cands;
    switch (r.freq) {
      case 'DAILY': cands = [startDay + k * interval]; break;
      case 'WEEKLY': {
        const wds = byDay.length ? uniqSort(byDay.map(c => WEEKDAY_CODES.indexOf(c.slice(-2))).filter(i => i >= 0)) : [weekday(startDay)];
        const base = startDay - weekday(startDay) + 7 * interval * k;
        cands = wds.map(w => base + w); break;
      }
      case 'MONTHLY': {
        const ym = sp.y * 12 + (sp.m - 1) + k * interval, y = Math.floor(ym / 12), m = (ym % 12) + 1;
        cands = uniqSort(byDay.length ? byDay.flatMap(c => nthWeekdays(y, m, c)) : monthDays(y, m, byMD.length ? byMD : [sp.d]));
        break;
      }
      case 'YEARLY': {
        const y = sp.y + k * interval;
        cands = uniqSort((byMonth.length ? byMonth : [sp.m]).flatMap(mm => monthDays(y, mm, byMD.length ? byMD : [sp.d])));
        break;
      }
      default: cands = []; done = true;
    }
    for (const c of cands) {
      if (c > startDay) {
        if (c > lastDay || c > untilDay || out.length >= count || out.length >= MAX_OCCURRENCES) { done = true; break; }
        out.push(c);
      }
    }
    if (cands.length && Math.min(...cands) > Math.min(lastDay, untilDay)) done = true;
  }
  return out;
}

/** Occurrences of an event within [fromMs, toMs): [{start, end, key}] (ms; key is the local start string). */
export function occurrences(ev, fromMs, toMs, skip = []) {
  const tz = ev.timezone || 'UTC', allDay = !!ev.allDay;
  const sp = parseLocal(ev.start), ep = parseLocal(ev.end || ev.start);
  const durDays = dayNum(ep.y, ep.m, ep.d) - dayNum(sp.y, sp.m, sp.d);
  const durMs = localToMs(ev.end || ev.start, tz) - localToMs(ev.start, tz);
  const lastDay = Math.floor(toMs / 86400000) + 2;
  const ex = new Set(ev.exdates || []), sk = new Set(skip);
  const res = [];
  for (const d of ruleDays(ev, lastDay)) {
    const p = fromDayNum(d);
    const key = allDay ? localString(p.y, p.m, p.d) : localString(p.y, p.m, p.d, sp.h, sp.mi);
    if (ex.has(key) || sk.has(key) || ex.has(key.slice(0, 10))) continue;
    const s = allDay ? zonedToMs(p.y, p.m, p.d, 0, 0, 0, tz) : zonedToMs(p.y, p.m, p.d, sp.h, sp.mi, sp.s, tz);
    let e;
    if (allDay) { const q = fromDayNum(d + durDays); e = zonedToMs(q.y, q.m, q.d, 0, 0, 0, tz); } else e = s + durMs;
    if (e > fromMs && s < toMs) res.push({ start: s, end: e, key });
  }
  return res;
}

/**
 * Expand many events (each carrying calendarId) into display instances within a range,
 * leaving out the occurrences that a changed occurrence (recurringEventId + originalStart) replaces.
 */
export function expandAll(events, fromMs, toMs) {
  const overrides = new Map();
  for (const e of events) if (e.recurringEventId && e.originalStart) {
    const k = e.calendarId + '|' + e.recurringEventId;
    if (!overrides.has(k)) overrides.set(k, []);
    overrides.get(k).push(e.originalStart);
  }
  const out = [];
  for (const e of events) {
    if (e.status === 'cancelled' && e.recurringEventId) continue;
    const skip = e.rrule ? (overrides.get(e.calendarId + '|' + e.id) || []) : [];
    for (const o of occurrences(e, fromMs, toMs, skip)) out.push({ ev: e, start: o.start, end: o.end, key: o.key, recurring: !!e.rrule });
  }
  out.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  return out;
}

/** A short description of a rule, in English. */
export function describeRule(r, startStr) {
  if (!r) return 'Does not repeat';
  const names = { MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday', FR: 'Friday', SA: 'Saturday', SU: 'Sunday' };
  const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.freq];
  let s = r.interval > 1 ? `Every ${r.interval} ${unit}s` : `Every ${unit}`;
  if (r.freq === 'DAILY' && r.interval === 1) s = 'Daily';
  if (r.freq === 'WEEKLY' && r.byDay && r.byDay.length) {
    const d = r.byDay.map(c => names[c.slice(-2)]);
    if (r.byDay.length === 5 && ['MO', 'TU', 'WE', 'TH', 'FR'].every(c => r.byDay.includes(c))) s += ' on weekdays';
    else s += ' on ' + d.join(', ');
  }
  if (r.freq === 'MONTHLY' && r.byDay && r.byDay.length) {
    const ord = { '1': 'first', '2': 'second', '3': 'third', '4': 'fourth', '5': 'fifth', '-1': 'last' };
    s += ' on the ' + r.byDay.map(c => `${ord[c.slice(0, -2)] || ''} ${names[c.slice(-2)]}`.trim()).join(', ');
  } else if (r.freq === 'MONTHLY') {
    const d = (r.byMonthDay && r.byMonthDay.length) ? r.byMonthDay : [parseLocal(startStr).d];
    s += ' on day ' + d.join(', ');
  }
  if (r.count) s += `, ${r.count} times`;
  if (r.until) s += `, until ${r.until}`;
  return s;
}
