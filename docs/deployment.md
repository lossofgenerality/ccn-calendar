# CCN Calendar · Deployment and operation

*Release CAL 1.0a1 · last updated 28 November 2026, 15:00 UTC · for the owner*

## 1. The two parts

1. **The kernel,** CCNCalendarKernel: one Wolfram Cloud API, from `kernel/ff_ccncalendarkernel.nb` (one Input cell, which defines everything and ends with `calDeploy[]`).
2. **The page:** static files (`index.html`, `js/`, `css/`, `fonts/`, `icons/`, `sw.js`, `manifest.webmanifest`, `privacy.html`, `docs/`), served by GitHub Pages from GitHub ccn-calendar. There is no build step.

## 2. Deploying the kernel (the owner)

1. **Open** `kernel/ff_ccncalendarkernel.nb` fresh in the desktop Wolfram (15.0), **evaluate** its one cell, **quit**. This deploys `https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel` with `Permissions -> "Public"` (the API only). Nothing else is written until the first call.
2. **Check:**
   ```sh
   curl -s -X POST https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel -d op=ping
   curl -s -X POST https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel -d op=info
   ```
   `ping` answers with the kernel's version (`CCNCalendarKernel CAL 1.0a1 · <time> UTC`), and `storage: true`.
3. **The kernel holds no keys.** It calls no outside service, so it needs no `<Project>/apikey` or `<Project>/passkey`; security rests on each user's session.
4. **A change to the kernel goes live only when the owner evaluates the notebook again.** Deploying again replaces the API; the data under `CCNCalendar/` is untouched.

## 3. Settings without redeploying

1. **Registration,** in a new notebook closed without saving:
   ```wolfram
   CloudPut[<|"registration" -> "code"|>, "CCNCalendar/config", Permissions -> "Private"]   (* "open", "code" or "closed" *)
   CloudPut["<a sign-up code>", "CCNCalendar/signupcode", Permissions -> "Private"]
   ```
2. **Limits** may be changed the same way, with any of the keys of `calConfigDefault` in the cell (for example `"maxEventsPerCalendar" -> 10000`).
3. **Every such change is to be journalled** (`journal/README.md` in GitHub ccn-hoshino-and-colleagues).

## 4. Publishing the page

1. **GitHub Pages:** in GitHub ccn-calendar, Settings › Pages › *Deploy from a branch* › `main` / root. The address is then `https://lossofgenerality.github.io/ccn-calendar/`. Only the owner can switch this on; the session that built the release could not.
2. **Another address** (for example `calendar.compclassnotes.com`): add a `CNAME` file and the DNS record; the page needs no change. The kernel's address is fixed in `js/api.js` (`KERNEL_URL`), and can be changed per device under Settings › Advanced, or once with `?kernel=<address>`.
3. **The security policy** in `index.html` allows connections only to the page's own origin and `https://www.wolframcloud.com`.
4. **A new release** of the page: change `APP_BUILD` and `APP_UPDATED` in `js/app.js`, `VERSION` in `sw.js` (so that installed copies fetch the new files), and the release string where it changes (section 6).

## 5. Removing data (the owner alone)

1. **The kernel never deletes a cloud object.** Deleted events are removed from their calendar's object; erased accounts and calendars are overwritten.
2. **`CCNCalendar/erasures`** lists, for each erasure, the full paths of the objects emptied. Removing them with `DeleteFile` is the owner's decision and the owner's act.

## 6. Versions

1. **One version string for everything** (owner's rule of 27 November 2026): `CAL <major>.<minor><stage><n>`; this release is **CAL 1.0a1** (the first alpha of 1.0). Then `CAL 1.0a2`, …, `CAL 1.0b1`, …, `CAL 1.0f`.
2. **It appears** in the kernel (`calConfigDefault["release"]`, and in every answer's `kernel` field), on the page (footer, Settings), in the iCalendar `PRODID`, in `sw.js` and in these documents.
3. **The commits behind each release** are listed in `releases/CAL-<version>.md`.

## 7. Tests

1. **The kernel:** `tests/CCNCalendarKernelTests.nb`, one cell, run in a kernel of its own (`wolframscript`, or a fresh notebook). It reads the release cell, replaces the two storage functions (`calGet`, `calPut`) with an in-memory store, and so never touches the Cloud. It answers with each test's name and True or False; `failures` must be empty. 57 tests at this release.
2. **The page's recurrence engine:** `node tests/recur.test.mjs` (the same cases as the kernel's).
3. **The screenshots:** `python3 tools/screenshots.py` (Playwright and Chrome) takes every picture in `docs/screenshots/`, and fails if the page reports an error.

---
© Computational Classnotes · CC BY-NC-SA 4.0
