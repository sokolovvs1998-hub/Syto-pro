# Orbit — design freeze

The approved violet Orbit concept is the reference. The design implementation is frozen at `b09cceedf5e306bae9b0fc58f72e8c3cdf72f804`; further changes should be targeted defects only, not a new design concept.

## Scope
- Home: local planet artwork, real readiness, daily readings, weekly calendar with direct date selection.
- Recovery: interactive sleep stage dial, gap-safe measurements, weekly history, recovery and HRV.
- Nutrition: energy ring, three macro mini-rings, diary and existing photo functionality.
- Sport: approved athlete artwork extracted from the concept, weekly plan, actual rest countdown and existing training controls.
- Analytics and body: period controls, interactive sleep overview, real measurements, reference anatomy.
- Appearance: Orbit, Light and Amber, accent palette, effects, backgrounds and existing settings.

## Deliberate differences from the concept
Missing measurements are not replaced with mock scores. Readiness is the recorded self-assessment, lean mass is not called muscle mass, the coach is local rather than cloud AI. Existing functional controls are preserved, including date navigation and data import. Anatomy is a reference illustration rather than a personalized body scan. Meal photos are real user photos if present. The athlete cover uses a cropped image from the approved artwork; its original resolution is limited.

## Verification
- Run 48656863495: Chromium and WebKit passed at 320, 390 and 430 px.
- Run 48735192923: Chromium passed the expanded checks including artwork and body view; WebKit was still running when this freeze note was prepared.
- The consolidated date picker and its CSS were added after that verified Chromium snapshot. The latest code is subject to the existing Orbit verification workflow.
- No claim of pixel-identical rendering or verified Android/iOS release. No production release or main-branch update.

The next phase is device acceptance and targeted regression correction, not further creative redesign.
