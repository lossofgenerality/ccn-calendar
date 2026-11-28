# CCN Calendar · Architecture and decisions

*Release CAL 1.0a1 · last updated 28 November 2026, 15:00 UTC*

By Dara O Shayda and Hikari Noor Hoshino (星野ヌール)
AI System Programming Laboratory

## 1. Outline

```
 Browser or installed app (PWA)                              Wolfram Cloud (ccn2)
 ┌──────────────────────────────────────┐   POST op + token   ┌───────────────────────────────┐
 │ index.html · js/app.js (state, sync) │ ──────────────────► │ CCNCalendarKernel (APIFunction)│
 │ js/views.js   day/3 days/week/month/ │   JSON answers      │  accounts · sessions · roles   │
 │               year/agenda, dragging  │ ◄────────────────── │  calendars · events · rules    │
 │ js/dialogs.js editor, sharing, teams │                     │  teams · inbox · free/busy     │
 │ js/recur.js   zones and recurrence   │   GET ics.feed      │  iCalendar export and feeds    │
 │ js/ics.js     .ics in and out        │ ◄── other calendar  │                               │
 │ js/api.js     Cloud / Device back end│     applications    │  private objects CCNCalendar/… │
 │ IndexedDB     cache · outbox · device│                     └───────────────────────────────┘
 │ sw.js         offline · notifications│
 └──────────────────────────────────────┘
```

1. **All internal operations run in the Wolfram Cloud,** as the project requires: the page holds only a cache, the outbox of offline changes, and (by choice of the user) calendars kept on the device alone.
2. **One interface for two back ends** (`js/api.js`): `CloudBackend` posts each operation to the kernel; `DeviceBackend` answers the subset that makes sense without an account, in the same form, so the interface code does not distinguish them.

## 2. Decisions

1. **Mobile builds: an installable web app (PWA), not separate native builds, for this release.**
   1.1. It installs from the browser on Android, iPhone and iPad, Windows, macOS, Linux and ChromeOS, opens in its own window, works offline and shows notifications; one code base serves every device, and every release reaches every device at once.
   1.2. Native store builds (for example by wrapping the same page with Capacitor, or as a Trusted Web Activity for Google Play) would add store accounts, signing keys, review and fees, for little that the PWA cannot already do here. They remain possible later without changing the page.
   1.3. **What a PWA cannot yet do well:** reminders when the app has been fully closed. That needs Web Push (a push service and signed messages), noted for a later release (section 4).
2. **No build step and no framework.** Plain ES modules, about 2300 lines, self-hosted fonts (IBM Plex Sans, Bricolage Grotesque, under the SIL Open Font License, in `fonts/`). Nothing is loaded from a third party, which also keeps the page clear of the GDPR concerns of remote fonts and scripts.
3. **Time.** Events keep wall-clock times with an IANA zone; instants are computed from them. Repeating events therefore keep their local time through summer-time changes. The page and the kernel apply the same rule engine and are tested on the same cases.
4. **Repeating events** follow RFC 5545: a series, left-out occurrences (`exdates`), and changed occurrences (separate events with `recurringEventId` and `originalStart`). "This and following" splits a series in two.
5. **Storage.** One private object per calendar holds its events; a change reads, alters and writes it back. Simple and quick for calendars of thousands of events; the limit is concurrent writes to the same calendar (section 4).
6. **Security.**
   6.1. Passwords: `GenerateDerivedKey` (scrypt) in the kernel; never stored or logged in clear.
   6.2. Sessions: 256-bit random tokens; the kernel keeps only their SHA-256; 30 days; listable and revocable; a password change ends the others; ten failed sign-ins lock the account for 15 minutes.
   6.3. Subscription links: 256-bit tokens, hashed, revocable.
   6.4. Every operation checks the caller's role on the calendar or team; a calendar the caller may not see answers "not found".
   6.5. The page: a strict Content-Security-Policy, no inline scripts, all text escaped before display, `no-referrer`.
7. **Deletion.** The kernel never deletes a cloud object (owner's first regulation for the Cloud): it overwrites, and lists emptied objects in `CCNCalendar/erasures` for the owner.
8. **Synchronisation.** The page loads every event of a calendar once, then asks only for changes (`event.list` with `since`), every minute while visible and whenever it regains focus or the connection. Deletions travel as tombstones.
9. **Offline.** The service worker caches the page (network first, so that a new release is seen at once). Changes made offline wait in an outbox in IndexedDB and are sent in order; a conflict keeps the other person's version and says so.

## 3. Features in this release

1. **Views:** day, 3 days, week (with or without weekends), month, year, agenda; mini month; ISO week numbers; working hours; the present-time line.
2. **Events:** all-day and multi-day; time zones per event; repeating (daily, weekly on days, monthly by day or by nth weekday, yearly; interval; until or count; left-out and changed occurrences; this / this and following / all); location, description with links; colour; status; busy or free; private; several reminders; guests with answers.
3. **Interaction:** drag to create, move and resize; drag between days in the month view; undo of deletions; search; keyboard shortcuts; print; dark theme; date languages; 12- or 24-hour clocks; week start.
4. **Calendars:** several per person, colours, show or hide, archive and restore; sharing by email at four levels; subscription addresses (full or busy only); iCalendar import and export.
5. **Teams:** owners, admins, members; invitations; team calendars with a chosen member role; finding a time across members.
6. **Inbox:** event and team invitations, shared calendars, answers.
7. **Accounts:** registration (open, by code, or closed), sign-in, sessions, password change, data export, erasure; use without an account on one device, and moving those calendars to an account.
8. **Installable** on every platform; works offline; reminders as notifications.

## 4. Noted for later releases

1. **Web Push** for reminders when the app is closed, and email for invitations to people without an account (both need an outside service, which first needs its own entry in Rules and laws).
2. **A per-event store,** or write locks, so that simultaneous changes to one calendar cannot overwrite each other.
3. **CalDAV,** so that other calendar applications can write as well as read.
4. **Resource calendars** (rooms, equipment) with booking rules; working-location and out-of-office events; appointment pages.
5. **Translations** of the interface itself (dates are already shown in the chosen language).
6. **Two-factor sign-in and passkeys.**

---
© Computational Classnotes · CC BY-NC-SA 4.0
