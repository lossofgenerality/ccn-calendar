// CCN Calendar · the application: state, signing in, synchronising with the kernel, the frame of the page
// © Computational Classnotes · CC BY-NC-SA 4.0
import { CloudBackend, DeviceBackend, ApiError, kv, RELEASE, KERNEL_URL } from './api.js';
import { zoned, zonedToMs, localString, parseLocal, dayNum, fromDayNum, weekday, expandAll, isValidZone } from './recur.js';
import { esc, $, $$, modal, toast, closeTopModal, anyModal, popMenu } from './ui.js';
import { renderView, viewRange } from './views.js';
import * as D from './dialogs.js';

export const APP_BUILD = '2026.11.28-1500';
export const APP_UPDATED = '28 November 2026, 15:00 UTC';
export { RELEASE };

export const DEFAULT_SETTINGS = {
  weekStart: 1, timeFormat: '24', locale: 'en-GB', defaultView: 'week', defaultDuration: 60, defaultReminder: 10,
  workStart: 9, workEnd: 17, showWeekends: true, weekNumbers: false, theme: 'system', hidden: {}, timezone: ''
};

/** The whole state of the page. */
export const S = {
  backend: null, mode: null, user: null, settings: { ...DEFAULT_SETTINGS },
  calendars: [], events: {}, invited: [], teams: [], inbox: [], unread: 0,
  view: 'week', date: null, online: navigator.onLine, syncing: false, lastSync: null, outbox: [], info: null
};

export const tz = () => S.settings.timezone || (S.user && S.user.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const todayStr = () => { const z = zoned(Date.now(), tz()); return localString(z.y, z.m, z.d); };
export const calById = id => S.calendars.find(c => c.id === id);
export const canEdit = c => c && ['editor', 'manager', 'owner'].includes(c.role);
export const visibleCalendars = () => S.calendars.filter(c => !S.settings.hidden[c.id]);

// ---------------- formatting ----------------
export const fmt = {
  time(ms) { return new Intl.DateTimeFormat(S.settings.locale, { hour: 'numeric', minute: '2-digit', hourCycle: S.settings.timeFormat === '12' ? 'h12' : 'h23', timeZone: tz() }).format(ms); },
  date(ms, o = { weekday: 'short', day: 'numeric', month: 'short' }) { return new Intl.DateTimeFormat(S.settings.locale, { ...o, timeZone: tz() }).format(ms); },
  dayStr(str, o = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) { const p = parseLocal(str); return new Intl.DateTimeFormat(S.settings.locale, { ...o, timeZone: 'UTC' }).format(Date.UTC(p.y, p.m - 1, p.d, 12)); },
  hour(h) { return new Intl.DateTimeFormat(S.settings.locale, { hour: 'numeric', hourCycle: S.settings.timeFormat === '12' ? 'h12' : 'h23', timeZone: 'UTC' }).format(Date.UTC(2026, 0, 1, h)); },
  weekdayShort(i) { return new Intl.DateTimeFormat(S.settings.locale, { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + i, 12)); }, // 0 = Monday
  monthName(m, y) { return new Intl.DateTimeFormat(S.settings.locale, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(y || 2026, m - 1, 15)); }
};
export function whenText(inst) {
  const e = inst.ev;
  if (e.allDay) {
    const days = Math.round((inst.end - inst.start) / 86400000);
    return days > 1 ? `${fmt.dayStr(e.start === inst.key ? e.start : inst.key, { weekday: 'short', day: 'numeric', month: 'short' })} – ${days} days · all day` : `${fmt.dayStr(inst.key, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · all day`;
  }
  const same = fmt.date(inst.start, { day: 'numeric', month: 'numeric', year: 'numeric' }) === fmt.date(inst.end - 1, { day: 'numeric', month: 'numeric', year: 'numeric' });
  return same ? `${fmt.date(inst.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${fmt.time(inst.start)} – ${fmt.time(inst.end)}`
    : `${fmt.date(inst.start)} ${fmt.time(inst.start)} – ${fmt.date(inst.end)} ${fmt.time(inst.end)}`;
}

// ---------------- local-date arithmetic ----------------
export function addDays(str, n) { const p = parseLocal(str); const q = fromDayNum(dayNum(p.y, p.m, p.d) + n); return localString(q.y, q.m, q.d); }
export function addMonths(str, n) { const p = parseLocal(str); const ym = p.y * 12 + p.m - 1 + n; const y = Math.floor(ym / 12), m = ym % 12 + 1; return localString(y, m, Math.min(p.d, new Date(Date.UTC(y, m, 0)).getUTCDate())); }
export function weekStartOf(str) { const p = parseLocal(str); const n = dayNum(p.y, p.m, p.d); const ws = (S.settings.weekStart + 6) % 7; return addDays(str, -((weekday(n) - ws + 7) % 7)); }
export const dayStartMs = str => { const p = parseLocal(str); return zonedToMs(p.y, p.m, p.d, 0, 0, 0, tz()); };
export function isoWeek(str) { const p = parseLocal(str); const d = new Date(Date.UTC(p.y, p.m - 1, p.d)); const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd + 3); const fy = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return 1 + Math.round(((d - fy) / 86400000 - 3 + ((fy.getUTCDay() + 6) % 7)) / 7); }

// ---------------- the instances shown ----------------
export function allEvents() {
  const out = [];
  for (const c of visibleCalendars()) if (!c.archived) for (const e of S.events[c.id] || []) out.push({ ...e, calendarId: c.id });
  if (!S.settings.hidden.__invited) for (const e of S.invited) out.push({ ...e, invited: true });
  return out;
}
export function instancesIn(fromMs, toMs) { return expandAll(allEvents(), fromMs, toMs); }
export function colourOf(ev) { if (ev.colour) return ev.colour; if (ev.invited) return '#7048e8'; const c = calById(ev.calendarId); return c ? c.colour : '#495057'; }

// ---------------- the back end ----------------
export async function call(op, payload) {
  try { return await S.backend.call(op, payload); }
  catch (e) {
    if (e.code === 'auth_expired' || e.code === 'auth_required') { await signOut(true); toast('Your session has ended. Please sign in again.'); }
    throw e;
  }
}
/** A change to events: sent at once, or kept in the outbox while offline. */
export async function change(op, payload, optimistic) {
  if (optimistic) optimistic();
  render();
  try { const r = await call(op, payload); await sync(true); return r; }
  catch (e) {
    if (e.code === 'offline' && S.mode === 'cloud') {
      S.outbox.push({ op, payload, at: Date.now() }); await kv.set('outbox', S.outbox); await saveCache();
      toast('Offline: the change is kept and will be sent when the connection returns.'); render(); return null;
    }
    if (e.code === 'conflict') toast('Someone else changed this event meanwhile; their version is shown.');
    else toast(e.message || 'The change could not be made.');
    await sync(true); throw e;
  }
}
async function flushOutbox() {
  if (!S.outbox.length || S.mode !== 'cloud') return;
  const pending = [...S.outbox];
  for (const item of pending) {
    try { await S.backend.call(item.op, item.payload); S.outbox.shift(); }
    catch (e) { if (e.code === 'offline') break; S.outbox.shift(); toast(`A change made offline was refused: ${e.message}`); }
  }
  await kv.set('outbox', S.outbox);
  if (!S.outbox.length && pending.length) toast('Changes made offline have been sent.');
}

async function saveCache() {
  await kv.set('cache:' + S.mode, { user: S.user, calendars: S.calendars, events: S.events, invited: S.invited, teams: S.teams, lastSync: S.lastSync });
}
async function loadCache() {
  const c = await kv.get('cache:' + S.mode);
  if (c) Object.assign(S, { user: c.user || S.user, calendars: c.calendars || [], events: c.events || {}, invited: c.invited || [], teams: c.teams || [], lastSync: c.lastSync || null });
}

/** Bring calendars, events, teams and the inbox up to date. */
export async function sync(quiet = false) {
  if (!S.backend || S.syncing) return;
  S.syncing = true; setStatus();
  try {
    await flushOutbox();
    const cals = await S.backend.call('calendar.list', {});
    const known = cals.filter(c => S.events[c.id] && S.lastSync), fresh = cals.filter(c => !(S.events[c.id] && S.lastSync));
    const started = new Date(Date.now() - 2000).toISOString().slice(0, 19) + 'Z';
    if (fresh.length) {
      const r = await S.backend.call('event.list', { calendarIds: fresh.map(c => c.id) });
      for (const [id, v] of Object.entries(r.calendars)) S.events[id] = v.events;
      S.invited = r.invited || [];
    }
    if (known.length) {
      const r = await S.backend.call('event.list', { calendarIds: known.map(c => c.id), since: S.lastSync });
      for (const [id, v] of Object.entries(r.calendars)) {
        const map = new Map((S.events[id] || []).map(e => [e.id, e]));
        for (const e of v.events) map.set(e.id, e);
        for (const g of v.deleted || []) map.delete(g);
        S.events[id] = [...map.values()];
      }
      if (S.mode === 'cloud') { const inv = await S.backend.call('event.list', { calendarIds: ['__none__'] }); S.invited = inv.invited || []; }
    }
    for (const id of Object.keys(S.events)) if (!cals.find(c => c.id === id)) delete S.events[id];
    S.calendars = cals;
    if (S.mode === 'cloud') {
      const [me, teams, inbox] = await Promise.all([S.backend.call('account.me', {}), S.backend.call('team.list', {}), S.backend.call('inbox.list', {})]);
      S.user = me; S.unread = me.unread || 0; S.teams = teams; S.inbox = inbox;
    }
    S.lastSync = started; S.online = true;
    await saveCache();
    render();
    D.scheduleReminders();
  } catch (e) {
    if (e.code === 'offline') { S.online = false; if (!quiet) toast('Offline: showing the calendar as last synchronised.'); }
    else if (!(e instanceof ApiError) || !['auth_expired', 'auth_required'].includes(e.code)) { if (!quiet) toast(e.message); console.error(e); }
    if (e.code === 'auth_expired' || e.code === 'auth_required') await signOut(true);
  } finally { S.syncing = false; setStatus(); }
}

// ---------------- signing in and out ----------------
export async function useCloud(token, user) {
  const url = await kv.get('kernelUrl', KERNEL_URL);
  S.backend = new CloudBackend(url, token); S.mode = 'cloud';
  await kv.set('session', { mode: 'cloud', token });
  if (user) S.user = user;
  await startApp();
}
export async function useDevice() {
  S.backend = new DeviceBackend(); S.mode = 'device';
  await kv.set('session', { mode: 'device' });
  const d = await S.backend.load(); S.user = d.user;
  await startApp();
}
export async function signOut(silent = false) {
  if (S.mode === 'cloud' && !silent) { try { await S.backend.call('account.logout', {}); } catch { } }
  if (S.mode) await kv.del('cache:' + S.mode);
  await kv.del('session'); await kv.set('outbox', []);
  Object.assign(S, { backend: null, mode: null, user: null, calendars: [], events: {}, invited: [], teams: [], inbox: [], lastSync: null, outbox: [] });
  showAuth();
}

async function startApp() {
  S.outbox = await kv.get('outbox', []);
  await loadCache();
  applySettings(S.user && S.user.settings);
  readHash();
  buildFrame();
  render();
  await sync();
  if (S.mode === 'cloud') D.uploadPending();
  if (S.mode === 'device') render();
}

export function applySettings(saved) {
  S.settings = { ...DEFAULT_SETTINGS, ...(saved || {}), hidden: { ...((saved && saved.hidden) || {}) } };
  const th = S.settings.theme;
  document.documentElement.dataset.theme = th === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : th;
  if (!S.view) S.view = S.settings.defaultView;
}
export async function saveSettings(patch) {
  S.settings = { ...S.settings, ...patch };
  applySettings(S.settings);
  render();
  try { await call('account.update', { settings: S.settings }); } catch (e) { if (e.code !== 'offline') toast(e.message); }
}

// ---------------- the page's frame ----------------
const VIEWS = [['day', 'Day', 'd'], ['3day', '3 days', 'x'], ['week', 'Week', 'w'], ['month', 'Month', 'm'], ['year', 'Year', 'y'], ['agenda', 'Agenda', 'a']];

function brand() {
  return `<a class="brand" href="#" aria-label="CCN Calendar, today"><span class="tile">CCN</span><span class="brand-name"><b>Calendar</b></span></a>`;
}
export function footer() {
  return `<footer class="foot"><span>© Computational Classnotes · CC BY-NC-SA 4.0</span><span>CCN Calendar ${RELEASE} · build ${APP_BUILD} · updated ${APP_UPDATED}</span>
    <span><a href="docs/user-guide.html" target="_blank" rel="noopener">User guide</a> · <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></span></footer>`;
}

function buildFrame() {
  $('#app').innerHTML = `
  <header class="topbar">
    <button class="icon-btn only-narrow" id="menuBtn" aria-label="Menu">☰</button>
    ${brand()}
    <button class="btn" id="todayBtn" title="Today (t)">Today</button>
    <div class="nav"><button class="icon-btn" id="prevBtn" aria-label="Previous (←)">‹</button><button class="icon-btn" id="nextBtn" aria-label="Next (→)">›</button></div>
    <h1 id="title" class="title"></h1>
    <div class="grow"></div>
    <div class="search"><input id="searchBox" type="search" placeholder="Search (/)" aria-label="Search events"></div>
    <select id="viewSel" class="btn" aria-label="View">${VIEWS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <span id="status" class="status" title=""></span>
    <button class="icon-btn" id="inboxBtn" aria-label="Inbox">🔔<span id="badge" class="badge" hidden></span></button>
    <button class="avatar" id="meBtn" aria-label="Account and settings"></button>
  </header>
  <div class="body">
    <aside class="side" id="side">
      <button class="btn primary create" id="createBtn">＋ Create</button>
      <div id="mini"></div>
      <div id="calList"></div>
      ${footer()}
    </aside>
    <main id="main" class="main" tabindex="-1"></main>
  </div>
  <button class="fab only-narrow" id="fab" aria-label="Create an event">＋</button>`;
  $('#todayBtn').onclick = () => go(todayStr());
  $('#prevBtn').onclick = () => step(-1);
  $('#nextBtn').onclick = () => step(1);
  $('#viewSel').onchange = e => setView(e.target.value);
  $('#createBtn').onclick = $('#fab').onclick = () => D.newEvent();
  $('#inboxBtn').onclick = () => D.inboxDialog();
  $('#meBtn').onclick = e => accountMenu(e.currentTarget);
  $('#menuBtn').onclick = e => { e.stopPropagation(); $('#side').classList.toggle('open'); };
  // on phones the side panel closes when anything outside it is touched
  document.addEventListener('pointerdown', e => { const sd = $('#side'); if (sd && sd.classList.contains('open') && !sd.contains(e.target) && !e.target.closest('#menuBtn')) sd.classList.remove('open'); });
  $('.brand').onclick = e => { e.preventDefault(); go(todayStr()); };
  $('#searchBox').addEventListener('input', e => D.searchResults(e.target.value));
  $('#searchBox').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; D.searchResults(''); e.target.blur(); } });
}

function accountMenu(btn) {
  const items = [
    { label: 'Settings', run: () => D.settingsDialog() },
    ...(S.mode === 'cloud' ? [{ label: 'Teams', run: () => D.teamsDialog() }, { label: 'Find a time', run: () => D.findTimeDialog() }] : []),
    { label: 'New calendar', run: () => D.calendarDialog(null) },
    { label: 'Import .ics', run: () => D.importDialog() },
    { label: 'Print', run: () => window.print() },
    { label: 'Keyboard shortcuts', run: () => D.shortcutsDialog() },
    '-',
    ...(S.mode === 'device' ? [{ label: 'Create an account…', run: () => signOut(true) }] : [{ label: 'Sign out', run: () => signOut() }])
  ];
  popMenu(btn, items);
}

export function setStatus() {
  const s = $('#status'); if (!s) return;
  const pend = S.outbox.length;
  s.className = 'status ' + (S.syncing ? 'busy' : !S.online ? 'off' : pend ? 'pend' : 'ok');
  s.textContent = S.syncing ? '⟳' : !S.online ? 'Offline' : pend ? `${pend} to send` : '';
  s.title = S.mode === 'device' ? 'Kept on this device only' : S.lastSync ? 'Synchronised ' + new Date(S.lastSync).toLocaleString(S.settings.locale) : '';
}

export function render() {
  if (!$('#main')) return;
  $('#viewSel').value = S.view;
  $('#title').textContent = titleText();
  const me = $('#meBtn'); me.textContent = ((S.user && S.user.name) || '?').trim().slice(0, 1).toUpperCase();
  me.title = S.user ? `${S.user.name}${S.user.email ? ' · ' + S.user.email : ''}` : '';
  const unread = S.inbox.filter(i => !i.read).length;
  $('#badge').hidden = !unread; $('#badge').textContent = unread;
  $('#inboxBtn').hidden = S.mode !== 'cloud';
  renderMini(); renderCalList(); renderView($('#main')); setStatus();
  writeHash();
}

function titleText() {
  const d = S.date, p = parseLocal(d);
  switch (S.view) {
    case 'day': return fmt.dayStr(d, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
    case 'month': return `${fmt.monthName(p.m, p.y)} ${p.y}`;
    case 'year': return String(p.y);
    case 'agenda': return 'Agenda from ' + fmt.dayStr(d, { day: 'numeric', month: 'short', year: 'numeric' });
    default: {
      const { days } = viewRange(); const a = parseLocal(days[0]), b = parseLocal(days[days.length - 1]);
      return a.m === b.m ? `${fmt.monthName(a.m, a.y)} ${a.y}` : a.y === b.y ? `${fmt.dayStr(days[0], { month: 'short' })} – ${fmt.dayStr(days[days.length - 1], { month: 'short' })} ${a.y}`
        : `${fmt.dayStr(days[0], { month: 'short', year: 'numeric' })} – ${fmt.dayStr(days[days.length - 1], { month: 'short', year: 'numeric' })}`;
    }
  }
}

export let miniMonth = null;
function renderMini() {
  const box = $('#mini'); if (!box) return;
  const base = miniMonth || S.date.slice(0, 7) + '-01';
  const p = parseLocal(base), first = localString(p.y, p.m, 1), start = weekStartOf(first);
  const today = todayStr();
  const busy = new Set(instancesIn(dayStartMs(start), dayStartMs(addDays(start, 42))).map(i => fmt.date(i.start, { year: 'numeric', month: '2-digit', day: '2-digit' })));
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), q = parseLocal(d);
    const key = fmt.date(dayStartMs(d) + 3600000, { year: 'numeric', month: '2-digit', day: '2-digit' });
    cells += `<button class="md ${q.m !== p.m ? 'out' : ''} ${d === today ? 'today' : ''} ${d === S.date ? 'sel' : ''} ${busy.has(key) ? 'has' : ''}" data-d="${d}" aria-label="${fmt.dayStr(d)}">${q.d}</button>`;
  }
  box.innerHTML = `<div class="mini"><div class="mini-head"><b>${fmt.monthName(p.m, p.y)} ${p.y}</b><span><button class="icon-btn sm" data-mm="-1" aria-label="Previous month">‹</button><button class="icon-btn sm" data-mm="1" aria-label="Next month">›</button></span></div>
    <div class="mini-grid">${[0, 1, 2, 3, 4, 5, 6].map(i => `<span class="mw">${fmt.weekdayShort((S.settings.weekStart + 6 + i) % 7).slice(0, 2)}</span>`).join('')}${cells}</div></div>`;
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mm) { miniMonth = addMonths(base, +b.dataset.mm); renderMini(); }
    if (b.dataset.d) { miniMonth = null; go(b.dataset.d); $('#side').classList.remove('open'); }
  };
}

function renderCalList() {
  const box = $('#calList'); if (!box) return;
  const mine = S.calendars.filter(c => !c.teamId && c.role === 'owner'), shared = S.calendars.filter(c => !c.teamId && c.role !== 'owner');
  const row = c => `<div class="cal-row"><label><input type="checkbox" data-cal="${c.id}" ${S.settings.hidden[c.id] ? '' : 'checked'} style="--c:${c.colour}"><span class="cal-name">${esc(c.name)}</span></label>
      <button class="icon-btn sm" data-calmenu="${c.id}" aria-label="Options for ${esc(c.name)}">⋯</button></div>`;
  let html = `<h3>My calendars <button class="icon-btn sm" id="addCal" aria-label="New calendar">＋</button></h3>${mine.map(row).join('')}`;
  if (shared.length) html += `<h3>Shared with me</h3>${shared.map(row).join('')}`;
  for (const t of S.teams) {
    const tc = S.calendars.filter(c => c.teamId === t.id);
    html += `<h3>${esc(t.name)} <button class="icon-btn sm" data-team="${t.id}" aria-label="Team ${esc(t.name)}">⚙</button></h3>${tc.map(row).join('') || '<p class="muted small">No team calendars yet.</p>'}`;
  }
  if (S.invited.length) html += `<h3>Other</h3><div class="cal-row"><label><input type="checkbox" data-cal="__invited" ${S.settings.hidden.__invited ? '' : 'checked'} style="--c:#7048e8"><span class="cal-name">Invitations</span></label></div>`;
  if (S.mode === 'cloud') html += `<div class="side-links"><button class="btn link" id="teamsLink">Teams</button><button class="btn link" id="findLink">Find a time</button></div>`;
  else html += `<p class="muted small device-note">These calendars are kept on this device only. <button class="btn link" id="toCloud">Create an account</button> to share them and use them anywhere.</p>`;
  box.innerHTML = html;
  box.onchange = e => { const id = e.target.dataset.cal; if (id) { const hidden = { ...S.settings.hidden }; if (e.target.checked) delete hidden[id]; else hidden[id] = true; saveSettings({ hidden }); } };
  box.onclick = e => {
    const m = e.target.closest('[data-calmenu]'); if (m) D.calendarMenu(m, calById(m.dataset.calmenu));
    const t = e.target.closest('[data-team]'); if (t) D.teamsDialog(t.dataset.team);
    if (e.target.id === 'addCal') D.calendarDialog(null);
    if (e.target.id === 'teamsLink') D.teamsDialog();
    if (e.target.id === 'findLink') D.findTimeDialog();
    if (e.target.id === 'toCloud') signOut(true);
  };
}

// ---------------- navigation ----------------
export function go(date, view) { S.date = date; if (view) S.view = view; miniMonth = null; render(); }
export function setView(v) { S.view = v; render(); }
export function step(n) {
  const v = S.view;
  S.date = v === 'month' ? addMonths(S.date, n) : v === 'year' ? addMonths(S.date, 12 * n) : addDays(S.date, n * ({ day: 1, '3day': 3, week: 7, agenda: 30 }[v] || 7));
  miniMonth = null; render();
}
function readHash() {
  const m = location.hash.match(/^#\/(day|3day|week|month|year|agenda)\/(\d{4}-\d{2}-\d{2}|today)/);
  if (m) { S.view = m[1]; S.date = m[2] === 'today' ? todayStr() : m[2]; } else { S.view = S.settings.defaultView || 'week'; S.date = todayStr(); }
  if (innerWidth < 700 && S.view === 'week' && !m) S.view = '3day';
}
function writeHash() { const h = `#/${S.view}/${S.date}`; if (location.hash !== h) history.replaceState(null, '', h); }

// ---------------- the sign-in page ----------------
export async function showAuth(tab = 'signin') {
  let info = null;
  const url = await kv.get('kernelUrl', KERNEL_URL);
  const probe = new CloudBackend(url, '');
  $('#app').innerHTML = `<div class="auth">
    <div class="auth-card">
      <div class="auth-brand"><span class="tile big">CCN</span><div><div class="wordmark"><span class="c1">Computational</span> <span class="c2">Classnotes</span></div><h1>CCN Calendar</h1></div></div>
      <p class="muted">Calendars for yourself and for teams, on every device.</p>
      <div class="tabs" role="tablist"><button role="tab" data-tab="signin">Sign in</button><button role="tab" data-tab="register">Create account</button></div>
      <form id="authForm" class="stack" autocomplete="on">
        <label data-only="register">Name <input name="name" autocomplete="name" maxlength="200"></label>
        <label>Email <input name="email" type="email" autocomplete="email" required maxlength="254"></label>
        <label>Password <input name="password" type="password" required minlength="10" maxlength="200" autocomplete="current-password"></label>
        <label data-only="register" id="codeRow" hidden>Sign-up code <input name="signupCode" autocomplete="off"></label>
        <p class="small muted" data-only="register">At least 10 characters. By creating an account you agree to the <a href="privacy.html" target="_blank" rel="noopener">privacy notice</a>.</p>
        <button class="btn primary" type="submit" id="authGo">Sign in</button>
        <p class="error" id="authErr" role="alert"></p>
      </form>
      <div class="or"><span>or</span></div>
      <button class="btn" id="deviceBtn">Use on this device only, without an account</button>
      <p class="small muted center" id="kernelState"></p>
    </div>
    ${footer()}
  </div>`;
  const setTab = t => {
    tab = t;
    $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    $$('[data-only=register]').forEach(el => el.hidden = t !== 'register' || (el.id === 'codeRow' && !(info && info.registration === 'code')));
    $('#authGo').textContent = t === 'register' ? 'Create account' : 'Sign in';
    $('#authForm').password.autocomplete = t === 'register' ? 'new-password' : 'current-password';
  };
  $$('[data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
  setTab(tab);
  $('#deviceBtn').onclick = () => useDevice();
  probe.call('info', {}).then(i => { info = i; S.info = i; $('#kernelState').textContent = `Service ${i.release} · registration ${i.registration}`; setTab(tab); })
    .catch(e => { $('#kernelState').textContent = e.code === 'offline' ? 'The calendar service cannot be reached just now.' : e.message; });
  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, err = $('#authErr'); err.textContent = '';
    $('#authGo').disabled = true;
    try {
      const device = navigator.userAgent.match(/(Android|iPhone|iPad|Mac OS X|Windows|Linux)/)?.[1] || 'browser';
      const payload = { email: f.email.value, password: f.password.value, device };
      if (tab === 'register') Object.assign(payload, { name: f.name.value, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, signupCode: f.signupCode.value });
      const r = await probe.call(tab === 'register' ? 'account.register' : 'account.login', payload);
      await useCloud(r.token, r.user);
    } catch (ex) { err.textContent = ex.message; }
    finally { const b = $('#authGo'); if (b) b.disabled = false; }
  };
}

// ---------------- keyboard ----------------
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (closeTopModal()) return; document.querySelectorAll('.popmenu,.popover').forEach(m => m.remove()); $('#side') && $('#side').classList.remove('open'); return; }
  if (!S.mode || anyModal() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  const k = e.key;
  const v = VIEWS.find(x => x[2] === k);
  if (v) { setView(v[0]); e.preventDefault(); }
  else if (k === 't') go(todayStr());
  else if (k === 'ArrowLeft' || k === 'k' || k === 'p') step(-1);
  else if (k === 'ArrowRight' || k === 'j' || k === 'n') step(1);
  else if (k === 'c') { D.newEvent(); e.preventDefault(); }
  else if (k === '/') { $('#searchBox').focus(); e.preventDefault(); }
  else if (k === '?') D.shortcutsDialog();
  else if (k === 'r') sync();
});

// ---------------- start ----------------
window.addEventListener('online', () => { S.online = true; sync(true); });
window.addEventListener('offline', () => { S.online = false; setStatus(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(true); });
setInterval(() => { if (document.visibilityState === 'visible' && S.mode) sync(true); }, 60000);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applySettings(S.settings));

async function boot() {
  const q = new URLSearchParams(location.search);
  if (q.get('kernel')) await kv.set('kernelUrl', q.get('kernel'));
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !q.has('nosw')) navigator.serviceWorker.register('sw.js').catch(() => { });
  const s = await kv.get('session');
  if (s && s.mode === 'device') return useDevice();
  if (s && s.mode === 'cloud' && s.token) return useCloud(s.token);
  showAuth();
}
boot();
