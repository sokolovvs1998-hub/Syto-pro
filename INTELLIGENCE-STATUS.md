# 0.7 Personal Intelligence — development checkpoint 1

Base: 0.6 commit 1d5f313fc5f8f740398f62d8bc75e17d159ee4d4. Experimental branch, no release or data migration. Existing IndexedDB and backup schema retained: new goal history entries carry optional source and profile basis metadata. Legacy and manual entries remain readable and do not enter automatic adjustment. A user can explicitly reapply a calculated baseline; the four-week observation window then starts again.

Implemented: evidence gate, per-sport comparability, explicit unmatched planned-session guard, reasons for unavailable adaptation, before/after target confirmation, weekly report based on completed days, and no default training addition from profile sport alone. Existing adaptation formula retained. This deliberately does not infer a measured TDEE or modify historical entries. Variable daily targets are not supported by the adaptation formula yet.

Checks: 13 isolated logic assertions ran in the editing environment using a stub for the existing personalization calculation. Node integration tests added using the actual engine; full CI, physical devices, APK signing/update policy, OCR field testing, richer meal planning, sports performance comparisons, and remaining 0.7 work are outstanding. No production publication.

Next: validate with CI and actual profiles; improve variable-day model, recommendation history and comparable strength results; keep mobile field tests and fixed signing key on backlog.
