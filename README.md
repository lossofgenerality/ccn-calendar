# CCN Calendar

*Release **CAL 1.0a1** · last updated 28 November 2026, 15:00 UTC*

By Dara O Shayda and Hikari Noor Hoshino (星野ヌール)
AI System Programming Laboratory

Calendars for individuals and teams, across the net: in any browser, and installed as an app on phones, tablets and computers. Every internal operation runs in the Wolfram Cloud, in one kernel, CCNCalendarKernel.

![The week view](docs/screenshots/desktop-week.png)

## 1. Contents

| Path | Holds |
|---|---|
| `index.html`, `css/`, `js/`, `fonts/`, `icons/`, `manifest.webmanifest`, `sw.js` | the page, an installable web app (PWA) |
| `privacy.html` | the privacy notice (a draft for the solicitor) |
| `kernel/ff_ccncalendarkernel.nb` | the kernel's release notebook: one cell, which deploys CCNCalendarKernel |
| `tests/` | the kernel's tests (`CCNCalendarKernelTests.nb`) and the page's (`recur.test.mjs`) |
| `tools/` | `kernel_nb.py` (writes and reads the release cell), `screenshots.py` (every picture in the documents), `build_docs.py` (the HTML documents) |
| `docs/user-guide.md` | the user guide, with screenshots of browsers and phones |
| `docs/api.md` | every call of the kernel |
| `docs/deployment.md` | deploying, settings, versions, tests (for the owner) |
| `docs/architecture.md` | how it is built, the decisions, and what comes next |
| `releases/` | each release and the commits behind it |

## 2. In brief

1. **Views:** day, 3 days, week, month, year, agenda. **Events:** all-day, multi-day, time zones, repeating rules with exceptions, reminders, guests and answers, private events, colours. **Drag** to create, move and resize.
2. **Sharing** by email at four levels, **teams** with team calendars, an **inbox** of invitations, **free/busy** and finding a time, **iCalendar** import, export and subscription addresses.
3. **Accounts** with sessions, password change, data export and erasure; or **this device only**, without an account.
4. **Offline**, installable, light and dark, keyboard shortcuts.

## 3. Starting

1. **The owner deploys the kernel** (`docs/deployment.md`, section 2) and switches on GitHub Pages for this repository.
2. **Then** open `https://lossofgenerality.github.io/ccn-calendar/`.
3. **Locally,** `python3 -m http.server` in this folder and `http://localhost:8000/`.

---
© Computational Classnotes · CC BY-NC-SA 4.0
