
# CCN Calendar · User guide

*Release CAL 1.0a1 · last updated 28 November 2026, 15:00 UTC*

CCN Calendar keeps calendars for yourself and for teams, in any browser and on any phone, tablet or computer. This guide shows every part of it. The pictures show invented people at `example.org`.

## 1. Starting

![Signing in](screenshots/desktop-signin.png)

1. **Open CCN Calendar** at its address (for CCN, `https://lossofgenerality.github.io/ccn-calendar/`).
2. **Choose how to use it:**
   2.1. **Create account:** your name, email address and a password of at least 10 characters. Your calendars are then kept in the cloud and appear on every device where you sign in. Some installations ask for a sign-up code as well.
   2.2. **Sign in:** with the same email and password on any other device.
   2.3. **Use on this device only, without an account:** calendars are kept in this browser alone. Nothing leaves the device; teams, sharing, invitations and free/busy are not available. You can move these calendars to an account later (section 11.4).
3. **Install it as an app** (optional; section 12): it then opens in its own window, from the home screen or the dock, and works offline.

## 2. The screen

![The week view](screenshots/desktop-week.png)

1. **Top bar,** left to right: the menu (on phones), **Today**, the previous and next arrows, the period shown, **Search**, the **view** (Day, 3 days, Week, Month, Year, Agenda), the synchronisation state, the **inbox** bell (with the number of unread items), and your initial, which opens the **account menu**.
2. **Side panel:** **＋ Create**, the small month (a dot marks days with events; a click opens that day), and your calendars, grouped as *My calendars*, *Shared with me*, one group per **team**, and *Invitations*. Tick or untick a calendar to show or hide it.
3. **The footer** shows the release (**CAL 1.0a1**), the build and when the app was last updated, with links to this guide and the privacy notice.
4. **The synchronisation state:** nothing when all is up to date; ⟳ while synchronising; **Offline** when the service cannot be reached; "*n* to send" when changes made offline wait to be sent.

## 3. The views

1. **Week** (above) and **3 days**: the hours run downwards; the shaded hours are outside your working hours (Settings, 11.1); the red line is the present moment. All-day and multi-day events run across the top.
2. **Day:**

   ![The day view](screenshots/desktop-day.png)

3. **Month:** up to four events a day ("+2 more" opens the day); all-day events are coloured bars.

   ![The month view](screenshots/desktop-month.png)

4. **Year:** the darker a day, the more events it has; a click opens it, a month's name opens that month.

   ![The year view](screenshots/desktop-year.png)

5. **Agenda:** a list of what is coming, day by day; **Show 30 more days** goes further.

   ![The agenda](screenshots/desktop-agenda.png)

6. **Moving about:** **Today**, the arrows, a day in the small month, or a day's number at the top of a column. The address in the browser always names the view and the day (for example `#/week/2026-12-02`), so it can be bookmarked.

## 4. Events

1. **Creating an event:**
   1.1. **＋ Create** (on phones, the round **＋** button), or the key **c**.
   1.2. **Drag** down an empty part of the day or week view to choose the time; a single click makes an event of the default length (Settings).
   1.3. **Double-click** a day in the month view, or the all-day row.
2. **The editor:**

   ![The event editor](screenshots/desktop-event-editor.png)

   2.1. **Title**, **All day**, **Time zone** (the event keeps its own zone; you see it in yours), **Starts** and **Ends**. Moving the start keeps the length.
   2.2. **Repeat** (section 5).
   2.3. **Calendar**, **Location**, **Description** (web addresses become links).
   2.4. **Guests** (with an account only): email addresses, separated by commas. Guests who have an account receive an invitation in their inbox and can answer. **Find a time with the guests** opens section 9.
   2.5. **Reminders:** as many as you like, from "at the start" to "1 week before".
   2.6. **Show as** busy or free (what free/busy reports), **Visibility** (*private* shows only "Busy" to anyone who may not edit the calendar), **Status** (confirmed, tentative — drawn striped — or cancelled — struck through), and **Colour** (or the calendar's own).
3. **Opening an event** shows its details; from there, **Edit**, **Duplicate**, **Delete** and **Export** (a `.ics` file of that event).

   ![An event's details](screenshots/desktop-event-details.png)

4. **Moving and resizing:** drag an event to another time or day; drag its lower edge to change its end. In the month view, drag an event to another day. A repeating event asks which occurrences to change (section 5.3).
5. **Deleting** offers **Undo** for a moment afterwards.

## 5. Repeating events

![A new weekly event](screenshots/desktop-new-repeating-event.png)

1. **Repeat** daily, weekly, monthly or yearly, **every** 1 to 999 days, weeks, months or years:
   1.1. **weekly** on chosen days (for example Monday to Friday);
   1.2. **monthly** on the same day of the month, or on the same weekday of the month ("the second Tuesday", "the last Friday");
   1.3. **yearly** on the same date. A date that a month lacks (the 31st, or 29 February) is skipped in that month or year.
2. **Ends** never, on a date, or after a number of times. The sentence under the choices says the rule in words.
3. **Changing or deleting one occurrence** asks:
   3.1. **This event:** only that occurrence changes (it becomes a changed occurrence of the series) or disappears;
   3.2. **This and following events:** the series is split there: the earlier part ends the day before, and the change applies from that occurrence on;
   3.3. **All events:** the whole series changes; a move of this occurrence moves every one by the same amount.
4. **Times across summer time:** a 10:00 meeting stays at 10:00 in its own zone when the clocks change.

## 6. Calendars

1. **A new calendar:** the **＋** beside *My calendars*, or the account menu › **New calendar**: a name, a colour, a description and a time zone; with an account, it may belong to a team (section 8).
2. **A calendar's menu** (**⋯**):

   ![A calendar's menu](screenshots/desktop-calendar-menu.png)

   2.1. **Show only this calendar**;
   2.2. **Settings and sharing** (owners and managers);
   2.3. **Export as .ics** (for any other calendar application);
   2.4. **Import .ics into it** (section 10);
   2.5. **Remove from my list** (a calendar shared with you);
   2.6. **Archive:** hides it for everyone; nothing is deleted, and **Settings › Archived calendars › Restore** brings it back.

## 7. Sharing a calendar

![Settings and sharing of a calendar](screenshots/desktop-calendar-sharing.png)

1. **Share** with an email address, at one of four levels:
   1.1. **See only free/busy:** times, shown as "Busy", nothing else;
   1.2. **See all details** (private events still show only as "Busy");
   1.3. **Make changes** to events;
   1.4. **Make changes and manage sharing.**
2. **Someone without an account yet** is listed as such; the calendar appears for them when they create an account with that address.
3. **✕** withdraws a person's access.
4. **Subscription address (iCalendar):** a secret address that Google Calendar, Apple Calendar, Outlook and others can subscribe to; *all details* or *busy times only*. It is shown once, when made: copy it then. **Switch off** ends it at once.

## 8. Teams

![A team](screenshots/desktop-teams.png)

1. **Teams** (in the side panel, or the account menu) lists your teams; **Create team** makes one, of which you are the owner.
2. **Members** are owners (one), admins and members. Owners and admins **invite** by email (as member or admin), remove members and withdraw invitations; the owner makes members admins or hands the ownership over.
3. **Team calendars:** **Add team calendar** makes a calendar the whole team sees. In its settings, choose what members may do (see details, see only free/busy, make changes, or manage sharing); owners and admins always manage it.
4. **Find a time with the team** opens section 9 with every member filled in.
5. **Leave team:** an owner first hands ownership to another member.

## 9. Finding a time

![Finding a time](screenshots/desktop-find-a-time.png)

1. Enter the people (you are filled in), the first day, how many days, the length of the meeting, and the hours to consider; weekends are left out unless ticked.
2. **Find free times** lists the times when everyone is free. Only busy times are used, never titles. People must share a team with you; anyone else is reported as such.
3. **A time, clicked,** opens a new event with the others as guests.

## 10. Importing and exporting

1. **Import:** the account menu › **Import .ics**, or a calendar's menu. Events, repeating rules, left-out occurrences, changed occurrences, guests and reminders are read; Outlook's Windows zone names are understood.
2. **Export:** a calendar's menu › **Export as .ics**, or one event's **Export**.
3. **All your data:** Settings › **Download all my data** (JSON).

## 11. Settings and account

![Settings](screenshots/desktop-settings.png)

1. **Time and dates:** your time zone (automatic, or any zone), the language of dates, a 24- or 12-hour clock, the first day of the week (Monday, Sunday or Saturday), working hours.
2. **Views:** the view to open with, the theme (as the device, light or dark), weekends in the week view, ISO week numbers.
3. **New events:** the default length and reminder.
4. **This device only → an account:** **Move these calendars to an account…**, then sign in or create the account: the calendars are uploaded to it.
5. **Security** (with an account): the devices signed in, each of which can be signed out; **Change password** (every other device is then signed out); **Sign out**.
6. **Erase my account:** with your password, erases your account, every calendar you own and its events, and takes you out of your teams. Download your data first if you wish to keep it.
7. **Advanced:** the address of the calendar service, for another installation.

## 12. On phones and tablets

| Three days | Agenda | Month | The menu |
|---|---|---|---|
| ![](screenshots/phone-3day.png) | ![](screenshots/phone-agenda.png) | ![](screenshots/phone-month.png) | ![](screenshots/phone-menu.png) |

| An event | New event | Inbox | Dark |
|---|---|---|---|
| ![](screenshots/phone-event-details.png) | ![](screenshots/phone-event-editor.png) | ![](screenshots/phone-inbox.png) | ![](screenshots/phone-day-dark.png) |

1. **On a phone** the week view opens as **3 days**; **☰** opens the side panel; the round **＋** creates an event; a tap on an empty hour makes an event of the default length.
2. **Installing:**
   2.1. **Android (Chrome, Edge, Samsung Internet):** the menu › **Install app** (or **Add to Home screen**).
   2.2. **iPhone and iPad (Safari):** **Share** › **Add to Home Screen**.
   2.3. **Windows, macOS, Linux, ChromeOS (Chrome, Edge):** the install button in the address bar, or Settings › **Install the app**.
3. **Tablets** show the full layout:

   ![A tablet](screenshots/tablet-week.png)

## 13. Reminders and notifications

1. **Settings › Allow reminder notifications** lets reminders appear as the device's notifications; otherwise they appear inside the app.
2. Reminders are shown while CCN Calendar is open, or installed and kept running. A tap on a notification opens that day.

## 14. Invitations and the inbox

![The inbox](screenshots/desktop-inbox.png)

1. **The bell** opens the inbox: invitations to events (answer *Going*, *Maybe* or *Not going*), invitations to teams (*Join* or *Decline*), calendars shared with you, and guests' answers to your events.
2. **Events you are invited to** appear in your calendar, under *Invitations* (dashed outline); open one to answer.

## 15. Searching and the keyboard

1. **Search** (or the key **/**) looks through titles, descriptions and places; a result opens its day.

   ![Searching](screenshots/desktop-search.png)

2. **Keys:** **t** today; **←**/**→** (or **k**/**j**) previous and next; **d** day; **x** 3 days; **w** week; **m** month; **y** year; **a** agenda; **c** create; **/** search; **r** synchronise now; **Esc** close; **?** the list.

## 16. Offline

1. The app opens and shows your calendars without a connection, as last synchronised.
2. Changes made offline are kept and sent when the connection returns; the top bar says how many are waiting. If someone else changed the same event meanwhile, their version is kept and you are told.

## 17. Dark theme

![The week, dark](screenshots/desktop-week-dark.png)

## 18. Privacy

1. The [privacy notice](../privacy.html) says what is kept, where and for how long, and how to use your rights. In short: no tracking, no advertising, no third-party scripts or fonts; calendars of an account are kept privately in the Wolfram Cloud; calendars on "this device only" never leave the device.

---
© Computational Classnotes · CC BY-NC-SA 4.0
