# Rozzy V1 — Progress log

## Vision
A kiryana shopkeeper starts billing by voice without adding products, prices or stock beforehand. Spoken prices are used and ambiguous details need confirmation. Bills are saved locally.

## Previous work
The original 20-task history remains in [task.md](../task.md). Its tasks are marked complete in code; the phone, deployment and other unchecked items remain open there.

## Current tasks
- [x] Inspect the repository, previous task history and demo-product seeding.
- [x] Remove automatic demo-product seeding when creating a shop and opening an empty product list. The recognition catalogue remains in place.
- [x] Add a developer-only local database viewer and confirmed local flush (cloud sync must be disabled).
- [ ] Clear test-device data after installing the updated app, then verify that a new shop stays empty and the developer database tools work on a device.
- [ ] Implement and test the “Hey Rozzy” wake word, including noisy-shop tests and a manual mic fallback. Verify background behavior and battery on Android.
- [ ] Make and test the complete voice billing flow without pre-entered products, including clarification and local save.
- [ ] Test with 3–5 kiryana shopkeepers and record results.

## Session log
- 2026-12-18: Reviewed the original plan and found demo-product seeding during shop creation and when opening an empty Products screen.
- 2026-12-18: Removed both automatic seeding paths; changes are proposed in `chatgpt/app-update`. Phone data and device testing remain pending.
- 2026-12-18: Added a developer-only database viewer and local flush; actual device verification is pending.
