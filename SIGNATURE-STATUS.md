# 0.9 Signature Edition — checkpoint 1

Base: 46a62a45c050401afbc7279bca59cfa9f6b2616b. Verified code bbc767d, CI 47898705760: Chromium, WebKit, Android and unsigned iOS simulator passed. Separate branch develop/v09-signature. Package stays 0.8.0 until 0.9 integration. No schema change or merge.

## Product audit and first fixes

- Progress has seven navigable task sections; custom period control moved to the period header. Existing analytics remain available and no calculations change. Section focus follows navigation, no new route or browser history.
- Home shows a compact quick-action area for meal planning, barcode, daily weight and existing recovery form. Recovery visibility preference is respected.
- Daily nutrition shows actual/target macro amounts and explicit intake above the selected target, with missing calories distinguished.
- Weight form opens on the selected past/current date, prefilled from that date. Changing date clears the old value or shows that day's entry. No silent copying between dates; save changes only the chosen date.
- Reuse existing storage, permissions, report and input handlers. No broad visual redesign.

## Verification

New browser regression covers two themes at 320px, date-specific weight edit, unchanged current-day value, all seven analytics jumps and overflow. Existing regression suite retained. Full CI pending; no claim of manual device testing or visual review yet.

## Next checkpoints

1. Food entry and catalog UX: recent/favorite/product search, batch editing, recipe and planner flows; measure actions and preserve snapshots.
2. Workout UX: active session, one-hand inputs, rest timer, safe-area/keyboard and long names.
3. Settings and health sources: reduce scrolling, clear permissions, source and backup language.
4. Product polish: typography, layout, empty/error states, contrast, long content, keyboard navigation, 320/390/430px, both themes.
5. Final quality and packaging: verify at least 10 daily flows, performance, data compatibility, same-key Android update and unsigned iOS simulator. Physical iPhone/Galaxy, signed iOS, native permissions and real camera/OCR remain explicit field checks. No store publication, servers or monetization.

## Checkpoint 2 — Nutrition Experience

Checkpoint 1 CI 47902311231: verify, Android and unsigned iOS simulator all passed. Food composer now has an explicit date and plan/diary label, live selected-item summary, jump to chosen items, active filter/favorite states, reset, shown-result count, actionable empty state, per-item portion calories and sticky save summary. Recent ordering follows diary dates rather than edit insertion order and excludes future records. Invalid quantity never defaults to 100 when switching units. Template replacement requires confirmation when items are selected. Empty new-meal drafts no longer resurrect the removed last item; repeat/copy operations also save the draft. No diary schema change, recipe calculation change, network call or automatic catalog replacement. Existing five-action breakfast and historical snapshot regressions retained. Added date-order unit test and dark 320px browser integration. Full CI pending; device/keyboard and actual visual review remain open.

## Checkpoint 3 — Athlete Experience

Added live completed/total set count, next unfinished set focus, rest +30 seconds and end controls (absolute deadline retained), date and compact history summary, sticky action footer, and 44px set controls. History lookup scans recorded sessions once and ignores dates after the workout; no change to workout calculations or storage schema. Invalid visible numeric inputs are checked before completion/review, invalid reps/load invalidate the draft's old value, and replacing an exercise or deleting a completed set requires confirmation. Added two unit tests and a 320px dark browser flow. Previous Nutrition CI 47905208860: Android passed, verify running, iOS queued at inspection. New CI pending. Physical keyboard, one-hand usability, signed device testing and actual visual review remain open.

### Nutrition regression correction

CI 47905208860: Chromium failed two existing scenarios because the new accessible favorite button name includes the product name, so unanchored product-button name regex matched both buttons. Tightened the affected product selection locators to start-of-name matches, preserving the original assertions and accessible favorite labels. No product behavior change. Rerun pending.

## Checkpoint 4 — Health Experience

Added six accessible settings jumps without hiding existing forms or changing storage. Health source labels distinguish local import history from OS permission status; PWA limitations and disconnect semantics explicit. Imported measurement list paginates all records and filters provider independently of graph selection, preserving source-choice behavior. Added select-all-supported/clear and count for native import types; no implicit permission request or read. Backup summary counts food, sport, weight and imported health records; restore confirms current and incoming counts after existing validation and rejects a changed local revision during file read. Explicit unencrypted JSON and draft limitations. Added narrow-screen browser flow with 85 synthetic records, provider filter and cancelled restore. Prior CI 47906060686 and 47905940816 were still running at inspection, Android passed on both. New CI pending; no native permission or physical device verification.

## Checkpoint 5 — Signature Design

Added a local last-layer theme palette, explicit light/dark overrides including primary and destructive controls, compact original inline brand mark, consistent type hierarchy, tabular measurements, readable labels, independent macro targets, active navigation indicators, form borders, focus rings, consistent completed-set and filter states, and theme-color synchronization. No remote fonts, network assets, storage changes or changed calculation behavior. Eleven palette text/background pairings checked in both themes in isolated JS (minimum 5.19:1); control and focus token pairs at least 3:1. These are token calculations, not a complete rendered WCAG audit. Added browser regression for explicit theme versus OS, 320/390/430px, core screens and composer, plus screenshot capture. Previous Android and iOS builds of checkpoint 4 passed; browser checks of checkpoints 2–4 still running at inspection. New CI pending. Actual screenshot review, keyboard behavior and physical device checks still open. Keep version metadata 0.8 until final integration.

## Checkpoint 6 — Mobile Experience

Checkpoint 4 CI 47907262643 passed verify, Android and iOS. Checkpoint 5 CI 47907891327: Android/iOS passed, Chromium 29 passed and recipe-to-plan scenario timed out waiting for dialog close (parent also failed). Cause not established; preserve original assertion and add selection, validity and save diagnostics. New viewport module handles reduced visual height, offset, zoom exclusion and focused-field scroll bounds. Short visual viewport releases sticky meal/workout action bars, hides underlying navigation only while editing, and avoids automatic focus on text fields when opening/replacing dialogs. Feedback is moved into the open dialog top layer; focus returns to original or equivalent control after close. No schema or native code changes. Eight isolated layout assertions passed; two Node tests and reduced-viewport browser regression added. Simulated resize is not a real keyboard test; device checks remain open. Full CI pending.

## Checkpoint 7 — Product Quality

Checkpoint 6 CI 47909214740 completed successfully including Chromium, WebKit, Android and iOS Simulator. Prior recipe-to-plan timeout did not recur; no definitive root cause established. Audit fixes: stale plan draft (including previously empty slot) cannot overwrite a newer slot; save also rechecks snapshot. Recipe-product validation indexes custom products and calculates each recipe once rather than once per nutrient; original validation criteria remain. Avoid intermediate combined food/supplement array in completion comparison. Correct imported report source label when unresolved, Russian workout count and body report heading. Added unit snapshot comparison and browser stale-draft regression, retained existing coverage. No schema or calculation changes. Full CI pending; device, actual screenshots, signature continuity and final version metadata remain outstanding.

## Checkpoint 8 — 0.9.0 candidate integration

CI 47913253667 (655d6522) verify and Android passed: 77 Node, 33 Chromium, 29 WebKit runner tests, 0 failures; 72 APK assets matched. iOS cancelled, no full green result on this exact commit. Prior 47299696 CI 47909214740 passed all jobs. Certificates differ across those Android CI runs; do not assume upgrade compatibility. Version aligned to 0.9.0 / build 9 without changing app ID, database, service worker scope or product logic. Added release metadata test, candidate artifact labels and screenshot upload even on browser failure, field acceptance matrix and current docs. New candidate CI pending; no merge or publication. 1.0 blocked by physical-device and same-key upgrade acceptance.

## 0.9.0 accepted automated baseline

CI 47929263635 on 72722006: verify, Android, unsigned iOS Simulator succeeded; 78 Node, 33 Chromium, 29 WebKit runner tests, 0 failures; 72 APK assets; 50k insert/reload/year analytics 551 ms in Chromium CI; search p95 12.7 ms. Physical acceptance remains pending. Separate develop/v10-local-release branch starts from this commit; version remains 0.9.0 until release acceptance. See RELEASE-CHECKLIST.md.
