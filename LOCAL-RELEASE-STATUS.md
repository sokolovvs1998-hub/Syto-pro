# 1.0 Local Release — checkpoint 1

Base: 72722006328c9c96d5057572f2b3baa10228f24c, CI 47929263635 all jobs passed. Baseline 0.9.0 branch preserved. Version remains 0.9.0.

Real CI screenshot artifact 16108868961 was downloaded and inspected as a contact sheet of 16 screens. Findings: four-column food filters split words at 430 CSS px; narrow recovery header wraps the action label; empty meal composer has prominent sticky save action. Targeted fixes: two columns on mobile, recovery title/action wrap as a group, empty new-meal save disabled and nonsticky; invalid portions disable save. Added browser assertions for single-line labels and empty/selected save state. Retest pending.

Android preflight: CI baseline and 0.9 debug keys differed; added separate workflow to build 0.8 and current candidate with a disposable external keystore, verify each APK and compare actual certificate, package and increasing versionCode. No secrets committed, no APK artifacts signed with the disposable key uploaded. This proves only package-level upgrade compatibility if green; physical installation and data preservation remain unverified. Python parser tests included. Full CI pending.

Remaining: screenshot review after fixes, actual iPhone/Galaxy installation, keyboard, camera/OCR, native health permissions, persistent key and actual cross-version upgrade and data transfer. Do not mark 1.0 released.

## Checkpoint 2 — actual Android upgrade smoke test

Checkpoint 1 passed full CI 48011717993 (verify/Android/iOS Simulator) and same-key CI 48011718711 (Python 2 tests; baseline 69 and candidate 72 web assets matched; package/certificate/versionCode 8 -> 9 verified). Added CI-only disposable API 35 emulator, actual `adb install` and `adb install -r`, debug WebView test harness using real app storage and validation. Synthetic fixture includes food, weight, water, goals, favorites, theme, meal plan, one imported health record, previous snapshot, food/workout drafts. Compare complete persisted snapshots and both drafts after update, then write again and relaunch. No uninstall, no production key, no real personal data. Emulator run pending; this is not physical Galaxy/Health Connect acceptance. Existing 0.9 branch unchanged.
