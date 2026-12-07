# 0.7 Personal Intelligence — development checkpoint 1

Base: 0.6 commit 1d5f313fc5f8f740398f62d8bc75e17d159ee4d4. Experimental branch, no release or data migration. Existing IndexedDB and backup schema retained: new goal history entries carry optional source and profile basis metadata. Legacy and manual entries remain readable and do not enter automatic adjustment. A user can explicitly reapply a calculated baseline; the four-week observation window then starts again.

Implemented: evidence gate, per-sport comparability, explicit unmatched planned-session guard, reasons for unavailable adaptation, before/after target confirmation, weekly report based on completed days, and no default training addition from profile sport alone. Existing adaptation formula retained. This deliberately does not infer a measured TDEE or modify historical entries. Variable daily targets are not supported by the adaptation formula yet.

Checks: 13 isolated logic assertions ran in the editing environment using a stub for the existing personalization calculation. Node integration tests added using the actual engine; full CI, physical devices, APK signing/update policy, OCR field testing, richer meal planning, sports performance comparisons, and remaining 0.7 work are outstanding. No production publication.

Next: validate with CI and actual profiles; improve variable-day model, recommendation history and comparable strength results; keep mobile field tests and fixed signing key on backlog.

## Checkpoint 2 — paired day goals and comparable strength results

Checkpoint 1 GitHub Actions verify and Android jobs passed (run 47846149014). Checkpoint 2 permits moderate, explicitly recorded variable training-day goals only with unchanged daily base, recorded activity, coverage of both day types and comparable weekly patterns. Adherence is checked against paired daily goals both across the full period and in each week; high and low weeks cannot cancel. The 240 kcal/day maximum and weekly stability thresholds are conservative product gates, not clinical thresholds. The existing adjustment heuristic remains unchanged; no physiological TDEE estimate is claimed. Applying an adaptive target with a separate day plan starts tomorrow, preserving that day's plan.

The weekly report now compares median daily best working weights in two 14-day windows for the same stable exercise ID, load mode and repetitions, requiring two separate training dates per window. It excludes warm-up, assisted and bodyweight-only sets, and does not infer a cause.

Added 3 engine tests and a mobile browser integration scenario. CI is required to validate this checkpoint. The remaining 0.7 work (robust adaptive energy model, recommendation history and meal planner) and physical device checks remain open. No release or signing-key change.

## Checkpoint 3 — local daily menu draft

Checkpoint 2 verify and Android jobs passed (run 47856983633). Added bounded, deterministic search over curated ready-to-eat USDA combinations, respecting explicit dietary preference; no automatic generation with medical restrictions, allergies or free-text constraints. A full-day draft requires existing nutrient targets and 90–105% of the energy target (supported target range 1400–4000 kcal). Macronutrients and fiber are scored but not guaranteed; micronutrients are not optimized. Preview, alternative, explicit confirmation into empty-day plan, and manual editing through the existing planner. No consumption is recorded, existing plans and food entries are not overwritten. Native storage schema unchanged. Three diet cases checked against actual catalog rows in editing environment with lightweight engine stubs; full Node and browser tests added, CI pending. Remaining: energy model, recommendation history, physical device checks, more curated menu variety and nutrition expert review.

## Checkpoint 4 — local recommendation decision history

Checkpoint 3 verify and Android jobs passed (run 47860885368). Added optional validated recommendation records, accepted/declined decisions, a scoped 14-day decline cooldown, an atomic link to a new adaptive target entry, and 28-day observational follow-up with minimum weekly coverage and superseded-target detection. No automatic decision or record when rendering; no retroactive food changes; an outdated preview requires re-review. Follow-up is recomputed from editable observations, not proof of causality. Backups preserve the optional records and reject invalid history instead of silently migrating it. History UI shows last 20 of up to 1000 records. Added four Node tests and a browser decision flow, seven isolated logic assertions passed; full CI pending. Remaining: energy model, cautious goal trend estimates, wider menu variety, device verification and final integration.
