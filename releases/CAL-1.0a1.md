# CAL 1.0a1

*The first alpha of CCN Calendar 1.0 · 28 November 2026, 15:00 UTC*

## 1. What it is
1. The installable web app (PWA) and the kernel CCNCalendarKernel, with every feature listed in `docs/architecture.md`, section 3.

## 2. The commits behind it (GitHub ccn-calendar, `main`)
2.1. `c9118f3` Kernel: CCNCalendarKernel release cell (work in progress)
2.2. `3d70c34` Tests: CCNCalendarKernelTests.nb
2.3. `dffbd00` Kernel: corrections found by the tests
2.4. `913d132` Kernel: corrections found by the tests
2.5. `0e2495b` Kernel: corrections found by the tests
2.6. `93223c8` Kernel: iCalendar UIDs of changed occurrences; ops.list wording
2.7. `b296bf8` Screenshots, documents in HTML, phone navigation arrows

2.8. `this commit` Release notes CAL 1.0a1

2.9. **Note:** commit `93223c8` carries, besides its stated kernel change, the whole first version of the page, the documents and the tools (they were added to it by the commit script); its message names only the kernel change.

## 3. State
1. **Kernel:** tested (57 tests, in a kernel cut off from the Cloud, with an in-memory store), and **deployed on 28 November 2026 at 14:33 UTC** at the owner's word, from the owner's Mac (Wolfram 15.0, a fresh session), from commit `0f1f932`: https://www.wolframcloud.com/obj/ccn2/CCNCalendarKernel, a new object (nothing overwritten). Checked live: `ping` (version `CCNCalendarKernel CAL 1.0a1 · 2026-11-28 14:18 UTC`, storage true, registration open), `info`, `ops.list` (49), an unknown operation refused, and `Access-Control-Allow-Origin: *` for the page. No account or calendar has been created yet, so no data objects exist under `CCNCalendar/`.
2. **Page:** tested in headless Chrome at desktop, tablet and phone sizes, light and dark, on this device only and against a stand-in for the kernel; `node tests/recur.test.mjs` passes. Not yet tried on physical phones, nor against the deployed kernel.
3. **GitHub Pages:** to be switched on by the owner.

---
© Computational Classnotes · CC BY-NC-SA 4.0
