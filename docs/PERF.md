# Performance (Task 15)

## How the numbers were taken
`mobile/tests/perf.test.ts` runs the real queries on a real SQLite (node:sqlite) with **1000 bills (4 items each)
and 2000 products**. Run `PERF_REPORT=1 pnpm test perf` in `mobile/`. Times are from a cloud laptop-class CPU, so
use them to compare before/after, not as phone numbers. The **query count** does not depend on the machine.

| Measure | Before | After |
|---|---|---|
| Bills list, 30 bills | 16 ms, 31 queries | 3 ms, 2 queries |
| Bills list, 500 bills (old screen) | 231 ms, 501 queries | 14 ms, 2 queries |
| Product search ("alias1999") | 11 ms (all 2000 products read, filtered in JS) | 1 ms (filtered in SQL) |
| Product list, 2000 rows | 10 ms | 11 ms (same, now optional `limit`) |

## What changed
- B20: `listBills` reads the items of a whole page with one `IN (...)` query. Test asserts 2 queries.
- Bills history is paged, 30 per page, next page on scroll (`onEndReached`).
- Search boxes are debounced 250 ms (`useSearchList`), and product search runs in SQL (name, aliases, barcode).
- Bill screen product picker shows 30 rows (it sits inside a ScrollView, so a FlatList is not an option there);
  the search box finds the rest. The Products tab already used a `FlatList`.
- B19: the fixed 2.5 s splash wait is gone. The native splash (`expo-splash-screen`) stays until fonts and the
  database are ready, then the app goes straight to home/login.
- Checked, no change needed: `EnergyCore` animations already use the native driver; TTS and speech recognition stop
  when the voice screen closes (`stopEverything` / `stopSpeaking` cleanups); the cart-draft timer has a `stop()`;
  Settings has no timers.
- Not done: image resizing (the biggest app image is the 88 KB logo; the 393 KB `icon.png` is only the store icon);
  lazy-loading screens (expo-router only supports it for web).

## Still to measure on a real phone (mid-range Android) — needs Ali
Cold start time, bill save time, and bills-list scroll FPS, before and after. Suggested way: release build,
`adb shell am start -W com.miansemab.rozzy/.MainActivity` for cold start (TotalTime), React Native perf monitor
for FPS. Write the numbers in the table above. Targets: Ali decides (suggestion: cold start under 2 s, 55+ FPS).
The 2.5 s splash delay alone is removed, so expect cold start to be at least that much faster.
