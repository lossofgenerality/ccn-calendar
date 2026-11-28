# CCN Calendar · API reference

*Release CAL 1.0a1 · CCNCalendarKernel · last updated 28 November 2026, 15:00 UTC*

By Dara O Shayda and Hikari Noor Hoshino (星野ヌール)
AI System Programming Laboratory

Every internal operation of CCN Calendar runs in one Wolfram Cloud API, **CCNCalendarKernel**, released from `kernel/ff_ccncalendarkernel.nb`. The page and any other client call it in the same way. This document describes every call.

## 1. Calling the kernel

1. **Address:** `https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel`
2. **Method:** `POST`, with a form body (`application/x-www-form-urlencoded`). No preflight is needed from a browser.
3. **Fields:**
   3.1. `op`: the operation, for example `event.create`.
   3.2. `token`: the session token from `account.register` or `account.login`; empty for the public operations.
   3.3. `payload_b64`: the operation's arguments as a JSON object, UTF-8, Base64-encoded. In its place, `payload` may carry the plain JSON; `payload_b64` wins when both are sent.
4. **One exception:** `GET ?op=ics.feed&link=<link token>` returns an iCalendar feed (`text/calendar`), for other calendar applications to subscribe to.
5. **Every answer is JSON, with HTTP status 200:**
   5.1. Success: `{"ok": true, "op": "…", "data": …, "kernel": "CCNCalendarKernel CAL 1.0a1 · …", "time": "2026-11-28T15:00:00Z"}`.
   5.2. Refusal: `{"ok": false, "op": "…", "error": {"code": "…", "message": "…"}, "status": 404, "kernel": "…", "time": "…"}`. `status` is the HTTP status the refusal would have had; `message` is in plain English for showing to a person.
6. **Examples:**
   ```sh
   curl -s -X POST https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel -d op=ping
   curl -s -X POST https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel \
        -d op=account.login --data-urlencode 'payload={"email":"you@example.org","password":"…"}'
   ```
   ```js
   const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
   const body = new URLSearchParams({ op: 'event.list', token, payload_b64: b64(JSON.stringify({ from: '2026-12-01T00:00:00Z', to: '2026-12-08T00:00:00Z' })) });
   const answer = await (await fetch(KERNEL, { method: 'POST', body })).json();
   ```
   ```wolfram
   URLExecute[HTTPRequest["https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel",
     <|"Method" -> "POST", "Body" -> {"op" -> "ping"}|>], "RawJSON"]
   ```

## 2. Common forms

1. **Times.**
   1.1. *Local times* of events are wall-clock strings with an IANA zone beside them: `"2026-12-02T11:00"` with `"timezone": "Europe/Dublin"`; all-day events use dates, `"2026-12-02"`, and their `end` is the day *after* the last day (as in iCalendar).
   1.2. *Instants* (`from`, `to`, `since`) are ISO 8601 in UTC: `"2026-12-01T00:00:00Z"`; the `Z` and the seconds may be left out.
   1.3. `freebusy.query` answers in Unix seconds.
2. **The event object** (as stored and returned):

   | Field | Type | Meaning |
   |---|---|---|
   | `id` | string | `ev…`, set by the kernel |
   | `title` | string ≤ 300 | `"(No title)"` when empty |
   | `start`, `end` | local time | see 2.1; `end` defaults to one hour (one day) after `start` |
   | `allDay` | boolean | |
   | `timezone` | IANA zone | defaults to the calendar's |
   | `rrule` | object or null | the repeating rule, 2.3 |
   | `exdates` | list of local times | occurrences left out (the date alone also matches) |
   | `recurringEventId`, `originalStart` | string or null | set on a *changed occurrence*: the series it belongs to, and the occurrence it replaces |
   | `description` ≤ 20 000, `location` ≤ 500, `url` ≤ 2000 | string | |
   | `colour` | `"#rrggbb"` or `""` | `""` uses the calendar's colour |
   | `status` | `confirmed`, `tentative`, `cancelled` | |
   | `visibility` | `default`, `private` | private events show as "Busy" to anyone below editor |
   | `busy` | boolean | counted in free/busy; defaults to true, false for all-day events |
   | `reminders` | list of minutes before the start, 0 to 40 320 | at most 10 |
   | `attendees` | list of `{email, name, status, optional, comment?}` | `status`: `needsAction`, `accepted`, `declined`, `tentative`; at most 200 |
   | `rev` | integer | rises by one with each change |
   | `created`, `updated` | ISO UTC | |
   | `createdBy`, `updatedBy` | user id | |

3. **The repeating rule** (a subset of RFC 5545 RRULE):

   | Field | Values |
   |---|---|
   | `freq` | `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY` |
   | `interval` | 1 to 999 (every *n* days, weeks, …) |
   | `byDay` | weekly: `["MO","WE"]`; monthly: `["2TU"]` (second Tuesday), `["-1FR"]` (last Friday) |
   | `byMonthDay` | `[15]`, `[-1]` (the last day); a month without that day is skipped, as in RFC 5545 |
   | `byMonth` | yearly: `[3, 9]` |
   | `count` | 1 to 1000, or null |
   | `until` | a date, `"YYYY-MM-DD"`, inclusive, or null |

   3.1. The event's own `start` is always the first occurrence. Expansion is limited to 2000 occurrences per event. The page (`js/recur.js`) and the kernel (`calRuleDays`, `calOccurrences`) apply the same rules, and the tests check both against the same cases.
4. **Roles on a calendar,** lowest first: `freebusy` (busy times only), `viewer` (all details, except private events), `editor` (create, change and delete events), `manager` (also sharing and subscription addresses), `owner`. Team members have the calendar's `teamRole` (default `editor`); team owners and admins are managers of their team's calendars.
5. **Roles in a team:** `owner` (one), `admin`, `member`.
6. **The calendar object** (as listed): `id`, `name`, `colour`, `description`, `timezone`, `owner`, `teamId`, `teamRole`, `role` (the caller's), `archived`, `rev`, `eventCount`, `created`, `updated`.

## 3. Errors

| `code` | `status` | When |
|---|---|---|
| `bad_op` | 404 | the operation does not exist |
| `bad_payload` | 400 | the payload is not a JSON object, or not Base64 |
| `too_large` | 413 | the payload is over 2 000 000 characters |
| `auth_required` | 401 | the operation needs a token and none was sent |
| `auth_expired` | 401 | the session has ended, was signed out, or the account was erased |
| `bad_credentials` | 401 | wrong email or password |
| `locked` | 429 | ten failed sign-ins: locked for 15 minutes |
| `registration_closed`, `bad_signup_code` | 403 | registration is closed, or the code is wrong (2.1 of section 4) |
| `email_taken` | 409 | an account with that email exists |
| `weak_password` | 400 | fewer than 10 or more than 200 characters |
| `bad_email`, `bad_field`, `bad_time`, `bad_timezone`, `bad_rrule` | 400 | a field is missing or wrong; `message` says which |
| `not_found` | 404 | no such calendar, event, team, session or link, or one the caller may not see |
| `forbidden` | 403 | the caller's role does not allow it |
| `conflict` | 409 | `event.update` with a `baseRev` that is no longer current; the answer also carries `current`, the event as it now is |
| `quota` | 403 | a limit in section 4.2 is reached |

## 4. System

### 4.1. `ping` (public)
1. **Payload:** none.
2. **Returns:** `{kernel, release, time, storage, registration}`: which deployment is live, and whether its storage folder answers.

### 4.2. `info` (public)
1. **Returns:** `{release, version, registration, sessionDays, maxCalendarsPerUser, maxEventsPerCalendar, maxTeamsPerUser, maxMembersPerTeam, maxImport, maxOccurrences, appURL, kernelURL}`.
2. **The limits, as released:** sessions 30 days; 50 calendars per user; 5000 events per calendar; 50 teams per user; 200 members (with invitations) per team; 2000 events per import; 2000 occurrences per event; 500 inbox items.
3. **`registration`:** `open` (anyone may create an account), `code` (a sign-up code is needed, kept by the owner in `CCNCalendar/signupcode`), or `closed`.

### 4.3. `ops.list` (public)
1. **Returns:** a list of `{op, auth, summary}` for every operation.

## 5. Accounts

### 5.1. `account.register` (public)
1. **Payload:** `{email, password, name?, timezone?, signupCode?, device?}`. `password` 10 to 200 characters; `timezone` an IANA zone (default `UTC`); `device` a short label for the session list.
2. **Returns:** `{token, user, calendars}`: the session token (64 hexadecimal characters; keep it secret), the user, and the first calendar, "Personal".
3. **Also:** invitations sent to this email before the account existed (team invitations, shared calendars) are moved into the new account's inbox.
4. **Refusals:** `registration_closed`, `bad_signup_code`, `bad_email`, `weak_password`, `email_taken`.

### 5.2. `account.login` (public)
1. **Payload:** `{email, password, device?}`.
2. **Returns:** `{token, user}`.
3. **Refusals:** `bad_credentials`; `locked` after ten failures in a row.

### 5.3. `account.logout`
1. **Returns:** `{signedOut: true}`; the token stops working at once.

### 5.4. `account.me`
1. **Returns:** `{id, email, name, timezone, settings, created, unread, teams}`. `settings` is whatever the page stored with `account.update`; `unread` counts unread inbox items.

### 5.5. `account.update`
1. **Payload:** any of `{name, timezone, settings}`; `settings` an object under 20 000 characters of JSON.
2. **Returns:** the user.

### 5.6. `account.password`
1. **Payload:** `{password, newPassword}`.
2. **Returns:** `{changed: true}`. Every other session is ended.

### 5.7. `account.sessions`
1. **Returns:** a list of `{id, label, created, expires, current}` (Unix seconds); `id` is the first 12 characters of the session's hash, never the token.

### 5.8. `account.revoke`
1. **Payload:** `{sessionId}` (at least 8 characters of an `id` from 5.7).
2. **Returns:** `{revoked: true}`.

### 5.9. `account.export`
1. **Returns:** `{user, exported, release, calendars, teams, inbox}`: every calendar the user owns, with its events and members, the teams, and the inbox. For the rights of access and portability (GDPR Articles 15 and 20). The password hash is never included.

### 5.10. `account.erase`
1. **Payload:** `{password}`.
2. **What it does:** overwrites the user, the email index, every calendar the user owns (and its subscription links) and the inbox; ends every session; takes the user out of calendars shared with them and out of teams (a team the user owned passes to another member, or is emptied if none is left).
3. **Nothing is deleted by the kernel.** The paths of the emptied objects are added to `CCNCalendar/erasures` (paths only, no personal data), for the owner to remove with `DeleteFile`.
4. **Returns:** `{erased: true, objects}`.

## 6. Calendars

### 6.1. `calendar.list`
1. **Payload:** `{includeArchived?}`.
2. **Returns:** the calendars the user can see (owned, shared with them, and their teams'), as in 2.6, without events.

### 6.2. `calendar.create`
1. **Payload:** `{name, colour?, description?, timezone?, teamId?, teamRole?}`. With `teamId` the calendar belongs to the team (the caller must be its owner or an admin) and team members have `teamRole`.
2. **Returns:** the calendar.

### 6.3. `calendar.update` (manager)
1. **Payload:** `{calendarId, name?, colour?, description?, timezone?, teamRole?}`.
2. **Returns:** the calendar.

### 6.4. `calendar.archive` (manager)
1. **Payload:** `{calendarId, archived?}` (default true; false restores).
2. **Returns:** the calendar. Archived calendars disappear from lists, searches, free/busy and feeds; nothing is deleted.

### 6.5. `calendar.members` (viewer)
1. **Payload:** `{calendarId}`.
2. **Returns:** `{owner, members, pending, teamId, teamRole}`; `members` are `{userId, role, name, email}`; `pending` (managers only) are invitations to addresses without an account.

### 6.6. `calendar.share` (manager)
1. **Payload:** `{calendarId, email, role}`; `role` is `freebusy`, `viewer`, `editor` or `manager`.
2. **What it does:** an existing account gets access at once and an inbox notice; an address without an account gets access when it registers.
3. **Returns:** `{shared: true, accountExists, role}`.

### 6.7. `calendar.unshare` (manager)
1. **Payload:** `{calendarId, userId}` or `{calendarId, email}`.
2. **Returns:** `{unshared: true}`. The owner cannot be removed.

### 6.8. `calendar.leave`
1. **Payload:** `{calendarId}`: a calendar shared with the caller.
2. **Returns:** `{left: true}`.

### 6.9. `calendar.link.create` (manager)
1. **Payload:** `{calendarId, scope}`; `scope` is `full` (private events still show as "Busy") or `busy` (every event as "Busy").
2. **Returns:** `{linkId, scope, url}`. The `url` holds a secret token and is returned only this once; the kernel keeps only its hash.

### 6.10. `calendar.link.list` (manager)
1. **Returns:** a list of `{linkId, scope, created}`.

### 6.11. `calendar.link.revoke` (manager)
1. **Payload:** `{calendarId, linkId}`.
2. **Returns:** `{revoked: true}`; the address answers 404 from then on.

## 7. Events

### 7.1. `event.list`
1. **Payload:** `{calendarIds?, from?, to?, since?}`.
   1.1. `calendarIds`: the calendars to read; all the user's calendars when left out.
   1.2. `from`, `to` (ISO UTC): only events that may have an occurrence in the range; repeating events are returned whole (the series, not its occurrences), for the client to expand.
   1.3. `since` (ISO UTC): only events changed after that time, and the ids of events deleted after it; this is how the page synchronises.
2. **Returns:** `{calendars: {<calendarId>: {rev, role, events, deleted}}, invited, time}`. `invited` holds events of other people's calendars to which the user is a guest, each with `calendarId` and `calendarName`. Calendars the user cannot see are left out silently.

### 7.2. `event.get` (freebusy)
1. **Payload:** `{calendarId, eventId}`.
2. **Returns:** the event (reduced to its times and "Busy" for the `freebusy` role and for private events).

### 7.3. `event.create` (editor)
1. **Payload:** `{calendarId, event}`, `event` as in 2.2 without the fields the kernel sets.
2. **Returns:** the stored event, with `id` and `rev: 1`.
3. **Also:** each guest with an account receives an `event.invite` in their inbox, and the event appears in their `invited` list.
4. **A changed occurrence** of a repeating event is created as an event with `recurringEventId` (the series' id) and `originalStart` (the occurrence's local start); it then replaces that occurrence.

### 7.4. `event.update` (editor)
1. **Payload:** `{calendarId, eventId, event, baseRev?}`; `event` holds only the fields to change.
2. **Returns:** the event. With `baseRev`, a change over someone else's newer change is refused with `conflict` and the current event.
3. **New guests** receive an invitation, as in 7.3.

### 7.5. `event.delete` (editor)
1. **Payload:** `{calendarId, eventId}`.
2. **Returns:** `{deleted: [ids]}`: the event and its changed occurrences. The kernel keeps only the ids and times of deletion, for synchronising.
3. **One occurrence** of a series is removed by adding it to the series' `exdates` with `event.update`; **this and the following** by setting the rule's `until` to the day before.

### 7.6. `event.move` (editor on both)
1. **Payload:** `{calendarId, eventId, toCalendarId}`.
2. **Returns:** the event; its changed occurrences move with it.

### 7.7. `event.respond` (a guest)
1. **Payload:** `{calendarId, eventId, status, comment?}`; `status` is `accepted`, `declined` or `tentative`. The caller must be among the event's `attendees` (by email); no role on the calendar is needed.
2. **Returns:** `{status}`. The calendar's owner receives an `event.response` in their inbox.

### 7.8. `event.search` (viewer)
1. **Payload:** `{q}`, at least two characters.
2. **Returns:** up to 200 events, newest first, whose title, description or location contains `q` (any case), each with `calendarId`. Private events of others are not searched.

### 7.9. `event.import` (editor)
1. **Payload:** `{calendarId, events}`: up to 2000 events in the form of 2.2, each with an optional `uid`; a changed occurrence carries `recurringUid` (its series' `uid`) and `originalStart`.
2. **Returns:** `{imported, skipped}`. Events that fail the checks are skipped, not refused as a whole. The page reads `.ics` files (`js/ics.js`) and sends them in batches of 500.

## 8. Teams

### 8.1. `team.create`
1. **Payload:** `{name, description?}`.
2. **Returns:** the team view: `{id, name, description, owner, role, members, calendars, pending, created}`; `members` are `{userId, role, name, email}`.

### 8.2. `team.list`
1. **Returns:** the views of the user's teams.

### 8.3. `team.get` (member)
1. **Payload:** `{teamId}`.
2. **Returns:** the team view; `pending` invitations are shown to owners and admins only.

### 8.4. `team.update` (owner, admin)
1. **Payload:** `{teamId, name?, description?}`.

### 8.5. `team.invite` (owner, admin)
1. **Payload:** `{teamId, email, role?}`; `role` is `member` (default) or `admin`.
2. **Returns:** `{invited: true, accountExists}`. The invitation goes to the person's inbox, or waits for their registration.

### 8.6. `team.accept` and 8.7. `team.decline`
1. **Payload:** `{teamId}`. Accepting needs a pending invitation for the caller's email; it returns the team view.

### 8.8. `team.remove` (owner, admin)
1. **Payload:** `{teamId, userId}` to remove a member, or `{teamId, email}` to withdraw an invitation. Only the owner removes an admin; nobody removes the owner.

### 8.9. `team.role` (owner)
1. **Payload:** `{teamId, userId, role}`; `role` is `member`, `admin` or `owner` (handing ownership over; the old owner becomes an admin).

### 8.10. `team.leave` (member)
1. **Payload:** `{teamId}`. An owner with other members first hands ownership over.

## 9. The inbox

### 9.1. `inbox.list`
1. **Returns:** the items, newest first. Every item has `id`, `type`, `created`, `read`, and usually `from: {name, email}`.
2. **Types:** `team.invite` (`teamId`, `teamName`, `role`); `calendar.shared` and `calendar.share` (`calendarId`, `calendarName`, `role`); `event.invite` (`calendarId`, `eventId`, `title`, `start`, `end`, `timezone`, `allDay`); `event.response` (`calendarId`, `eventId`, `title`, `status`).

### 9.2. `inbox.read`
1. **Payload:** `{itemIds?}`; all items when left out.
2. **Returns:** `{unread}`.

### 9.3. `inbox.dismiss`
1. **Payload:** `{itemId}`. Removes the item from the list.

## 10. Free and busy

### 10.1. `freebusy.query`
1. **Payload:** `{emails, from, to}`: up to 50 addresses; a range of at most 62 days (ISO UTC).
2. **Returns:** `{from, to, people: {<email>: {status, busy?}}}`. `status` is `ok` (with `busy`, a list of merged `[start, end]` in Unix seconds), `unknown` (no account) or `not_shared` (the person shares no team with the caller). Only events marked busy, not cancelled, in calendars the person owns and has not archived, count; no titles are given.

## 11. iCalendar

### 11.1. `ics.export` (any role)
1. **Payload:** `{calendarId}`.
2. **Returns:** `{filename, ics}`: RFC 5545 text, with `TZID` parameters naming IANA zones, `RRULE`, `EXDATE`, `RECURRENCE-ID` for changed occurrences, `TRANSP` and `CLASS`. For the `freebusy` role every event is "Busy".

### 11.2. `ics.feed` (public, GET)
1. **Call:** `GET https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel?op=ics.feed&link=<token>`, the address from 6.9.
2. **Returns:** `text/calendar`, as 11.1, for the link's scope; `404` for a link switched off or a calendar archived.

## 12. Storage, for the owner

1. **All objects are private,** under `CCNCalendar/` in the owner's Wolfram Cloud; only the API itself is public.

   | Path | Holds |
   |---|---|
   | `CCNCalendar/config` | optional settings that override the released ones, for example `<|"registration" -> "code"|>` |
   | `CCNCalendar/signupcode` | the sign-up code, when registration is `code` |
   | `CCNCalendar/users/<userId>` | the account, with its password hash (`GenerateDerivedKey`, scrypt), calendars, teams, invitations and sessions' hashes |
   | `CCNCalendar/emails/<sha256 of email>` | the email index |
   | `CCNCalendar/sessions/<sha256 of token>` | one session |
   | `CCNCalendar/calendars/<calendarId>` | a calendar with all its events, members, links and deletion records |
   | `CCNCalendar/teams/<teamId>` | a team |
   | `CCNCalendar/inbox/<userId>` | a user's inbox |
   | `CCNCalendar/pending/<sha256 of email>` | invitations for an address without an account |
   | `CCNCalendar/links/<sha256 of token>` | a subscription address |
   | `CCNCalendar/erasures` | the list of emptied objects, for the owner to remove |

2. **Concurrency.** Each calendar is one object, read, changed and written back by each call. Two changes to the *same calendar* within the same fraction of a second can overwrite each other; `baseRev` protects a single event from being changed over a newer version. A per-event store is noted for a later release.
3. **No deletions.** The kernel contains no `DeleteFile`, `DeleteObject` or `DeleteDirectory`; the tests check this.

---
© Computational Classnotes · CC BY-NC-SA 4.0
