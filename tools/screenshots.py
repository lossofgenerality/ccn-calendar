#!/usr/bin/env python3
"""Take the screenshots in docs/screenshots/ with headless Chrome (Playwright).

   python3 tools/screenshots.py        (serves the repository itself on a local port)

   The clock is set to Wednesday 2 December 2026, 10:20 in Dublin. Two runs:
   1. "This device only": calendars made through the page's own DeviceBackend.
   2. With an account: the kernel's answers come from a stand-in (STAND-IN below), with invented people
      at example.org, so that teams, sharing and the inbox can be shown before the kernel is deployed.
© Computational Classnotes · CC BY-NC-SA 4.0
"""
import asyncio, json, base64, pathlib, threading, functools, http.server, urllib.parse, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
PORT = 8767
TZ = "Europe/Dublin"
NOW = "2026-12-02T10:20:00Z"

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=str(ROOT))
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

# ---------- the sample calendars ----------
def ev(i, title, start, end, **k):
    e = {"id": f"ev{i:04d}", "title": title, "start": start, "end": end, "timezone": TZ, "allDay": len(start) == 10,
         "rrule": None, "exdates": [], "description": "", "location": "", "url": "", "colour": "", "status": "confirmed",
         "visibility": "default", "busy": len(start) != 10, "reminders": [10], "attendees": [], "recurringEventId": None,
         "originalStart": None, "rev": 1, "created": "2026-11-20T10:00:00Z", "updated": "2026-11-20T10:00:00Z", "createdBy": "usrA", "updatedBy": "usrA"}
    e.update(k); return e

WD = ["MO", "TU", "WE", "TH", "FR"]
PERSONAL = [
    ev(1, "Stand-up", "2026-11-30T09:00", "2026-11-30T09:15", rrule={"freq": "WEEKLY", "interval": 1, "byDay": WD, "byMonthDay": [], "byMonth": [], "count": None, "until": None}),
    ev(2, "Laplacian Lab review", "2026-12-02T11:00", "2026-12-02T12:30", location="Room 2", description="Agenda: lesser-known properties; the software lab.\nNotes: https://example.org/notes"),
    ev(3, "Lunch", "2026-12-03T13:00", "2026-12-03T14:00", location="Canteen", busy=False),
    ev(4, "Gym", "2026-11-30T18:00", "2026-11-30T19:00", rrule={"freq": "WEEKLY", "interval": 1, "byDay": ["MO", "TH"], "byMonthDay": [], "byMonth": [], "count": None, "until": None}, colour="#0ca678"),
    ev(5, "Dentist", "2026-12-04T15:30", "2026-12-04T16:15", visibility="private", reminders=[60, 1440]),
    ev(6, "Wolfram Technology Conference", "2026-12-03", "2026-12-06", busy=False),
    ev(7, "Release CAL 1.0a1", "2026-12-01", "2026-12-02", colour="#a35206"),
    ev(8, "Monthly accounts", "2026-12-15T10:00", "2026-12-15T11:00", rrule={"freq": "MONTHLY", "interval": 1, "byDay": [], "byMonthDay": [15], "byMonth": [], "count": None, "until": None}),
    ev(9, "Concert", "2026-12-12T19:30", "2026-12-12T22:00", location="National Concert Hall"),
    ev(10, "Christmas Day", "2026-12-25", "2026-12-26", rrule={"freq": "YEARLY", "interval": 1, "byDay": [], "byMonthDay": [], "byMonth": [], "count": None, "until": None}, colour="#e03e3e"),
]
WORK = [
    ev(21, "Design review", "2026-12-01T14:00", "2026-12-01T15:30", location="Video call", attendees=[
        {"email": "sam@example.org", "name": "Sam Example", "status": "accepted", "optional": False},
        {"email": "kim@example.org", "name": "Kim Example", "status": "tentative", "optional": False},
        {"email": "lee@example.org", "name": "Lee Example", "status": "needsAction", "optional": True}]),
    ev(22, "Customer call", "2026-12-02T15:00", "2026-12-02T16:00", status="tentative"),
    ev(23, "Planning", "2026-12-02T11:30", "2026-12-02T12:00"),
    ev(24, "Deep work", "2026-12-04T10:00", "2026-12-04T12:00"),
    ev(25, "Quarterly report due", "2026-12-07", "2026-12-08"),
    ev(26, "Workshop", "2026-12-09T09:30", "2026-12-09T16:00", location="Lab 3"),
    ev(27, "1:1", "2026-12-03T10:00", "2026-12-03T10:30", rrule={"freq": "WEEKLY", "interval": 2, "byDay": ["TH"], "byMonthDay": [], "byMonth": [], "count": 6, "until": None}),
]
TEAM = [
    ev(41, "On call", "2026-11-30", "2026-12-01", colour=""),
    ev(42, "Lab cleaning", "2026-12-04T08:00", "2026-12-04T09:00"),
    ev(43, "Team retrospective", "2026-12-04T16:30", "2026-12-04T17:30", location="Room 1"),
]
SEMINAR = [ev(51, "Seminar: string diagrams", "2026-12-03T16:00", "2026-12-03T17:00", location="Lecture theatre")]
INVITED = [dict(ev(61, "Board meeting", "2026-12-01T10:00", "2026-12-01T11:00", attendees=[{"email": "alex@example.org", "name": "Alex Example", "status": "needsAction", "optional": False}]),
                calendarId="calX", calendarName="Board")]

def cal(cid, name, colour, role, team=None):
    return {"id": cid, "name": name, "colour": colour, "description": "", "timezone": TZ, "owner": "usrA" if role == "owner" else "usrB",
            "teamId": team, "teamRole": "editor", "role": role, "archived": False, "rev": 3, "eventCount": 3, "created": "2026-11-01T00:00:00Z", "updated": "2026-11-28T00:00:00Z"}

CALS = [cal("calP", "Personal", "#fa8f2b", "owner"), cal("calW", "Work", "#2b7bfa", "owner"),
        cal("calS", "Seminars", "#7048e8", "viewer"), cal("calT", "Lab rota", "#15803d", "editor", "teamL")]
EVENTS = {"calP": PERSONAL, "calW": WORK, "calS": SEMINAR, "calT": TEAM}
USER = {"id": "usrA", "email": "alex@example.org", "name": "Alex Example", "timezone": TZ, "settings": {}, "created": "2026-11-01T00:00:00Z", "unread": 2, "teams": ["teamL"]}
MEMBERS = [{"userId": "usrA", "role": "owner", "name": "Alex Example", "email": "alex@example.org"},
           {"userId": "usrB", "role": "admin", "name": "Sam Example", "email": "sam@example.org"},
           {"userId": "usrC", "role": "member", "name": "Kim Example", "email": "kim@example.org"},
           {"userId": "usrD", "role": "member", "name": "Lee Example", "email": "lee@example.org"}]
TEAMV = {"id": "teamL", "name": "Laboratory", "description": "The software laboratory", "owner": "usrA", "role": "owner", "members": MEMBERS, "calendars": ["calT"],
         "pending": [{"email": "new.colleague@example.org", "role": "member", "invited": "2026-11-30T09:00:00Z"}], "created": "2026-11-01T00:00:00Z"}
INBOX = [
    {"id": "in1", "type": "event.invite", "calendarId": "calX", "eventId": "ev0061", "title": "Board meeting", "start": "2026-12-01T10:00", "end": "2026-12-01T11:00", "timezone": TZ, "allDay": False,
     "from": {"name": "Sam Example", "email": "sam@example.org"}, "created": "2026-11-30T08:12:00Z", "read": False},
    {"id": "in2", "type": "team.invite", "teamId": "teamQ", "teamName": "Reading group", "role": "member", "from": {"name": "Kim Example", "email": "kim@example.org"}, "created": "2026-11-29T17:40:00Z", "read": False},
    {"id": "in3", "type": "calendar.shared", "calendarId": "calS", "calendarName": "Seminars", "role": "viewer", "from": {"name": "Lee Example", "email": "lee@example.org"}, "created": "2026-11-27T12:00:00Z", "read": True},
    {"id": "in4", "type": "event.response", "calendarId": "calW", "eventId": "ev0021", "title": "Design review", "status": "accepted", "from": {"name": "Sam Example", "email": "sam@example.org"}, "created": "2026-11-26T09:30:00Z", "read": True}]

def u(s):  # ISO UTC to Unix seconds
    import datetime
    return int(datetime.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())

def standin(op, p):
    """STAND-IN: fixed answers in the kernel's form (docs/api.md), for the screenshots only."""
    if op == "info": return {"release": "CAL 1.0a1", "version": "CCNCalendarKernel CAL 1.0a1", "registration": "open"}
    if op == "account.login": return {"token": "demo-token", "user": USER}
    if op == "account.me": return USER
    if op == "calendar.list": return CALS
    if op == "event.list":
        ids = p.get("calendarIds") or list(EVENTS)
        return {"calendars": {i: {"rev": 3, "role": next(c["role"] for c in CALS if c["id"] == i), "events": EVENTS[i] if not p.get("since") else [], "deleted": []} for i in ids if i in EVENTS},
                "invited": INVITED, "time": NOW}
    if op == "team.list": return [TEAMV]
    if op == "team.get": return TEAMV
    if op == "inbox.list": return INBOX
    if op in ("inbox.read", "inbox.dismiss", "account.update"): return {}
    if op == "calendar.members":
        return {"owner": {"userId": "usrA", "name": "Alex Example", "email": "alex@example.org"},
                "members": [{"userId": "usrB", "role": "editor", "name": "Sam Example", "email": "sam@example.org"}, {"userId": "usrC", "role": "freebusy", "name": "Kim Example", "email": "kim@example.org"}],
                "pending": [{"email": "guest@example.org", "role": "viewer", "invited": "2026-11-30T09:00:00Z"}], "teamId": None, "teamRole": "editor"}
    if op == "calendar.link.list": return [{"linkId": "3f9a1c2e7b40", "scope": "busy", "created": "2026-11-29T10:00:00Z"}]
    if op == "account.sessions": return [{"id": "a1b2c3d4e5f6", "label": "Mac OS X", "created": u("2026-11-20T09:00:00Z"), "expires": 0, "current": True},
                                         {"id": "0f9e8d7c6b5a", "label": "Android", "created": u("2026-11-25T18:00:00Z"), "expires": 0, "current": False}]
    if op == "freebusy.query":
        busy = {"alex@example.org": [["2026-12-03T09:00:00Z", "2026-12-03T09:15:00Z"], ["2026-12-03T10:00:00Z", "2026-12-03T10:30:00Z"], ["2026-12-03T13:00:00Z", "2026-12-03T14:00:00Z"]],
                "sam@example.org": [["2026-12-03T09:30:00Z", "2026-12-03T11:30:00Z"], ["2026-12-03T14:00:00Z", "2026-12-03T15:00:00Z"]],
                "kim@example.org": [["2026-12-03T12:00:00Z", "2026-12-03T13:00:00Z"], ["2026-12-03T15:30:00Z", "2026-12-03T17:00:00Z"]]}
        return {"from": 0, "to": 0, "people": {e: ({"status": "ok", "busy": [[u(a), u(b)] for a, b in busy[e]]} if e in busy else {"status": "unknown"}) for e in p.get("emails", [])}}
    return {}

async def route_kernel(route):
    form = urllib.parse.parse_qs(route.request.post_data or "")
    op = form.get("op", [""])[0]
    p = json.loads(base64.b64decode(form.get("payload_b64", ["e30="])[0]).decode() or "{}")
    await route.fulfill(status=200, content_type="application/json",
                        body=json.dumps({"ok": True, "op": op, "data": standin(op, p), "kernel": "stand-in", "time": NOW}),
                        headers={"Access-Control-Allow-Origin": "*"})

async def page_for(b, size, scale, dark=False, mobile=False):
    ctx = await b.new_context(viewport=size, device_scale_factor=scale, timezone_id=TZ, locale="en-GB", is_mobile=mobile, has_touch=mobile,
                              color_scheme="dark" if dark else "light")
    pg = await ctx.new_page()
    await pg.clock.set_fixed_time(NOW)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_" not in m.text else None)
    await pg.route("https://www.wolframcloud.com/**", route_kernel)
    return ctx, pg, errors

async def shot(pg, name, wait=350):
    await pg.wait_for_timeout(wait)
    await pg.screenshot(path=str(OUT / name))
    print("  ", name)

async def sign_in(pg, hash_="#/week/2026-12-02"):
    await pg.goto(f"http://127.0.0.1:{PORT}/?nosw{hash_}")
    await pg.fill("input[name=email]", "alex@example.org")
    await pg.fill("input[name=password]", "a long sample password")
    await pg.click("#authGo")
    await pg.wait_for_selector(".topbar")
    await pg.wait_for_timeout(600)

async def close_dialog(pg):
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)

async def main():
    threading.Thread(target=serve, daemon=True).start()
    all_errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        D = {"width": 1440, "height": 900}
        # ---------- desktop, with an account ----------
        ctx, pg, errs = await page_for(b, D, 2)
        await pg.goto(f"http://127.0.0.1:{PORT}/?nosw"); await pg.wait_for_selector("#authForm")
        await pg.fill("input[name=email]", "alex@example.org")
        await shot(pg, "desktop-signin.png")
        await sign_in(pg)
        await shot(pg, "desktop-week.png")
        await pg.click(".tg-ev:has-text('Laplacian Lab review')"); await shot(pg, "desktop-event-details.png"); await close_dialog(pg)
        await pg.click(".tg-ev:has-text('Laplacian Lab review')"); await pg.click("[data-edit]"); await shot(pg, "desktop-event-editor.png"); await close_dialog(pg)
        await pg.keyboard.press("m"); await shot(pg, "desktop-month.png")
        await pg.keyboard.press("d"); await shot(pg, "desktop-day.png")
        await pg.keyboard.press("y"); await shot(pg, "desktop-year.png")
        await pg.keyboard.press("a"); await shot(pg, "desktop-agenda.png")
        await pg.keyboard.press("w")
        await pg.click("#createBtn"); await pg.fill("#edForm input[name=title]", "Reading group"); await pg.select_option("#edForm select[name=freq]", "WEEKLY")
        await pg.check("#edForm input[value=TH]"); await pg.select_option("#edForm select[name=ends]", "count"); await shot(pg, "desktop-new-repeating-event.png"); await close_dialog(pg)
        await pg.click("[data-calmenu=calW]"); await shot(pg, "desktop-calendar-menu.png", 200)
        await pg.click(".popmenu button:has-text('Settings and sharing')"); await shot(pg, "desktop-calendar-sharing.png", 600); await close_dialog(pg)
        await pg.click("#inboxBtn"); await shot(pg, "desktop-inbox.png"); await close_dialog(pg)
        await pg.click("#teamsLink"); await pg.click("[data-open=teamL]"); await shot(pg, "desktop-teams.png", 600); await close_dialog(pg)
        await pg.click("#findLink"); await pg.fill("#ftForm textarea[name=people]", "alex@example.org, sam@example.org, kim@example.org")
        await pg.fill("#ftForm input[name=from]", "2026-12-03"); await pg.fill("#ftForm input[name=days]", "1"); await pg.click("#ftForm button.primary")
        await shot(pg, "desktop-find-a-time.png", 600); await close_dialog(pg)
        await pg.click("#meBtn"); await shot(pg, "desktop-account-menu.png", 200)
        await pg.click(".popmenu button:has-text('Settings')"); await shot(pg, "desktop-settings.png", 600); await close_dialog(pg)
        await pg.fill("#searchBox", "review"); await shot(pg, "desktop-search.png"); await pg.fill("#searchBox", "")
        await pg.keyboard.press("?"); await shot(pg, "desktop-shortcuts.png"); await close_dialog(pg)
        all_errors += errs; await ctx.close()
        # dark
        ctx, pg, errs = await page_for(b, D, 2, dark=True)
        await sign_in(pg); await shot(pg, "desktop-week-dark.png")
        await pg.keyboard.press("m"); await shot(pg, "desktop-month-dark.png")
        all_errors += errs; await ctx.close()
        # ---------- desktop, this device only ----------
        ctx, pg, errs = await page_for(b, D, 2)
        await pg.goto(f"http://127.0.0.1:{PORT}/?nosw#/week/2026-12-02"); await pg.click("#deviceBtn"); await pg.wait_for_selector(".topbar")
        await pg.evaluate("""async ([personal, work]) => {
            const { DeviceBackend } = await import('./js/api.js');
            const d = new DeviceBackend(); const cals = await d.call('calendar.list', {});
            const w = await d.call('calendar.create', { name: 'Work', colour: '#2b7bfa' });
            const strip = e => { const { id, rev, created, updated, createdBy, updatedBy, ...r } = e; return r; };
            await d.call('event.import', { calendarId: cals[0].id, events: personal.map(strip) });
            await d.call('event.import', { calendarId: w.id, events: work.map(strip) });
        }""", [PERSONAL, WORK])
        await pg.reload(); await pg.wait_for_selector(".tg-ev")
        await shot(pg, "desktop-device-week.png")
        all_errors += errs; await ctx.close()
        # ---------- tablet ----------
        ctx, pg, errs = await page_for(b, {"width": 820, "height": 1180}, 2, mobile=True)
        await sign_in(pg); await pg.select_option("#viewSel", "week"); await shot(pg, "tablet-week.png")
        all_errors += errs; await ctx.close()
        # ---------- phone ----------
        P = {"width": 390, "height": 844}
        ctx, pg, errs = await page_for(b, P, 3, mobile=True)
        await pg.goto(f"http://127.0.0.1:{PORT}/?nosw"); await pg.wait_for_selector("#authForm"); await shot(pg, "phone-signin.png")
        await sign_in(pg, "")
        await shot(pg, "phone-3day.png")
        await pg.select_option("#viewSel", "agenda"); await shot(pg, "phone-agenda.png")
        await pg.select_option("#viewSel", "month"); await shot(pg, "phone-month.png")
        await pg.select_option("#viewSel", "day"); await shot(pg, "phone-day.png")
        await pg.click("#menuBtn"); await shot(pg, "phone-menu.png", 400); await pg.keyboard.press("Escape")
        await pg.click(".tg-ev:has-text('Laplacian Lab review')"); await shot(pg, "phone-event-details.png"); await close_dialog(pg)
        await pg.click("#fab"); await shot(pg, "phone-event-editor.png"); await close_dialog(pg)
        await pg.click("#inboxBtn"); await shot(pg, "phone-inbox.png"); await close_dialog(pg)
        all_errors += errs; await ctx.close()
        ctx, pg, errs = await page_for(b, P, 3, dark=True, mobile=True)
        await sign_in(pg, "#/day/2026-12-02"); await shot(pg, "phone-day-dark.png")
        all_errors += errs; await ctx.close()
        await b.close()
    if all_errors:
        print("page errors:", *sorted(set(all_errors)), sep="\n  "); sys.exit(1)
    print("no page errors")

asyncio.run(main())
