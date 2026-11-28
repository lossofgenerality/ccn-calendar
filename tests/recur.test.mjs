// Tests of js/recur.js, the same cases as the kernel's tests (node tests/recur.test.mjs)
// © Computational Classnotes · CC BY-NC-SA 4.0
import { occurrences, expandAll, zonedToMs, zoned, describeRule } from '../js/recur.js';
let fails = 0, n = 0;
const eq = (name, a, b) => { n++; const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', name, JSON.stringify(a), '!=', JSON.stringify(b)); } };
const keys = (e, f = 0, t = 4102444800000) => occurrences(e, f, t).map(o => o.key);
const su = { start: '2026-11-30T09:00', end: '2026-11-30T09:15', timezone: 'Europe/Dublin', rrule: { freq: 'WEEKLY', byDay: ['MO', 'WE', 'FR'], count: 6 } };
eq('weekly MO WE FR count 6', keys(su), ['2026-11-30T09:00', '2026-12-02T09:00', '2026-12-04T09:00', '2026-12-07T09:00', '2026-12-09T09:00', '2026-12-11T09:00']);
eq('duration', occurrences(su, 0, 4102444800000).every(o => o.end - o.start === 900000), true);
const mon = { start: '2026-01-27T10:00', end: '2026-01-27T11:00', timezone: 'Europe/Dublin', rrule: { freq: 'MONTHLY', byDay: ['-1TU'], count: 4 } };
eq('monthly last Tuesday', keys(mon), ['2026-01-27T10:00', '2026-02-24T10:00', '2026-03-31T10:00', '2026-04-28T10:00']);
const o = occurrences(mon, 0, 4102444800000); eq('DST', o[2].start - o[1].start, 35 * 86400000 - 3600000);
eq('yearly 29 Feb', keys({ allDay: true, start: '2024-02-29', end: '2024-03-01', timezone: 'UTC', rrule: { freq: 'YEARLY', count: 3 } }), ['2024-02-29', '2028-02-29', '2032-02-29']);
eq('monthly 31st, exdate, until', keys({ allDay: true, start: '2026-01-31', end: '2026-02-01', timezone: 'UTC', exdates: ['2026-03-31'], rrule: { freq: 'MONTHLY', until: '2026-05-31' } }), ['2026-01-31', '2026-05-31']);
eq('daily interval 2 window', keys({ start: '2026-11-01T08:00', end: '2026-11-01T08:30', timezone: 'UTC', rrule: { freq: 'DAILY', interval: 2 } }, Date.UTC(2026, 10, 5), Date.UTC(2026, 10, 10)), ['2026-11-05T08:00', '2026-11-07T08:00', '2026-11-09T08:00']);
eq('zonedToMs Tokyo', zonedToMs(2026, 12, 2, 9, 0, 0, 'Asia/Tokyo'), Date.UTC(2026, 11, 2, 0, 0));
eq('zonedToMs Dublin summer', zonedToMs(2026, 7, 1, 12, 0, 0, 'Europe/Dublin'), Date.UTC(2026, 6, 1, 11, 0));
eq('zoned NY', zoned(Date.UTC(2026, 0, 1, 5, 0), 'America/New_York').h, 0);
const ex = expandAll([{ id: 'm', calendarId: 'c', ...su }, { id: 'x', calendarId: 'c', recurringEventId: 'm', originalStart: '2026-12-02T09:00', start: '2026-12-02T11:00', end: '2026-12-02T11:15', timezone: 'Europe/Dublin' }], 0, 4102444800000);
eq('override replaces its occurrence', ex.map(i => i.key), ['2026-11-30T09:00', '2026-12-02T11:00', '2026-12-04T09:00', '2026-12-07T09:00', '2026-12-09T09:00', '2026-12-11T09:00']);
eq('describe', describeRule({ freq: 'WEEKLY', interval: 1, byDay: ['MO', 'TU', 'WE', 'TH', 'FR'] }, '2026-11-30'), 'Every week on weekdays');
console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
