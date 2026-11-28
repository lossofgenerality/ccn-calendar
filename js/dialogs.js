// CCN Calendar · dialogs: events (and the three ways of changing a repeating one), calendars, sharing,
// teams, the inbox, finding a time, settings, importing, searching, and reminders
// © Computational Classnotes · CC BY-NC-SA 4.0
import { S, tz, todayStr, fmt, whenText, call, change, sync, calById, canEdit, colourOf, addDays, dayStartMs, instancesIn, saveSettings, go,
  signOut, render, RELEASE, APP_BUILD, APP_UPDATED, DEFAULT_SETTINGS } from './app.js';
import { kv, KERNEL_URL } from './api.js';
import { parseLocal, localString, msToLocal, localToMs, describeRule, zoned, WEEKDAY_CODES, isValidZone, dayNum, fromDayNum } from './recur.js';
import { parseIcs } from './ics.js';
import { esc, $, $$, modal, toast, confirmBox, scopeBox, popMenu, download, colourPicker, linkify } from './ui.js';

const ZONES = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : ['UTC', 'Europe/Dublin', 'Europe/London', 'America/New_York', 'Asia/Tokyo']);
const zoneOptions = sel => (ZONES.includes(sel) ? ZONES : [sel, ...ZONES]).map(z => `<option ${z === sel ? 'selected' : ''}>${esc(z)}</option>`).join('');
const REMINDER_CHOICES = [[0, 'At the start'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before'], [2880, '2 days before'], [10080, '1 week before']];
const remText = m => (REMINDER_CHOICES.find(r => r[0] === m) || [m, `${m} minutes before`])[1];

// ---------------- wall-clock arithmetic on local strings ----------------
function addMinutesLocal(str, min) { const p = parseLocal(str); return new Date(Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) + min * 60000).toISOString().slice(0, 16); }
const minutesBetween = (a, b) => { const p = parseLocal(a), q = parseLocal(b); return (Date.UTC(q.y, q.m - 1, q.d, q.h, q.mi) - Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi)) / 60000; };
const firstEditable = () => S.calendars.find(c => !c.archived && canEdit(c) && !S.settings.hidden[c.id]) || S.calendars.find(c => !c.archived && canEdit(c));

// ---------------- creating ----------------
export function newEvent(o = {}) {
  const cal = firstEditable();
  if (!cal) return toast('You have no calendar you may add events to. Create one first.');
  const z = tz();
  let start, end, allDay = !!o.allDay;
  if (o.startMs) { start = msToLocal(o.startMs, z); end = msToLocal(o.endMs || o.startMs + S.settings.defaultDuration * 60000, z); }
  else if (allDay) { start = o.start || todayStr(); end = addDays(start, 1); }
  else {
    const base = o.start || S.date || todayStr();
    const zn = zoned(Date.now(), z);
    const h = base === todayStr() ? Math.min(23, zn.h + 1) : S.settings.workStart;
    start = `${base}T${String(h).padStart(2, '0')}:00`; end = addMinutesLocal(start, S.settings.defaultDuration);
  }
  editor({ title: o.title || '', start, end, allDay, timezone: z, rrule: null, reminders: S.settings.defaultReminder >= 0 ? [S.settings.defaultReminder] : [], attendees: o.attendees || [], busy: !allDay,
    visibility: 'default', status: 'confirmed', description: '', location: '', colour: '' }, { calendarId: cal.id, isNew: true });
}

// ---------------- the event editor ----------------
function ruleFromForm(f, start) {
  const freq = f.freq.value; if (!freq) return null;
  const r = { freq, interval: Math.max(1, Math.min(999, parseInt(f.interval.value, 10) || 1)), byDay: [], byMonthDay: [], byMonth: [], count: null, until: null };
  if (freq === 'WEEKLY') r.byDay = $$('input[name=wd]:checked', f).map(i => i.value);
  if (freq === 'MONTHLY' && f.monthMode.value === 'nth') {
    const p = parseLocal(start), n = Math.ceil(p.d / 7), last = p.d + 7 > new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
    const wd = WEEKDAY_CODES[(new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7];
    r.byDay = [(f.monthMode.dataset.last === '1' && last ? '-1' : String(n)) + wd];
  }
  if (f.ends.value === 'until' && f.until.value) r.until = f.until.value;
  if (f.ends.value === 'count') r.count = Math.max(1, Math.min(1000, parseInt(f.count.value, 10) || 1));
  return r;
}

function editor(ev, ctx) {
  const cals = S.calendars.filter(c => !c.archived && canEdit(c));
  const p = parseLocal(ev.start), wdIdx = (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7;
  const r = ev.rrule || {};
  const nth = Math.ceil(p.d / 7), isLast = p.d + 7 > new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
  const ordName = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth' };
  const dt = s => ev.allDay ? s.slice(0, 10) : s;
  const body = `<form class="editor stack" id="edForm">
    <input name="title" class="big-input" placeholder="Title" value="${esc(ev.title)}" maxlength="300" aria-label="Title" autofocus>
    <div class="row wrap">
      <label class="check"><input type="checkbox" name="allDay" ${ev.allDay ? 'checked' : ''}> All day</label>
      <label class="grow">Time zone <select name="timezone">${zoneOptions(ev.timezone)}</select></label>
    </div>
    <div class="row wrap">
      <label>Starts <input name="start" type="${ev.allDay ? 'date' : 'datetime-local'}" value="${dt(ev.start)}" required></label>
      <label>Ends <input name="end" type="${ev.allDay ? 'date' : 'datetime-local'}" value="${ev.allDay ? addDays(ev.end, -1) : ev.end}" required></label>
    </div>
    <fieldset class="repeat"><legend>Repeat</legend>
      <div class="row wrap">
        <select name="freq" aria-label="Repeats"><option value="">Does not repeat</option>${[['DAILY', 'Daily'], ['WEEKLY', 'Weekly'], ['MONTHLY', 'Monthly'], ['YEARLY', 'Yearly']].map(([v, l]) => `<option value="${v}" ${r.freq === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="rp">every <input name="interval" type="number" min="1" max="999" value="${r.interval || 1}" style="width:4.5em"> <span id="unit"></span></label>
      </div>
      <div class="rp weekly wdays" role="group" aria-label="On days">${WEEKDAY_CODES.map((c, i) => `<label class="wd"><input type="checkbox" name="wd" value="${c}" ${(r.byDay && r.byDay.length ? r.byDay.includes(c) : i === wdIdx) ? 'checked' : ''}><span>${fmt.weekdayShort(i).slice(0, 2)}</span></label>`).join('')}</div>
      <div class="rp monthly"><select name="monthMode" data-last="${isLast && nth >= 4 ? 1 : 0}"><option value="day">on day ${p.d}</option><option value="nth" ${r.byDay && r.byDay.length && r.freq === 'MONTHLY' ? 'selected' : ''}>on the ${isLast && nth >= 4 ? 'last' : ordName[nth]} ${fmt.weekdayShort(wdIdx)}</option></select></div>
      <div class="rp row wrap">Ends <select name="ends"><option value="never">never</option><option value="until" ${r.until ? 'selected' : ''}>on</option><option value="count" ${r.count ? 'selected' : ''}>after</option></select>
        <input name="until" type="date" value="${r.until || ''}"><span class="cnt"><input name="count" type="number" min="1" max="1000" value="${r.count || 10}" style="width:5em"> times</span></div>
      <p class="small muted" id="ruleText"></p>
    </fieldset>
    <label>Calendar <select name="calendarId" ${ctx.isNew || !ctx.scope || ctx.scope === 'all' ? '' : 'disabled'}>${cals.map(c => `<option value="${c.id}" ${c.id === ctx.calendarId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>Location <input name="location" value="${esc(ev.location)}" maxlength="500"></label>
    <label>Description <textarea name="description" rows="3" maxlength="20000">${esc(ev.description)}</textarea></label>
    ${S.mode === 'cloud' ? `<label>Guests (email addresses, separated by commas) <textarea name="attendees" rows="2">${esc((ev.attendees || []).map(a => a.email).join(', '))}</textarea></label>
      ${(ev.attendees || []).length ? `<ul class="guests">${ev.attendees.map(a => `<li><span class="rsvp ${a.status}">${statusText(a.status)}</span> ${esc(a.name || a.email)}</li>`).join('')}</ul>` : ''}
      <button type="button" class="btn link left" id="findBtn">Find a time with the guests</button>` : ''}
    <div class="stack"><span>Reminders</span><div id="rems" class="chips"></div>
      <select id="addRem" aria-label="Add a reminder"><option value="">Add a reminder…</option>${REMINDER_CHOICES.map(([m, l]) => `<option value="${m}">${l}</option>`).join('')}</select></div>
    <div class="row wrap">
      <label>Show as <select name="busy"><option value="1" ${ev.busy ? 'selected' : ''}>Busy</option><option value="0" ${ev.busy ? '' : 'selected'}>Free</option></select></label>
      <label>Visibility <select name="visibility"><option value="default">Calendar default</option><option value="private" ${ev.visibility === 'private' ? 'selected' : ''}>Private</option></select></label>
      <label>Status <select name="status">${['confirmed', 'tentative', 'cancelled'].map(s => `<option ${ev.status === s ? 'selected' : ''} value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></label>
    </div>
    <div class="stack"><span>Colour <button type="button" class="btn link" id="noColour">use the calendar's</button></span>${colourPicker('colour', ev.colour)}</div>
    <p class="error" id="edErr" role="alert"></p>
    <div class="row end"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Save</button></div>
  </form>`;
  modal(ctx.isNew ? 'New event' : 'Edit event', body, (root, close) => {
    const f = $('#edForm', root);
    let rems = [...(ev.reminders || [])];
    const drawRems = () => { $('#rems', root).innerHTML = rems.map(m => `<span class="chip-x">${remText(m)} <button type="button" data-rm="${m}" aria-label="Remove">✕</button></span>`).join('') || '<span class="muted small">None</span>'; };
    drawRems();
    $('#addRem', root).onchange = e => { const m = parseInt(e.target.value, 10); if (Number.isInteger(m) && !rems.includes(m)) rems = [...rems, m].sort((a, b) => a - b); e.target.value = ''; drawRems(); };
    $('#rems', root).onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { rems = rems.filter(m => m !== +b.dataset.rm); drawRems(); } };
    $('#noColour', root).onclick = () => $$('input[name=colour]', root).forEach(i => i.checked = false);
    const refresh = () => {
      const freq = f.freq.value;
      $$('.rp', root).forEach(el => el.hidden = !freq);
      $('.weekly', root).hidden = freq !== 'WEEKLY'; $('.monthly', root).hidden = freq !== 'MONTHLY';
      $('#unit', root).textContent = ({ DAILY: 'days', WEEKLY: 'weeks', MONTHLY: 'months', YEARLY: 'years' })[freq] || '';
      f.until.hidden = f.ends.value !== 'until'; $('.cnt', root).hidden = f.ends.value !== 'count';
      $('#ruleText', root).textContent = freq ? describeRule(ruleFromForm(f, f.start.value || ev.start), f.start.value || ev.start) : '';
      $('#ruleText', root).hidden = !freq;
    };
    f.addEventListener('change', refresh); f.addEventListener('input', e => { if (['interval', 'count'].includes(e.target.name)) refresh(); });
    refresh();
    // keep the length when the start moves
    let lastStart = f.start.value;
    f.start.addEventListener('change', () => {
      if (!f.start.value || !f.end.value) return;
      if (f.allDay.checked) { const n = dayNum(...Object.values(parseLocal(f.end.value)).slice(0, 3)) - dayNum(...Object.values(parseLocal(lastStart)).slice(0, 3)); f.end.value = addDays(f.start.value, Math.max(0, n)); }
      else f.end.value = addMinutesLocal(f.start.value, minutesBetween(lastStart, f.end.value));
      lastStart = f.start.value;
    });
    f.allDay.onchange = () => {
      const s = f.start.value, e = f.end.value;
      if (f.allDay.checked) { f.start.type = f.end.type = 'date'; f.start.value = s.slice(0, 10); f.end.value = e.slice(0, 10); f.busy.value = '0'; }
      else { f.start.type = f.end.type = 'datetime-local'; f.start.value = s.slice(0, 10) + `T${String(S.settings.workStart).padStart(2, '0')}:00`; f.end.value = addMinutesLocal(f.start.value, S.settings.defaultDuration); f.busy.value = '1'; }
      lastStart = f.start.value; refresh();
    };
    const fb = $('#findBtn', root); if (fb) fb.onclick = () => findTimeDialog(emails(f.attendees.value), f.start.value.slice(0, 10), Math.max(15, minutesBetween(f.start.value, f.end.value) || 60));
    f.onsubmit = async e => {
      e.preventDefault();
      const allDay = f.allDay.checked;
      const out = {
        title: f.title.value, allDay, timezone: f.timezone.value,
        start: allDay ? f.start.value : f.start.value.slice(0, 16), end: allDay ? addDays(f.end.value, 1) : f.end.value.slice(0, 16),
        rrule: ruleFromForm(f, f.start.value), location: f.location.value, description: f.description.value, reminders: rems,
        busy: f.busy.value === '1', visibility: f.visibility.value, status: f.status.value,
        colour: ($('input[name=colour]:checked', root) || { value: '' }).value
      };
      if (f.attendees) {
        const old = new Map((ev.attendees || []).map(a => [a.email, a]));
        out.attendees = emails(f.attendees.value).map(em => old.get(em) || { email: em, status: 'needsAction' });
      }
      if (!allDay && localToMs(out.end, out.timezone) < localToMs(out.start, out.timezone)) { $('#edErr', root).textContent = 'The event ends before it starts.'; return; }
      try { await ctx.save(out, f.calendarId.value); close(); }
      catch (ex) { $('#edErr', root).textContent = ex.message; }
    };
  }, { wide: true });
  if (!ctx.save) ctx.save = async (out, calId) => { await change('event.create', { calendarId: calId, event: out }); toast('Event saved.'); };
}
const emails = s => [...new Set(String(s || '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)))];
const statusText = s => ({ accepted: 'Going', declined: 'Not going', tentative: 'Maybe', needsAction: 'Awaiting' })[s] || s;

// ---------------- changing a repeating event ----------------
function master(inst) {
  const e = inst.ev;
  if (e.recurringEventId) { const m = (S.events[e.calendarId] || []).find(x => x.id === e.recurringEventId); return m ? { ...m, calendarId: e.calendarId } : null; }
  return e;
}
const strip = e => { const { calendarId, invited, calendarName, id, created, createdBy, updated, updatedBy, rev, ...rest } = e; return rest; };

/** Apply new fields to one occurrence, to it and the following ones, or to all. */
async function applyToInstance(inst, fields, scope, toCal) {
  const e = inst.ev, cal = e.calendarId;
  if (!inst.recurring && !e.recurringEventId) {
    await change('event.update', { calendarId: cal, eventId: e.id, baseRev: e.rev, event: fields });
    if (toCal && toCal !== cal) await change('event.move', { calendarId: cal, eventId: e.id, toCalendarId: toCal });
    return;
  }
  const m = master(inst);
  if (scope === 'this') {
    if (e.recurringEventId) return change('event.update', { calendarId: cal, eventId: e.id, baseRev: e.rev, event: { ...fields, rrule: null } });
    return change('event.create', { calendarId: cal, event: { ...strip(e), ...fields, rrule: null, exdates: [], recurringEventId: e.id, originalStart: inst.key } });
  }
  if (!m) return toast('The series of this occurrence was not found.');
  const occStart = e.recurringEventId ? e.originalStart : inst.key;
  if (scope === 'following' && occStart.slice(0, 10) > m.start.slice(0, 10)) {
    const before = addDays(occStart.slice(0, 10), -1);
    const rule = m.rrule;
    await change('event.update', { calendarId: cal, eventId: m.id, baseRev: m.rev, event: { rrule: { ...rule, until: before, count: null } } });
    const rest = { ...strip(m), ...fields, exdates: (m.exdates || []).filter(x => x >= occStart), rrule: fields.rrule === undefined ? { ...rule, count: null } : fields.rrule };
    return change('event.create', { calendarId: toCal || cal, event: rest });
  }
  // all: move the series by as much as this occurrence moved
  const out = { ...fields };
  if (fields.start) {
    if (m.allDay || fields.allDay) {
      const dd = Math.round(minutesBetween(occStart.slice(0, 10) + 'T00:00', fields.start.slice(0, 10) + 'T00:00') / 1440);
      out.start = addDays(m.start.slice(0, 10), dd); out.end = addDays(out.start, Math.max(1, Math.round(minutesBetween(fields.start.slice(0, 10) + 'T00:00', fields.end.slice(0, 10) + 'T00:00') / 1440)));
      if (!fields.allDay) { out.start = fields.start.length > 10 ? out.start + fields.start.slice(10) : out.start; }
    } else {
      out.start = addMinutesLocal(m.start, minutesBetween(occStart, fields.start));
      out.end = addMinutesLocal(out.start, minutesBetween(fields.start, fields.end));
    }
  }
  await change('event.update', { calendarId: cal, eventId: m.id, baseRev: m.rev, event: out });
  if (toCal && toCal !== cal) await change('event.move', { calendarId: cal, eventId: m.id, toCalendarId: toCal });
}

export async function moveInstance(inst, s, e) {
  const z = inst.ev.timezone || tz();
  const fields = inst.ev.allDay ? { start: msToLocal(s, z, true), end: msToLocal(e, z, true) } : { start: msToLocal(s, z), end: msToLocal(e, z) };
  let scope = 'all';
  if (inst.recurring || inst.ev.recurringEventId) { scope = await scopeBox('Move'); if (!scope) return render(); }
  try { await applyToInstance(inst, fields, scope); } catch { }
}

async function deleteInstance(inst) {
  const e = inst.ev, cal = e.calendarId;
  if (!inst.recurring && !e.recurringEventId) {
    if (!(await confirmBox('Delete event', `Delete “${e.title}”?`, 'Delete', true))) return;
    const keep = strip(e);
    await change('event.delete', { calendarId: cal, eventId: e.id }, () => { S.events[cal] = (S.events[cal] || []).filter(x => x.id !== e.id); });
    toast('Event deleted.', { label: 'Undo', run: () => change('event.create', { calendarId: cal, event: keep }) });
    return;
  }
  const scope = await scopeBox('Delete'); if (!scope) return;
  const m = master(inst);
  const occ = e.recurringEventId ? e.originalStart : inst.key;
  if (scope === 'this') {
    if (e.recurringEventId) await change('event.delete', { calendarId: cal, eventId: e.id });
    if (m) await change('event.update', { calendarId: cal, eventId: m.id, baseRev: m.rev, event: { exdates: [...(m.exdates || []), occ] } });
  } else if (scope === 'following' && m && occ.slice(0, 10) > m.start.slice(0, 10)) {
    await change('event.update', { calendarId: cal, eventId: m.id, baseRev: m.rev, event: { rrule: { ...m.rrule, until: addDays(occ.slice(0, 10), -1), count: null } } });
  } else if (m) await change('event.delete', { calendarId: cal, eventId: m.id });
  toast('Deleted.');
}

async function editInstance(inst) {
  const e = inst.ev;
  let scope = 'all';
  if (inst.recurring || e.recurringEventId) { scope = await scopeBox('Edit'); if (!scope) return; }
  const m = scope === 'all' ? (master(inst) || e) : e;
  const z = e.timezone || tz();
  const base = { ...m, start: e.allDay ? msToLocal(inst.start, z, true) : msToLocal(inst.start, z), end: e.allDay ? msToLocal(inst.end, z, true) : msToLocal(inst.end, z), rrule: scope === 'this' ? null : m.rrule };
  editor(base, { calendarId: e.calendarId, scope, save: async (out, calId) => {
    const fields = { ...out };
    if (scope === 'this') delete fields.rrule;
    await applyToInstance(inst, fields, scope, calId);
    toast('Event saved.');
  } });
}

// ---------------- showing an event ----------------
export function showEvent(inst, anchor) {
  if (!inst) return;
  const e = inst.ev, cal = calById(e.calendarId), editable = !e.invited && canEdit(cal) && !e.private;
  const me = S.user && S.user.email, mine = (e.attendees || []).find(a => a.email === me);
  const series = e.recurringEventId ? master(inst) : e;
  const body = `<div class="details" style="--c:${colourOf(e)}">
    <h3 class="dt-title"><span class="dot"></span>${esc(e.title)}</h3>
    <p>${esc(whenText(inst))}${(e.timezone && e.timezone !== tz() && !e.allDay) ? `<br><span class="muted small">${esc(e.timezone)}: ${new Intl.DateTimeFormat(S.settings.locale, { timeStyle: 'short', timeZone: e.timezone }).format(inst.start)}</span>` : ''}</p>
    ${series && series.rrule ? `<p class="muted">↻ ${esc(describeRule(series.rrule, series.start))}</p>` : ''}
    ${e.location ? `<p>📍 ${linkify(e.location)}</p>` : ''}
    ${e.description ? `<div class="desc">${linkify(e.description)}</div>` : ''}
    <p class="muted small">${esc(cal ? cal.name : (e.calendarName || 'Invitation'))}${e.status !== 'confirmed' ? ' · ' + esc(e.status) : ''}${e.visibility === 'private' ? ' · private' : ''}${e.busy ? ' · busy' : ' · free'}</p>
    ${(e.reminders || []).length ? `<p class="small">🔔 ${e.reminders.map(remText).join(', ')}</p>` : ''}
    ${(e.attendees || []).length ? `<ul class="guests">${e.attendees.map(a => `<li><span class="rsvp ${a.status}">${statusText(a.status)}</span> ${esc(a.name || a.email)}</li>`).join('')}</ul>` : ''}
    ${mine ? `<div class="row wrap rsvp-row"><span>Going?</span>${['accepted', 'tentative', 'declined'].map(s => `<button class="btn ${mine.status === s ? 'primary' : ''}" data-rsvp="${s}">${statusText(s)}</button>`).join('')}</div>` : ''}
    <div class="row end wrap">
      <button class="btn" data-ics>Export</button>
      ${editable ? `<button class="btn" data-dup>Duplicate</button><button class="btn danger" data-del>Delete</button><button class="btn primary" data-edit>Edit</button>` : ''}
    </div></div>`;
  modal(e.private ? 'Busy' : 'Event', body, (root, close) => {
    root.querySelectorAll('[data-rsvp]').forEach(b => b.onclick = async () => { close(); try { await change('event.respond', { calendarId: e.calendarId, eventId: e.recurringEventId || e.id, status: b.dataset.rsvp }); toast('Answer sent.'); } catch { } });
    const q = s => root.querySelector(s);
    if (q('[data-edit]')) q('[data-edit]').onclick = () => { close(); editInstance(inst); };
    if (q('[data-del]')) q('[data-del]').onclick = () => { close(); deleteInstance(inst); };
    if (q('[data-dup]')) q('[data-dup]').onclick = () => { close(); editor({ ...strip(e), title: e.title + ' (copy)', recurringEventId: null, originalStart: null }, { calendarId: e.calendarId, isNew: true }); };
    q('[data-ics]').onclick = async () => {
      const { toIcs } = await import('./ics.js');
      download((e.title || 'event').replace(/\W+/g, '-') + '.ics', toIcs({ name: e.title, timezone: e.timezone }, [series || e], RELEASE), 'text/calendar');
    };
  });
}

// ---------------- searching ----------------
export function searchResults(q) {
  let box = document.getElementById('searchPanel');
  q = q.trim().toLowerCase();
  if (q.length < 2) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'searchPanel'; box.className = 'search-panel'; document.body.appendChild(box); }
  const res = [];
  for (const c of S.calendars) for (const e of S.events[c.id] || []) if (!e.private && `${e.title} ${e.description || ''} ${e.location || ''}`.toLowerCase().includes(q)) res.push({ ...e, calendarId: c.id });
  for (const e of S.invited) if (`${e.title} ${e.description || ''}`.toLowerCase().includes(q)) res.push({ ...e, invited: true });
  res.sort((a, b) => b.start.localeCompare(a.start));
  box.innerHTML = res.length ? res.slice(0, 50).map((e, i) => `<button class="sr" data-i="${i}" style="--c:${colourOf(e)}"><b>${esc(e.title)}</b><span class="muted small">${esc(e.allDay ? fmt.dayStr(e.start.slice(0, 10)) : fmt.date(localToMs(e.start, e.timezone), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}${e.rrule ? ' · repeats' : ''}</span></button>`).join('')
    : '<p class="muted pad">No events found.</p>';
  box.onclick = ev => { const b = ev.target.closest('.sr'); if (b) { const e = res[+b.dataset.i]; box.remove(); $('#searchBox').value = ''; go(e.start.slice(0, 10), 'day'); } };
}

// ---------------- calendars ----------------
export function calendarMenu(btn, c) {
  const items = [{ label: 'Show only this calendar', run: () => { const hidden = {}; for (const x of S.calendars) if (x.id !== c.id) hidden[x.id] = true; saveSettings({ hidden }); } }];
  if (['manager', 'owner'].includes(c.role)) items.push({ label: 'Settings and sharing', run: () => calendarDialog(c) });
  items.push({ label: 'Export as .ics', run: () => exportCal(c) });
  if (canEdit(c)) items.push({ label: 'Import .ics into it', run: () => importDialog(c.id) });
  if (S.mode === 'cloud' && c.role !== 'owner' && !c.teamId) items.push('-', { label: 'Remove from my list', danger: true, run: async () => { if (await confirmBox('Remove calendar', `Remove “${c.name}” from your list? The owner can share it with you again.`, 'Remove', true)) await change('calendar.leave', { calendarId: c.id }); } });
  if (['manager', 'owner'].includes(c.role)) items.push('-', { label: 'Archive', danger: true, run: async () => { if (await confirmBox('Archive calendar', `Archive “${c.name}”? It is hidden for everyone; nothing is deleted, and it can be restored in Settings.`, 'Archive', true)) await change('calendar.archive', { calendarId: c.id, archived: true }); } });
  popMenu(btn, items);
}
async function exportCal(c) { try { const r = await call('ics.export', { calendarId: c.id }); download(r.filename, r.ics, 'text/calendar'); } catch (e) { toast(e.message); } }

export function calendarDialog(c) {
  const isNew = !c; c = c || { name: '', colour: '#2b7bfa', description: '', timezone: tz() };
  const sharing = !isNew && S.mode === 'cloud' && ['manager', 'owner'].includes(c.role);
  const teamOpts = S.teams.filter(t => ['owner', 'admin'].includes(t.role));
  modal(isNew ? 'New calendar' : 'Calendar settings', `<form id="calForm" class="stack">
      <label>Name <input name="name" value="${esc(c.name)}" required maxlength="200"></label>
      <div class="stack"><span>Colour</span>${colourPicker('colour', c.colour)}</div>
      <label>Description <textarea name="description" rows="2" maxlength="2000">${esc(c.description || '')}</textarea></label>
      <label>Time zone <select name="timezone">${zoneOptions(c.timezone)}</select></label>
      ${isNew && S.mode === 'cloud' && teamOpts.length ? `<label>Belongs to <select name="teamId"><option value="">Me</option>${teamOpts.map(t => `<option value="${t.id}">Team: ${esc(t.name)}</option>`).join('')}</select></label>` : ''}
      ${c.teamId ? `<label>Team members may <select name="teamRole">${[['viewer', 'see all details'], ['freebusy', 'see only free/busy'], ['editor', 'make changes to events'], ['manager', 'manage sharing']].map(([v, l]) => `<option value="${v}" ${c.teamRole === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <p class="error" id="calErr"></p>
      <div class="row end"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>
      ${sharing ? `<hr><h3>Sharing</h3><div id="members" class="stack"><p class="muted">Loading…</p></div>
        <form id="shareForm" class="row wrap"><input name="email" type="email" placeholder="Email address" required class="grow">
          <select name="role"><option value="viewer">See all details</option><option value="freebusy">See only free/busy</option><option value="editor">Make changes</option><option value="manager">Make changes and manage sharing</option></select>
          <button class="btn primary">Share</button></form>
        <h3>Subscription address (iCalendar)</h3><p class="small muted">A secret address other calendar applications can subscribe to. Anyone with it can read the calendar.</p>
        <div id="links" class="stack"></div><div class="row wrap"><button class="btn" data-link="full">New address, all details</button><button class="btn" data-link="busy">New address, busy times only</button></div>` : ''}
      ${!isNew ? `<p class="small muted">Calendar id: <code>${esc(c.id)}</code></p>` : ''}`,
    (root, close) => {
      $('#calForm', root).onsubmit = async e => {
        e.preventDefault(); const f = e.target;
        const p = { name: f.name.value, colour: ($('input[name=colour]:checked', root) || { value: '#2b7bfa' }).value, description: f.description.value, timezone: f.timezone.value };
        try {
          if (isNew) await change('calendar.create', { ...p, teamId: f.teamId && f.teamId.value || undefined });
          else await change('calendar.update', { calendarId: c.id, ...p, ...(f.teamRole ? { teamRole: f.teamRole.value } : {}) });
          close();
        } catch (ex) { $('#calErr', root).textContent = ex.message; }
      };
      if (!sharing) return;
      const loadMembers = async () => {
        try {
          const m = await call('calendar.members', { calendarId: c.id });
          const roleName = { viewer: 'sees details', freebusy: 'free/busy only', editor: 'makes changes', manager: 'manages sharing' };
          $('#members', root).innerHTML = `<div class="member"><span><b>${esc(m.owner.name)}</b> <span class="muted">${esc(m.owner.email)}</span></span><span class="muted">owner</span></div>` +
            m.members.map(x => `<div class="member"><span><b>${esc(x.name)}</b> <span class="muted">${esc(x.email)}</span></span><span>${roleName[x.role]} <button class="icon-btn sm" data-unshare="${x.userId}" aria-label="Remove">✕</button></span></div>`).join('') +
            m.pending.map(x => `<div class="member"><span>${esc(x.email)} <span class="muted">(no account yet)</span></span><span>${roleName[x.role]} <button class="icon-btn sm" data-unshare-email="${esc(x.email)}" aria-label="Withdraw">✕</button></span></div>`).join('');
          const links = await call('calendar.link.list', { calendarId: c.id });
          $('#links', root).innerHTML = links.map(l => `<div class="member"><span><code>${esc(l.linkId)}…</code> ${l.scope === 'busy' ? 'busy times only' : 'all details'} <span class="muted small">made ${esc(l.created.slice(0, 10))}</span></span><button class="btn link danger" data-revoke="${esc(l.linkId)}">Switch off</button></div>`).join('') || '<p class="muted small">None.</p>';
        } catch (ex) { $('#members', root).innerHTML = `<p class="error">${esc(ex.message)}</p>`; }
      };
      loadMembers();
      $('#shareForm', root).onsubmit = async e => {
        e.preventDefault();
        try { const r = await call('calendar.share', { calendarId: c.id, email: e.target.email.value, role: e.target.role.value }); toast(r.accountExists ? 'Shared.' : 'Shared; it appears for them once they create an account with that address.'); e.target.reset(); loadMembers(); }
        catch (ex) { toast(ex.message); }
      };
      root.addEventListener('click', async e => {
        const u = e.target.closest('[data-unshare]'), ue = e.target.closest('[data-unshare-email]'), lk = e.target.closest('[data-link]'), rv = e.target.closest('[data-revoke]');
        try {
          if (u) { await call('calendar.unshare', { calendarId: c.id, userId: u.dataset.unshare }); loadMembers(); }
          if (ue) { await call('calendar.unshare', { calendarId: c.id, email: ue.dataset.unshareEmail }); loadMembers(); }
          if (rv) { await call('calendar.link.revoke', { calendarId: c.id, linkId: rv.dataset.revoke }); loadMembers(); }
          if (lk) {
            const r = await call('calendar.link.create', { calendarId: c.id, scope: lk.dataset.link });
            modal('Subscription address', `<p>Copy it now; it is shown only once.</p><textarea readonly rows="3" class="mono">${esc(r.url)}</textarea><div class="row end"><button class="btn primary" data-copy>Copy</button></div>`,
              (r2, close2) => { r2.querySelector('[data-copy]').onclick = () => { navigator.clipboard.writeText(r.url).then(() => toast('Copied.')); close2(); }; });
            loadMembers();
          }
        } catch (ex) { toast(ex.message); }
      });
    }, { wide: sharing });
}

// ---------------- importing ----------------
export function importDialog(calId) {
  const cals = S.calendars.filter(c => !c.archived && canEdit(c));
  modal('Import from an .ics file', `<form id="impForm" class="stack">
     <label>File <input type="file" name="file" accept=".ics,text/calendar" required></label>
     <label>Into <select name="calendarId">${cals.map(c => `<option value="${c.id}" ${c.id === calId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
     <p class="small muted">Events, repeating rules, exceptions, guests and reminders are read. Times without a zone are taken as ${esc(tz())}.</p>
     <p id="impMsg" role="status"></p>
     <div class="row end"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Import</button></div></form>`, (root, close) => {
    $('#impForm', root).onsubmit = async e => {
      e.preventDefault();
      const file = e.target.file.files[0]; if (!file) return;
      const evs = parseIcs(await file.text(), tz());
      if (!evs.length) { $('#impMsg', root).textContent = 'No events were found in the file.'; return; }
      $('#impMsg', root).textContent = `Importing ${evs.length} events…`;
      try {
        let n = 0, sk = 0;
        for (let i = 0; i < evs.length; i += 500) { const r = await call('event.import', { calendarId: e.target.calendarId.value, events: evs.slice(i, i + 500) }); n += r.imported; sk += r.skipped; }
        close(); toast(`${n} events imported${sk ? `, ${sk} skipped` : ''}.`); sync(true);
      } catch (ex) { $('#impMsg', root).textContent = ex.message; }
    };
  });
}

// ---------------- the inbox ----------------
export function inboxDialog() {
  const draw = root => {
    const items = S.inbox;
    root.querySelector('.dialog-body').innerHTML = items.length ? items.map(it => {
      const from = it.from ? `${esc(it.from.name)} <span class="muted">${esc(it.from.email)}</span>` : '';
      let text = '', acts = '';
      if (it.type === 'team.invite') { text = `${from} invites you to the team <b>${esc(it.teamName)}</b> as ${esc(it.role)}.`; acts = `<button class="btn primary" data-accept="${it.teamId}">Join</button><button class="btn" data-decline="${it.teamId}">Decline</button>`; }
      else if (it.type === 'calendar.shared' || it.type === 'calendar.share') text = `${from} shared the calendar <b>${esc(it.calendarName)}</b> with you.`;
      else if (it.type === 'event.invite') { text = `${from} invites you to <b>${esc(it.title)}</b>, ${esc(it.allDay ? fmt.dayStr(it.start.slice(0, 10)) : fmt.date(localToMs(it.start, it.timezone), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}.`; acts = ['accepted', 'tentative', 'declined'].map(s => `<button class="btn" data-rsvp="${s}" data-cal="${it.calendarId}" data-ev="${it.eventId}">${statusText(s)}</button>`).join(''); }
      else if (it.type === 'event.response') text = `${from} answered <b>${statusText(it.status)}</b> to <b>${esc(it.title)}</b>.`;
      return `<div class="inbox-item ${it.read ? '' : 'unread'}"><p>${text}</p><div class="row wrap">${acts}<button class="btn link" data-dismiss="${it.id}">Dismiss</button><span class="muted small grow right">${esc((it.created || '').slice(0, 16).replace('T', ' '))} UTC</span></div></div>`;
    }).join('') : '<p class="muted">Nothing here.</p>';
  };
  modal('Inbox', '', (root, close) => {
    draw(root.parentNode);
    if (S.inbox.some(i => !i.read)) call('inbox.read', {}).then(() => { S.inbox = S.inbox.map(i => ({ ...i, read: true })); render(); }).catch(() => { });
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      try {
        if (b.dataset.accept) { await call('team.accept', { teamId: b.dataset.accept }); toast('You have joined the team.'); }
        if (b.dataset.decline) await call('team.decline', { teamId: b.dataset.decline });
        if (b.dataset.rsvp) { await call('event.respond', { calendarId: b.dataset.cal, eventId: b.dataset.ev, status: b.dataset.rsvp }); toast('Answer sent.'); }
        if (b.dataset.dismiss || b.dataset.accept || b.dataset.decline || b.dataset.rsvp) {
          const id = b.dataset.dismiss || b.closest('.inbox-item').querySelector('[data-dismiss]').dataset.dismiss;
          await call('inbox.dismiss', { itemId: id }); S.inbox = S.inbox.filter(i => i.id !== id); draw(root.parentNode); sync(true);
        }
      } catch (ex) { toast(ex.message); }
    });
  });
}

// ---------------- teams ----------------
export function teamsDialog(openId) {
  modal('Teams', '<div id="teamsBox"></div>', root => {
    const box = $('#teamsBox', root);
    const list = () => {
      box.innerHTML = `${S.teams.map(t => `<button class="team-row" data-open="${t.id}"><b>${esc(t.name)}</b><span class="muted small">${t.members.length} members · you are ${esc(t.role)}</span></button>`).join('') || '<p class="muted">You are in no team yet.</p>'}
        <form id="newTeam" class="row wrap"><input name="name" placeholder="New team's name" required class="grow" maxlength="200"><button class="btn primary">Create team</button></form>`;
      $('#newTeam', box).onsubmit = async e => { e.preventDefault(); try { const t = await call('team.create', { name: e.target.name.value }); await sync(true); open(t.id); } catch (ex) { toast(ex.message); } };
    };
    const open = async id => {
      let t;
      try { t = await call('team.get', { teamId: id }); } catch (ex) { toast(ex.message); return list(); }
      const admin = ['owner', 'admin'].includes(t.role), owner = t.role === 'owner';
      box.innerHTML = `<button class="btn link" data-back>‹ All teams</button>
        <form id="teamForm" class="stack"><label>Name <input name="name" value="${esc(t.name)}" ${admin ? '' : 'disabled'}></label>
          <label>Description <textarea name="description" rows="2" ${admin ? '' : 'disabled'}>${esc(t.description || '')}</textarea></label>${admin ? '<div class="row end"><button class="btn">Save</button></div>' : ''}</form>
        <h3>Members</h3>${t.members.map(m => `<div class="member"><span><b>${esc(m.name)}</b> <span class="muted">${esc(m.email)}</span></span><span>${esc(m.role)}
          ${owner && m.role !== 'owner' ? `<button class="btn link" data-role="${m.userId}" data-to="${m.role === 'admin' ? 'member' : 'admin'}">make ${m.role === 'admin' ? 'member' : 'admin'}</button><button class="btn link" data-role="${m.userId}" data-to="owner">make owner</button>` : ''}
          ${admin && m.role !== 'owner' ? `<button class="icon-btn sm" data-remove="${m.userId}" aria-label="Remove">✕</button>` : ''}</span></div>`).join('')}
        ${t.pending.map(p => `<div class="member"><span>${esc(p.email)} <span class="muted">invited</span></span><span>${esc(p.role)} <button class="icon-btn sm" data-withdraw="${esc(p.email)}" aria-label="Withdraw">✕</button></span></div>`).join('')}
        ${admin ? `<form id="invite" class="row wrap"><input name="email" type="email" placeholder="Email address" required class="grow"><select name="role"><option value="member">Member</option><option value="admin">Admin</option></select><button class="btn primary">Invite</button></form>` : ''}
        <h3>Team calendars</h3>${S.calendars.filter(c => c.teamId === t.id).map(c => `<div class="member"><span><span class="dot" style="--c:${c.colour}"></span> ${esc(c.name)}</span></div>`).join('') || '<p class="muted small">None yet.</p>'}
        ${admin ? `<form id="teamCal" class="row wrap"><input name="name" placeholder="Calendar name, e.g. Rota" required class="grow"><button class="btn">Add team calendar</button></form>` : ''}
        <div class="row end"><button class="btn" data-find>Find a time with the team</button><button class="btn danger" data-leave>Leave team</button></div>`;
      box.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return;
        try {
          if (b.dataset.back !== undefined) return list();
          if (b.dataset.remove) { await call('team.remove', { teamId: id, userId: b.dataset.remove }); open(id); }
          if (b.dataset.withdraw) { await call('team.remove', { teamId: id, email: b.dataset.withdraw }); open(id); }
          if (b.dataset.role) { if (b.dataset.to !== 'owner' || await confirmBox('Hand over ownership', 'Make this member the owner? You become an admin.', 'Hand over')) { await call('team.role', { teamId: id, userId: b.dataset.role, role: b.dataset.to }); open(id); } }
          if (b.dataset.find !== undefined) findTimeDialog(t.members.map(m => m.email));
          if (b.dataset.leave !== undefined && await confirmBox('Leave team', `Leave “${t.name}”?`, 'Leave', true)) { await call('team.leave', { teamId: id }); await sync(true); list(); }
        } catch (ex) { toast(ex.message); }
      };
      const tf = $('#teamForm', box); if (admin) tf.onsubmit = async e => { e.preventDefault(); try { await call('team.update', { teamId: id, name: tf.name.value, description: tf.description.value }); await sync(true); toast('Saved.'); } catch (ex) { toast(ex.message); } };
      const inv = $('#invite', box); if (inv) inv.onsubmit = async e => { e.preventDefault(); try { const r = await call('team.invite', { teamId: id, email: inv.email.value, role: inv.role.value }); toast(r.accountExists ? 'Invitation sent to their inbox.' : 'Invitation kept until they create an account with that address.'); open(id); } catch (ex) { toast(ex.message); } };
      const tc = $('#teamCal', box); if (tc) tc.onsubmit = async e => { e.preventDefault(); try { await call('calendar.create', { name: tc.name.value, teamId: id, colour: '#15803d' }); await sync(true); open(id); } catch (ex) { toast(ex.message); } };
    };
    if (openId) open(openId); else list();
  }, { wide: true });
}

// ---------------- finding a time ----------------
export function findTimeDialog(people = [], date, duration = 60) {
  const me = S.user && S.user.email;
  const start = date || todayStr();
  modal('Find a time', `<form id="ftForm" class="stack">
      <label>People (email addresses) <textarea name="people" rows="2">${esc([...new Set([me, ...people].filter(Boolean))].join(', '))}</textarea></label>
      <div class="row wrap"><label>From <input type="date" name="from" value="${start}"></label><label>Days <input type="number" name="days" min="1" max="14" value="5" style="width:4.5em"></label>
        <label>Length <select name="dur">${[15, 30, 45, 60, 90, 120, 180, 240].map(m => `<option value="${m}" ${m === duration ? 'selected' : ''}>${m < 60 ? m + ' min' : (m / 60) + ' h'}</option>`).join('')}</select></label></div>
      <div class="row wrap"><label>Between <input type="number" name="ws" min="0" max="23" value="${S.settings.workStart}" style="width:4em"></label><label>and <input type="number" name="we" min="1" max="24" value="${S.settings.workEnd}" style="width:4em"> (${esc(tz())})</label>
        <label class="check"><input type="checkbox" name="weekends" ${S.settings.showWeekends ? '' : ''}> include weekends</label></div>
      <div class="row end"><button class="btn primary">Find free times</button></div></form><div id="ftOut"></div>`, root => {
    $('#ftForm', root).onsubmit = async e => {
      e.preventDefault(); const f = e.target, out = $('#ftOut', root);
      const who = emails(f.people.value), days = Math.max(1, Math.min(14, +f.days.value)), dur = +f.dur.value, ws = +f.ws.value, we = +f.we.value;
      out.innerHTML = '<p class="muted">Asking…</p>';
      try {
        const from = dayStartMs(f.from.value), to = dayStartMs(addDays(f.from.value, days));
        const r = await call('freebusy.query', { emails: who, from: new Date(from).toISOString(), to: new Date(to).toISOString() });
        const busy = [], notes = [];
        for (const [em, v] of Object.entries(r.people)) { if (v.status === 'ok') for (const [a, b] of v.busy) busy.push([a * 1000, b * 1000]); else notes.push(`${em}: ${v.status === 'unknown' ? 'no account' : 'shares no team with you'}`); }
        busy.sort((a, b) => a[0] - b[0]);
        const slots = [];
        for (let k = 0; k < days && slots.length < 24; k++) {
          const d = addDays(f.from.value, k), wd = zoned(dayStartMs(d) + 43200000, tz()).wd;
          if (!f.weekends.checked && wd >= 5) continue;
          for (let t = dayStartMs(d) + ws * 3600000; t + dur * 60000 <= dayStartMs(d) + we * 3600000; t += 30 * 60000) {
            if (t < Date.now()) continue;
            if (!busy.some(([a, b]) => a < t + dur * 60000 && b > t)) slots.push(t);
            if (slots.length >= 24) break;
          }
        }
        out.innerHTML = (notes.length ? `<p class="small muted">${esc(notes.join(' · '))}</p>` : '') + (slots.length ? `<div class="slots">${slots.map(t => `<button class="btn" data-t="${t}">${esc(fmt.date(t))} ${esc(fmt.time(t))}</button>`).join('')}</div>` : '<p>No time is free for everyone in that range.</p>');
        out.onclick = ev => { const b = ev.target.closest('[data-t]'); if (b) newEvent({ startMs: +b.dataset.t, endMs: +b.dataset.t + dur * 60000, attendees: who.filter(x => x !== me).map(x => ({ email: x, status: 'needsAction' })) }); };
      } catch (ex) { out.innerHTML = `<p class="error">${esc(ex.message)}</p>`; }
    };
  });
}

// ---------------- settings ----------------
export function settingsDialog() {
  const s = S.settings, cloud = S.mode === 'cloud';
  const locales = [['en-GB', 'English (United Kingdom)'], ['en-IE', 'English (Ireland)'], ['en-US', 'English (United States)'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['it-IT', 'Italiano'], ['ga-IE', 'Gaeilge'], ['ar', 'العربية'], ['fa-IR', 'فارسی'], ['ja-JP', '日本語'], ['zh-CN', '中文']];
  const archived = S.calendars.filter(c => c.archived);
  modal('Settings', `<form id="setForm" class="stack">
      <h3>You</h3>
      <label>Name <input name="name" value="${esc(S.user.name || '')}" maxlength="200"></label>
      ${cloud ? `<p class="muted small">Signed in as ${esc(S.user.email)}</p>` : '<p class="muted small">Calendars on this device only.</p>'}
      <h3>Time and dates</h3>
      <label>Time zone <select name="timezone"><option value="">Automatic (${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)})</option>${zoneOptions(s.timezone || '').replace(/<option selected><\/option>/, '')}</select></label>
      <div class="row wrap"><label>Language of dates <select name="locale">${locales.map(([v, l]) => `<option value="${v}" ${s.locale === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Clock <select name="timeFormat"><option value="24" ${s.timeFormat === '24' ? 'selected' : ''}>24-hour</option><option value="12" ${s.timeFormat === '12' ? 'selected' : ''}>12-hour</option></select></label>
        <label>Week starts on <select name="weekStart">${[[1, 'Monday'], [0, 'Sunday'], [6, 'Saturday']].map(([v, l]) => `<option value="${v}" ${s.weekStart === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="row wrap"><label>Working hours <input type="number" name="workStart" min="0" max="23" value="${s.workStart}" style="width:4em"></label><label>to <input type="number" name="workEnd" min="1" max="24" value="${s.workEnd}" style="width:4em"></label></div>
      <h3>Views</h3>
      <div class="row wrap"><label>Opening view <select name="defaultView">${[['day', 'Day'], ['3day', '3 days'], ['week', 'Week'], ['month', 'Month'], ['agenda', 'Agenda']].map(([v, l]) => `<option value="${v}" ${s.defaultView === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Theme <select name="theme">${[['system', 'As the device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<option value="${v}" ${s.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label class="check"><input type="checkbox" name="showWeekends" ${s.showWeekends ? 'checked' : ''}> Show weekends in the week view</label>
      <label class="check"><input type="checkbox" name="weekNumbers" ${s.weekNumbers ? 'checked' : ''}> Show week numbers (ISO 8601)</label>
      <h3>New events</h3>
      <div class="row wrap"><label>Length <select name="defaultDuration">${[15, 30, 45, 60, 90, 120].map(m => `<option value="${m}" ${s.defaultDuration === m ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
        <label>Reminder <select name="defaultReminder"><option value="-1">None</option>${REMINDER_CHOICES.map(([m, l]) => `<option value="${m}" ${s.defaultReminder === m ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="row end"><button class="btn primary">Save settings</button></div>
    </form>
    <h3>Notifications and installing</h3>
    <div class="row wrap"><button class="btn" id="notifBtn">Allow reminder notifications</button><button class="btn" id="installBtn" ${deferredInstall ? '' : 'hidden'}>Install the app</button></div>
    <p class="small muted">Reminders appear while CCN Calendar is open, or installed and running in the background on your device. To install: in Chrome or Edge, the install button in the address bar; on iPhone and iPad, Share › Add to Home Screen; on Android, the menu › Install app.</p>
    ${archived.length ? `<h3>Archived calendars</h3>${archived.map(c => `<div class="member"><span>${esc(c.name)}</span><button class="btn link" data-restore="${c.id}">Restore</button></div>`).join('')}` : ''}
    <h3>Your data</h3>
    <div class="row wrap"><button class="btn" id="exportBtn">Download all my data (JSON)</button>${!cloud ? '<button class="btn" id="uploadBtn">Move these calendars to an account…</button>' : ''}</div>
    ${cloud ? `<h3>Security</h3><div id="sessions" class="stack"></div>
      <form id="pwForm" class="row wrap"><input type="password" name="password" placeholder="Current password" required autocomplete="current-password"><input type="password" name="newPassword" placeholder="New password (10 or more characters)" required minlength="10" autocomplete="new-password"><button class="btn">Change password</button></form>
      <div class="row wrap"><button class="btn" id="signOutBtn">Sign out</button><button class="btn danger" id="eraseBtn">Erase my account…</button></div>` : ''}
    <details class="small"><summary>Advanced</summary><form id="advForm" class="stack"><label>Calendar service (kernel) address <input name="kernel" value="${esc(S.backend.url || KERNEL_URL)}"></label><div class="row end"><button class="btn">Use this address</button></div></form>
      <p class="muted">CCN Calendar ${RELEASE} · build ${APP_BUILD} · updated ${APP_UPDATED}</p></details>`, (root, close) => {
    $('#setForm', root).onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      if (f.name.value.trim() && f.name.value !== S.user.name) { try { S.user = { ...S.user, ...(await call('account.update', { name: f.name.value })) }; } catch (ex) { toast(ex.message); } }
      await saveSettings({ timezone: f.timezone.value, locale: f.locale.value, timeFormat: f.timeFormat.value, weekStart: +f.weekStart.value, workStart: +f.workStart.value, workEnd: Math.max(+f.workStart.value + 1, +f.workEnd.value),
        defaultView: f.defaultView.value, theme: f.theme.value, showWeekends: f.showWeekends.checked, weekNumbers: f.weekNumbers.checked, defaultDuration: +f.defaultDuration.value, defaultReminder: +f.defaultReminder.value });
      close(); toast('Settings saved.');
    };
    $('#notifBtn', root).onclick = async () => { if (!('Notification' in window)) return toast('This browser has no notifications.'); const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Reminders will be shown as notifications.' : 'Notifications were not allowed.'); };
    const ib = $('#installBtn', root); if (ib) ib.onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; ib.hidden = true; } };
    root.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => { await change('calendar.archive', { calendarId: b.dataset.restore, archived: false }); close(); });
    $('#exportBtn', root).onclick = async () => { try { download('ccn-calendar-data.json', JSON.stringify(await call('account.export', {}), null, 2), 'application/json'); } catch (ex) { toast(ex.message); } };
    const ub = $('#uploadBtn', root); if (ub) ub.onclick = () => { close(); moveToAccount(); };
    $('#advForm', root).onsubmit = async e => { e.preventDefault(); await kv.set('kernelUrl', e.target.kernel.value.trim() || KERNEL_URL); toast('Saved; sign in again to use it.'); };
    if (!cloud) return;
    const loadSessions = async () => {
      const ss = await call('account.sessions', {});
      $('#sessions', root).innerHTML = '<span>Signed-in devices</span>' + ss.map(x => `<div class="member"><span>${esc(x.label || 'browser')} <span class="muted small">since ${esc(new Date(x.created * 1000).toLocaleDateString(S.settings.locale))}</span>${x.current ? ' <b>(this one)</b>' : ''}</span>${x.current ? '' : `<button class="btn link" data-rev="${x.id}">Sign out</button>`}</div>`).join('');
    };
    loadSessions().catch(() => { });
    $('#sessions', root).onclick = async e => { const b = e.target.closest('[data-rev]'); if (b) { await call('account.revoke', { sessionId: b.dataset.rev }); loadSessions(); } };
    $('#pwForm', root).onsubmit = async e => { e.preventDefault(); try { await call('account.password', { password: e.target.password.value, newPassword: e.target.newPassword.value }); e.target.reset(); toast('Password changed; other devices are signed out.'); loadSessions(); } catch (ex) { toast(ex.message); } };
    $('#signOutBtn', root).onclick = () => { close(); signOut(); };
    $('#eraseBtn', root).onclick = () => {
      modal('Erase my account', `<p>This erases your account, every calendar you own and its events, and takes you out of your teams. Calendars of others shared with you are not touched. It cannot be undone.</p>
        <p>You may first <b>download all your data</b> in Settings.</p><form id="erForm" class="stack"><label>Your password <input type="password" name="password" required></label><p class="error" id="erErr"></p>
        <div class="row end"><button type="button" class="btn" data-close>Cancel</button><button class="btn danger">Erase everything</button></div></form>`, (r2, close2) => {
        $('#erForm', r2).onsubmit = async e => { e.preventDefault(); try { await call('account.erase', { password: e.target.password.value }); close2(); close(); await signOut(true); toast('Your account has been erased.'); } catch (ex) { $('#erErr', r2).textContent = ex.message; } };
      });
    };
  }, { wide: true });
}

async function moveToAccount() {
  const data = await S.backend.call('account.export', {});
  await kv.set('pendingUpload', data.calendars);
  await signOut(true);
  toast('Sign in or create an account; your device calendars will then be uploaded to it.', null, 9000);
}
/** After signing in: upload calendars left by "Move these calendars to an account". */
export async function uploadPending() {
  const cals = await kv.get('pendingUpload'); if (!cals || S.mode !== 'cloud') return;
  await kv.del('pendingUpload');
  for (const c of cals) {
    try {
      const nc = await call('calendar.create', { name: c.name, colour: c.colour, timezone: c.timezone, description: c.description });
      const evs = Object.values(c.events).map(e => ({ ...strip(e), uid: e.id, recurringUid: e.recurringEventId || undefined }));
      for (let i = 0; i < evs.length; i += 500) await call('event.import', { calendarId: nc.id, events: evs.slice(i, i + 500) });
    } catch (e) { toast(`“${c.name}” could not be uploaded: ${e.message}`); }
  }
  toast('Your device calendars are now in your account.'); sync(true);
}

export function shortcutsDialog() {
  const k = [['t', 'Today'], ['← or k', 'Previous'], ['→ or j', 'Next'], ['d', 'Day'], ['x', '3 days'], ['w', 'Week'], ['m', 'Month'], ['y', 'Year'], ['a', 'Agenda'], ['c', 'Create an event'], ['/', 'Search'], ['r', 'Synchronise now'], ['Esc', 'Close'], ['?', 'This list']];
  modal('Keyboard shortcuts', `<table class="keys">${k.map(([a, b]) => `<tr><td><kbd>${esc(a)}</kbd></td><td>${esc(b)}</td></tr>`).join('')}</table>`);
}

// ---------------- reminders ----------------
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
let reminderTimer = null;
export function scheduleReminders() {
  clearTimeout(reminderTimer);
  const now = Date.now(), horizon = now + 6 * 3600000;
  const insts = instancesIn(now - 3600000, horizon + 7 * 86400000).filter(i => (i.ev.reminders || []).length && i.ev.status !== 'cancelled');
  let next = Infinity;
  kv.get('fired', {}).then(async fired => {
    const due = [];
    for (const i of insts) for (const m of i.ev.reminders) {
      const at = i.start - m * 60000, key = `${i.ev.id}|${i.key}|${m}`;
      if (fired[key]) continue;
      if (at <= now && i.end > now - 600000) due.push([i, m, key]); else if (at > now) next = Math.min(next, at);
    }
    for (const [i, m, key] of due) { fired[key] = now; notify(i, m); }
    for (const k of Object.keys(fired)) if (fired[k] < now - 14 * 86400000) delete fired[k];
    await kv.set('fired', fired);
    reminderTimer = setTimeout(scheduleReminders, Math.max(15000, Math.min(next - now, 300000)));
  });
}
async function notify(inst, m) {
  const body = `${whenText(inst)}${inst.ev.location ? ' · ' + inst.ev.location : ''}`;
  toast(`🔔 ${inst.ev.title}: ${m ? remText(m) : 'starting now'}`, null, 12000);
  if ('Notification' in window && Notification.permission === 'granted') {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    const opts = { body, tag: `${inst.ev.id}|${inst.key}`, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: location.pathname + `#/day/${msToLocal(inst.start, tz(), true)}` } };
    if (reg) reg.showNotification(inst.ev.title, opts); else new Notification(inst.ev.title, opts);
  }
}
