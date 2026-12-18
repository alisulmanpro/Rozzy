# Rozzy V1 — Progress log

## Vision
A kiryana shopkeeper starts billing by voice without adding products, prices or stock beforehand. The spoken price is used; ambiguous details need confirmation. The app saves bills locally.

## Previous work
The original 20-task plan and detailed history remain in [task.md](../task.md). Its tasks are marked complete in code, while real-device, deployment and other unchecked items remain open there. Do not treat those checks as passed.

## Current tasks
- [x] Inspect the existing repository and previous task history.
- [x] Identify existing seeded data: `mobile/src/data/repositories/catalogueSeeder.ts` inserts canonical products and demo prices into a shop's local SQLite database. The catalogue also supports NLU and must not be deleted indiscriminately.
- [ ] Establish an empty shop state: inspect seeding call sites and the voice billing flow, then remove any dependence on pre-entered products and demo prices without deleting model data.
- [ ] Clear existing test data on the test device; verify the fresh app state. Device access is required.
- [ ] Implement and test the “Hey Rozzy” wake word, including noisy-shop tests and a manual mic fallback. Background behavior and battery must be verified on Android devices.
- [ ] Test spoken item, quantity and price → editable bill → local save with no product setup.
- [ ] Test with 3–5 kiryana shopkeepers and record results.

## Session log
- 2026-12-18: Confirmed GitHub access and reviewed the original plan, database and catalogue seeder. No phone data was deleted, and the new V1 flow has not yet been implemented or verified.
