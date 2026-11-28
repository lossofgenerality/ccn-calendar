// CCN Calendar · the views: day, three days, week, month, year and agenda, with dragging to create, move and resize
// © Computational Classnotes · CC BY-NC-SA 4.0
import { S, tz, todayStr, fmt, addDays, addMonths, weekStartOf, dayStartMs, isoWeek, instancesIn, colourOf, calById, canEdit, go, whenText } from './app.js';
import { parseLocal, localString, zoned, msToLocal } from './recur.js';
import { esc } from './ui.js';
import * as D from './dialogs.js';

const HOUR_PX = 48, SNAP_MIN = 15;

export function viewRange() {
  const v = S.view;
  if (v === 'day') return { days: [S.date] };
  if (v === '3day') return { days: [0, 1, 2].map(i => addDays(S.date, i)) };
  if (v === 'week') {
    const ws = weekStartOf(S.date);
    let days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(ws, i));
    if (!S.settings.showWeekends) days = days.filter(d => { const z = zoned(dayStartMs(d) + 43200000, tz()); return z.wd < 5; });
    return { days };
  }
  return { days: [S.date] };
}

export function renderView(main) {
  main.className = 'main view-' + S.view;
  if (['day', '3day', 'week'].includes(S.view)) return timeGrid(main, viewRange().days);
  if (S.view === 'month') return monthView(main);
  if (S.view === 'year') return yearView(main);
  return agendaView(main);
}

const evClass = i => `ev ${i.ev.status === 'tentative' ? 'tentative' : ''} ${i.ev.status === 'cancelled' ? 'cancelled' : ''} ${i.ev.invited ? 'invited' : ''} ${myResponse(i.ev) === 'declined' ? 'declined' : ''}`;
function myResponse(ev) { const me = S.user && S.user.email; const a = (ev.attendees || []).find(x => x.email === me); return a ? a.status : null; }
const instId = i => `${i.ev.calendarId || 'inv'}|${i.ev.id}|${i.key}`;
let shown = new Map(); // instance id -> instance, for clicks

// ---------------- the time grid ----------------
function timeGrid(main, days) {
  const z = tz(), today = todayStr();
  const from = dayStartMs(days[0]), to = dayStartMs(addDays(days[days.length - 1], 1));
  const insts = instancesIn(from, to);
  shown = new Map(insts.map(i => [instId(i), i]));
  const allDay = insts.filter(i => i.ev.allDay || i.end - i.start >= 86400000);
  const timed = insts.filter(i => !(i.ev.allDay || i.end - i.start >= 86400000));
  // the all-day row: bars spanning days
  const lanes = [];
  const bars = allDay.map(i => {
    const s = Math.max(0, days.findIndex(d => dayStartMs(addDays(d, 1)) > i.start));
    let e = days.length - 1; for (let k = days.length - 1; k >= 0; k--) if (dayStartMs(days[k]) < i.end) { e = k; break; }
    let lane = 0; while ((lanes[lane] || []).some(([a, b]) => !(e < a || s > b))) lane++;
    (lanes[lane] = lanes[lane] || []).push([s, e]);
    return { i, s, e, lane };
  });
  const cols = `grid-template-columns: 56px repeat(${days.length}, minmax(0,1fr))`;
  let head = `<div class="tg-head" style="${cols}"><div class="tg-corner">${S.settings.weekNumbers ? 'W' + isoWeek(days[0]) : ''}</div>`;
  for (const d of days) {
    const p = parseLocal(d);
    head += `<button class="tg-day ${d === today ? 'today' : ''}" data-goday="${d}"><span class="wd">${fmt.dayStr(d, { weekday: 'short' })}</span><span class="dn">${p.d}</span></button>`;
  }
  head += `</div><div class="tg-allday" style="${cols}; --lanes:${Math.max(1, lanes.length)}"><div class="tg-corner small muted">all day</div>`;
  for (let k = 0; k < days.length; k++) head += `<div class="ad-cell" data-adday="${days[k]}" style="grid-column:${k + 2}; grid-row:1 / span ${Math.max(1, lanes.length)}"></div>`;
  for (const b of bars) head += `<button class="${evClass(b.i)} ad-bar" data-inst="${esc(instId(b.i))}" style="grid-column:${b.s + 2} / ${b.e + 3}; grid-row:${b.lane + 1}; --c:${colourOf(b.i.ev)}">${esc(b.i.ev.title)}</button>`;
  head += `</div>`;
  let body = `<div class="tg-scroll"><div class="tg-body" style="${cols}"><div class="tg-hours">`;
  for (let h = 0; h < 24; h++) body += `<div class="hr" style="height:${HOUR_PX}px"><span>${h ? fmt.hour(h) : ''}</span></div>`;
  body += `</div>`;
  days.forEach((d, k) => {
    const ds = dayStartMs(d), de = dayStartMs(addDays(d, 1));
    const segs = timed.filter(i => i.end > ds && i.start < de).map(i => ({ i, top: Math.max(0, (Math.max(i.start, ds) - ds) / 60000), bot: Math.min(1440, (Math.min(i.end, de) - ds) / 60000) }));
    layoutColumns(segs);
    const zd = zoned(ds + 43200000, z);
    // hours outside the working day are shaded; weekends wholly
    const ws = S.settings.workStart, we = S.settings.workEnd;
    const work = zd.wd < 5 ? `<div class="off" style="top:0;height:${ws * HOUR_PX}px"></div><div class="off" style="top:${we * HOUR_PX}px;height:${(24 - we) * HOUR_PX}px"></div>` : `<div class="off" style="top:0;height:${24 * HOUR_PX}px"></div>`;
    body += `<div class="tg-col ${d === today ? 'today' : ''}" data-day="${d}" data-k="${k}">${work}`;
    for (const s of segs) {
      const h = Math.max(18, (s.bot - s.top) / 60 * HOUR_PX - 2);
      const short = h < 36;
      body += `<div class="${evClass(s.i)} tg-ev ${short ? 'short' : ''}" tabindex="0" role="button" data-inst="${esc(instId(s.i))}"
        style="top:${s.top / 60 * HOUR_PX}px;height:${h}px;left:calc(${s.left * 100}% + 1px);width:calc(${s.width * 100}% - 3px);--c:${colourOf(s.i.ev)}">
        <b>${esc(s.i.ev.title)}</b>${short ? ` <span>${fmt.time(s.i.start)}</span>` : `<span>${fmt.time(s.i.start)} – ${fmt.time(s.i.end)}</span>${s.i.ev.location ? `<span class="loc">${esc(s.i.ev.location)}</span>` : ''}`}
        ${s.i.recurring ? '<i class="rep" title="Repeats">↻</i>' : ''}${canDrag(s.i) ? '<span class="grip" data-grip></span>' : ''}</div>`;
    }
    if (d === today) { const now = (Date.now() - ds) / 60000; body += `<div class="now" style="top:${now / 60 * HOUR_PX}px"></div>`; }
    body += `</div>`;
  });
  body += `</div></div>`;
  main.innerHTML = `<div class="tg">${head}${body}</div>`;
  const sc = main.querySelector('.tg-scroll');
  const zn = zoned(Date.now(), z);
  sc.scrollTop = Math.max(0, (days.includes(today) ? zn.h - 2 : S.settings.workStart - 1) * HOUR_PX);
  wireGrid(main, days);
}

function layoutColumns(segs) {
  segs.sort((a, b) => a.top - b.top || b.bot - a.bot);
  let cluster = [], end = -1;
  const flush = () => {
    const colsEnd = [];
    for (const s of cluster) { let c = colsEnd.findIndex(e => e <= s.top); if (c < 0) { c = colsEnd.length; colsEnd.push(0); } colsEnd[c] = s.bot; s.col = c; }
    for (const s of cluster) { s.width = 1 / colsEnd.length; s.left = s.col / colsEnd.length; }
    cluster = [];
  };
  for (const s of segs) { if (s.top >= end && cluster.length) { flush(); end = -1; } cluster.push(s); end = Math.max(end, s.bot); }
  if (cluster.length) flush();
}

const canDrag = i => !i.ev.invited && canEdit(calById(i.ev.calendarId)) && !i.ev.private;

function minutesAt(col, clientY) {
  const r = col.getBoundingClientRect();
  return Math.max(0, Math.min(1440, Math.round((clientY - r.top) / HOUR_PX * 60 / SNAP_MIN) * SNAP_MIN));
}
function msAt(day, minutes) { return dayStartMs(day) + minutes * 60000; }
function colAt(main, x, y) { const el = document.elementFromPoint(x, y); return el && el.closest('.tg-col'); }

function wireGrid(main, days) {
  main.querySelectorAll('[data-goday]').forEach(b => b.onclick = () => go(b.dataset.goday, 'day'));
  main.querySelectorAll('.ad-cell').forEach(c => c.ondblclick = () => D.newEvent({ allDay: true, start: c.dataset.adday }));
  main.querySelectorAll('.ad-bar').forEach(b => b.onclick = () => D.showEvent(shown.get(b.dataset.inst), b));
  main.querySelectorAll('.tg-ev').forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter') D.showEvent(shown.get(el.dataset.inst), el); }));
  const body = main.querySelector('.tg-body');
  body.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const evEl = e.target.closest('.tg-ev'), col = e.target.closest('.tg-col');
    if (!col) return;
    const sx = e.clientX, sy = e.clientY;
    let moved = false, ghost = null;
    if (evEl) {
      const inst = shown.get(evEl.dataset.inst);
      const resize = !!e.target.closest('[data-grip]');
      const draggable = canDrag(inst);
      const startMin = minutesAt(col, sy);
      const dur = (inst.end - inst.start) / 60000;
      const offset = (dayStartMs(col.dataset.day) + startMin * 60000 - inst.start) / 60000;
      const move = ev => {
        if (!draggable) return;
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        moved = true; evEl.classList.add('dragging');
        const c2 = resize ? col : (colAt(main, ev.clientX, ev.clientY) || col);
        const m = minutesAt(c2, ev.clientY);
        let s, en;
        if (resize) { s = inst.start; en = Math.max(inst.start + SNAP_MIN * 60000, msAt(c2.dataset.day, m)); }
        else { s = msAt(c2.dataset.day, m - Math.round(offset / SNAP_MIN) * SNAP_MIN); en = s + dur * 60000; }
        if (!ghost) { ghost = document.createElement('div'); ghost.className = 'tg-ev ghost'; ghost.style.setProperty('--c', colourOf(inst.ev)); }
        if (ghost.parentNode !== c2) c2.appendChild(ghost);
        const top = (s - dayStartMs(c2.dataset.day)) / 60000;
        ghost.style.top = top / 60 * HOUR_PX + 'px'; ghost.style.height = Math.max(18, (en - s) / 3600000 * HOUR_PX - 2) + 'px';
        ghost.textContent = `${fmt.time(s)} – ${fmt.time(en)}`;
        ghost.dataset.s = s; ghost.dataset.e = en;
        ev.preventDefault();
      };
      const up = () => {
        document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
        if (!moved) return D.showEvent(inst, evEl);
        const s = +ghost.dataset.s, en = +ghost.dataset.e; ghost.remove();
        if (s === inst.start && en === inst.end) return renderView(main);
        D.moveInstance(inst, s, en);
      };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
      if (draggable) e.preventDefault();
      return;
    }
    // drag on empty space: a new event
    if (e.pointerType === 'touch') { // on touch, a tap makes an event of the default length; dragging scrolls
      const m0 = minutesAt(col, sy);
      const t0 = Date.now();
      const up = ev => { col.removeEventListener('pointerup', up); if (Date.now() - t0 < 400 && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) D.newEvent({ startMs: msAt(col.dataset.day, Math.floor(m0 / 30) * 30) }); };
      col.addEventListener('pointerup', up); return;
    }
    const m0 = minutesAt(col, sy);
    ghost = document.createElement('div'); ghost.className = 'tg-ev ghost new'; col.appendChild(ghost);
    let a = m0, b = m0 + S.settings.defaultDuration;
    const draw = () => { ghost.style.top = a / 60 * HOUR_PX + 'px'; ghost.style.height = Math.max(18, (b - a) / 60 * HOUR_PX - 2) + 'px'; ghost.textContent = `${fmt.time(msAt(col.dataset.day, a))} – ${fmt.time(msAt(col.dataset.day, b))}`; };
    draw();
    const move = ev => { const m = minutesAt(col, ev.clientY); if (Math.abs(ev.clientY - sy) > 6) { moved = true; a = Math.min(m0, m); b = Math.max(m0 + SNAP_MIN, m); draw(); } };
    const up = () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
      ghost.remove();
      D.newEvent({ startMs: msAt(col.dataset.day, a), endMs: msAt(col.dataset.day, moved ? b : a + S.settings.defaultDuration) });
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    e.preventDefault();
  });
}

// ---------------- month ----------------
function monthView(main) {
  const p = parseLocal(S.date), first = localString(p.y, p.m, 1);
  const start = weekStartOf(first), today = todayStr();
  const weeks = 6, from = dayStartMs(start), to = dayStartMs(addDays(start, weeks * 7));
  const insts = instancesIn(from, to);
  shown = new Map(insts.map(i => [instId(i), i]));
  const byDay = {};
  for (const i of insts) {
    let d = msToLocal(i.start, tz(), true);
    const last = msToLocal(i.end - 1, tz(), true);
    for (let n = 0; n < 42 && d <= last; n++) { (byDay[d] = byDay[d] || []).push(i); d = addDays(d, 1); }
  }
  let html = `<div class="month"><div class="mh">${S.settings.weekNumbers ? '<span class="wkn"></span>' : ''}${[0, 1, 2, 3, 4, 5, 6].map(i => `<span>${fmt.weekdayShort((S.settings.weekStart + 6 + i) % 7)}</span>`).join('')}</div>`;
  const maxChips = innerWidth < 700 ? 2 : 4;
  for (let w = 0; w < weeks; w++) {
    html += `<div class="mweek">${S.settings.weekNumbers ? `<span class="wkn">${isoWeek(addDays(start, w * 7))}</span>` : ''}`;
    for (let k = 0; k < 7; k++) {
      const d = addDays(start, w * 7 + k), q = parseLocal(d), list = byDay[d] || [];
      html += `<div class="mday ${q.m !== p.m ? 'out' : ''} ${d === today ? 'today' : ''}" data-day="${d}">
        <button class="mnum" data-goday="${d}" aria-label="${fmt.dayStr(d)}">${q.d === 1 ? fmt.dayStr(d, { day: 'numeric', month: 'short' }) : q.d}</button>
        ${list.slice(0, maxChips).map(i => `<button class="${evClass(i)} chip ${i.ev.allDay || i.end - i.start >= 86400000 ? 'block' : ''}" data-inst="${esc(instId(i))}" style="--c:${colourOf(i.ev)}">${i.ev.allDay ? '' : `<span class="t">${fmt.time(i.start)}</span> `}${esc(i.ev.title)}</button>`).join('')}
        ${list.length > maxChips ? `<button class="more" data-goday="${d}">+${list.length - maxChips} more</button>` : ''}</div>`;
    }
    html += `</div>`;
  }
  main.innerHTML = html + '</div>';
  main.querySelectorAll('[data-goday]').forEach(b => b.onclick = e => { e.stopPropagation(); go(b.dataset.goday, 'day'); });
  main.querySelectorAll('.mday').forEach(c => c.addEventListener('dblclick', e => { if (!e.target.closest('.chip')) D.newEvent({ allDay: false, start: c.dataset.day }); }));
  // dragging a chip to another day moves the event by whole days
  main.querySelectorAll('.chip').forEach(ch => ch.addEventListener('pointerdown', e => {
    const inst = shown.get(ch.dataset.inst); const sx = e.clientX, sy = e.clientY; let moved = false, over = null;
    const move = ev => {
      if (!canDrag(inst)) return;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moved = true; ch.classList.add('dragging');
      const el = document.elementFromPoint(ev.clientX, ev.clientY); const cell = el && el.closest('.mday');
      if (over && over !== cell) over.classList.remove('drop'); over = cell; if (cell) cell.classList.add('drop');
    };
    const up = () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
      if (over) over.classList.remove('drop');
      if (!moved) return D.showEvent(inst, ch);
      ch.classList.remove('dragging');
      if (!over) return;
      const from = msToLocal(inst.start, tz(), true), dd = Math.round((dayStartMs(over.dataset.day) - dayStartMs(from)) / 86400000);
      if (dd) D.moveInstance(inst, inst.start + dd * 86400000, inst.end + dd * 86400000, dd);
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
  }));
}

// ---------------- year ----------------
function yearView(main) {
  const y = parseLocal(S.date).y, today = todayStr();
  const insts = instancesIn(dayStartMs(`${y}-01-01`), dayStartMs(`${y + 1}-01-01`));
  const count = {};
  for (const i of insts) { const d = msToLocal(i.start, tz(), true); count[d] = (count[d] || 0) + 1; }
  let html = '<div class="year">';
  for (let m = 1; m <= 12; m++) {
    const first = localString(y, m, 1), start = weekStartOf(first);
    html += `<div class="ym"><button class="ym-title" data-month="${first}">${fmt.monthName(m, y)}</button><div class="mini-grid">${[0, 1, 2, 3, 4, 5, 6].map(i => `<span class="mw">${fmt.weekdayShort((S.settings.weekStart + 6 + i) % 7).slice(0, 1)}</span>`).join('')}`;
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i), q = parseLocal(d), n = count[d] || 0;
      html += q.m !== m ? '<span></span>' : `<button class="md ${d === today ? 'today' : ''} ${n ? 'has heat' + Math.min(3, n) : ''}" data-goday="${d}" title="${n ? n + (n > 1 ? ' events' : ' event') : ''}">${q.d}</button>`;
    }
    html += '</div></div>';
  }
  main.innerHTML = html + '</div>';
  main.querySelectorAll('[data-goday]').forEach(b => b.onclick = () => go(b.dataset.goday, 'day'));
  main.querySelectorAll('[data-month]').forEach(b => b.onclick = () => go(b.dataset.month, 'month'));
}

// ---------------- agenda ----------------
let agendaDays = 30;
function agendaView(main) {
  const from = dayStartMs(S.date), to = dayStartMs(addDays(S.date, agendaDays));
  const insts = instancesIn(from, to);
  shown = new Map(insts.map(i => [instId(i), i]));
  const groups = new Map();
  for (const i of insts) { const d = msToLocal(Math.max(i.start, from), tz(), true); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(i); }
  const today = todayStr();
  let html = '<div class="agenda">';
  if (!insts.length) html += `<p class="empty">Nothing in the next ${agendaDays} days. <button class="btn link" data-new>Create an event</button></p>`;
  for (const [d, list] of groups) {
    html += `<section class="ag-day ${d === today ? 'today' : ''}"><h3><button class="btn link" data-goday="${d}">${fmt.dayStr(d, { weekday: 'long', day: 'numeric', month: 'long' })}</button></h3>`;
    for (const i of list) html += `<button class="${evClass(i)} ag-ev" data-inst="${esc(instId(i))}" style="--c:${colourOf(i.ev)}">
        <span class="ag-time">${i.ev.allDay ? 'All day' : `${fmt.time(i.start)} – ${fmt.time(i.end)}`}</span>
        <span class="ag-title"><b>${esc(i.ev.title)}</b>${i.ev.location ? `<span class="muted"> · ${esc(i.ev.location)}</span>` : ''}${i.recurring ? ' <i class="rep">↻</i>' : ''}</span>
        <span class="ag-cal muted small">${esc((calById(i.ev.calendarId) || { name: i.ev.calendarName || 'Invitation' }).name)}</span></button>`;
    html += '</section>';
  }
  html += `<div class="center"><button class="btn" data-more>Show ${agendaDays} more days</button></div></div>`;
  main.innerHTML = html;
  main.querySelectorAll('.ag-ev').forEach(b => b.onclick = () => D.showEvent(shown.get(b.dataset.inst), b));
  main.querySelectorAll('[data-goday]').forEach(b => b.onclick = () => go(b.dataset.goday, 'day'));
  main.querySelector('[data-more]').onclick = () => { agendaDays += 30; agendaView(main); };
  const nb = main.querySelector('[data-new]'); if (nb) nb.onclick = () => D.newEvent();
}

export function instanceById(id) { return shown.get(id); }
export { whenText };
