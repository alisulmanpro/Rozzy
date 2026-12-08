# Changelog

Versions follow semver: `MAJOR.MINOR.PATCH`. The same number is in `mobile/app.json` (`version`) and in the git tag
(`v1.0.0`). The Android `versionCode` is raised by EAS by itself (`autoIncrement`), never by hand.
Write the entry **before** tagging. What a shopkeeper would notice goes first.

## [Unreleased]
### Added
- Three environments (development, staging, production) with their own app id, server address and update channel (Task 20).
- Remote feature flags (`sync`, `voice_v2`) from `GET /v1/config` (Task 20).
- Over-the-air updates for JavaScript-only fixes (Task 20).
- Test pyramid: UI, contract, security, NLU regression and performance tests, coverage floor (Task 19).

## [1.0.0] - not released yet
First store release: voice and manual billing, udhaar, stock, offline voice parser, optional cloud backup between phones.
