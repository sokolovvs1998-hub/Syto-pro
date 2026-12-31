# Connectivity Studio — dev checkpoint

Base: `develop/final-product-rc` at `fe2e37f3c278130564e9983ff00f203334c1453a`.

## Changes
- Barcode recognition accepts GS1 Data Matrix with a leading AI 01 and verified GTIN, including the bundled ZXing reader. The serial and crypto payload are discarded before lookup. Unsupported or corrupt codes are rejected. Photo, live camera and manual entry remain.
- Product results use individual nutrient tiles, preserve missing values, check the response's barcode when available, and reject corrupted names rather than showing them as a valid product.
- Label OCR opens with a structured nutrient preview; the raw OCR text is available under a disclosure. Low-confidence text cannot automatically become a product name, and the existing explicit review remains.
- Health Connect uses the device timezone at the measurement instant when the record omits an offset; such readings are labeled as estimates. Exact same-source duplicate samples are excluded from daily totals and sleep-stage timelines without deleting raw records. Overlap conflicts and separate sources remain explicit.
- Health settings show seven days of metric availability with per-day states, source navigation and import actions. An unchanged successful sync now refreshes the last import stamp.
- No server, paid AI model, database migration or catalog expansion is required.

## Verification
- Local: new regression suite and existing health-data tests (12 tests), including actual ZXing/WASM Data Matrix reading, large record imports, source conflict and duplicate handling.
- Not yet verified on a physical Galaxy Watch/S26 Ultra: Android permissions, Samsung Health export behavior, actual camera capture, and missing-offset travel history. The device timezone estimate is not proof of the original timezone.

## Side-by-side preview
Build with `-PsytoStudioPreview` for a separate debug application ID, `app.sytopro.mobile.studio`, and the launcher name «СЫТО Studio». The existing production and Summit packages remain installed and their storage is separate. A new preview starts with an empty diary; use the app's backup export/import only if you want to copy your diary. New Health Connect permissions are required for the separate application.
