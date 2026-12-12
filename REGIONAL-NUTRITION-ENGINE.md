# Regional Nutrition Engine 2.0

Working branch: `develop/regional-nutrition-engine-v2`, based on verified
`develop/atelier-design` HEAD `f0f5778a435d5b97532e64b06e46444c0d8736fd`.
No public release, main changes, Orbit restyling, sports/sleep/recovery changes,
or user database migration are part of this work.

## Actual delivered data

The application retains its 11,385 previous OFF cards and gains **856 distinct
cards**, for **12,241 OFF cards**. Existing generic, recipe, USDA and exercise
libraries are retained and are not counted as newly imported food records.

Input: **891** additional records present in `develop/ru-market-catalog` but
absent from the application baseline. **856 accepted, 35 quarantined**:
27 without an explicit supported sales market, 7 energy/macro contradictions,
1 impossible mass balance. No newly accepted duplicate barcode or conflicting
identity. Source count: **1, Open Food Facts**. These are newly integrated
records from an already acquired export, not 856 fresh downloads or a new
independent provider. No synthetic benchmark fixture enters the application.

| Explicit sales market | New cards |
|---|---:|
| Russia | 821 |
| Kazakhstan | 11 |
| Armenia | 10 |
| Belarus | 5 |
| Kyrgyzstan | 5 |
| Azerbaijan | 4 |
| Uzbekistan | 3 |
| Tajikistan / Turkmenistan | 0 |

37 unique cards have at least one supported CIS market other than Russia.
Two also list Russia, hence `821 + 37 - 2 = 856`. Country counts are
non-exclusive **sales markets**, not manufacturer nationality or current store
availability. Missing manufacturer and label-update dates remain null.

Using the application's existing classifier: dairy 165, bread 80, groceries 77,
prepared dishes 48, fish 32, meat 17, sports nutrition 11, drinks 5; sweets 111,
nuts 33, snacks 15, condiments 14, vegetables 11, legumes 7, fruit 4, other 2.
224 remain unclassified; no category is fabricated to fill a target.

## Rights and acquisition

The included database subset and its JSONL input are made available under
**ODbL 1.0**, attributed to **Open Food Facts contributors**. Individual contents
are under the Database Contents License. No images or marketing descriptions
are copied. Preserve attribution and applicable share-alike obligations when
distributing this adapted database. Other catalogs and user records are separate.

Primary evidence checked on 2026-12-11:

- https://openfoodfacts.github.io/openfoodfacts-server/api/tutorials/license-be-on-the-legal-side/
- https://huggingface.co/datasets/openfoodfacts/product-database
- https://opendatacommons.org/licenses/odbl/1-0/
- https://opendatacommons.org/licenses/dbcl/1-0/

`syto_catalog/sources/off.json` pins the input SHA-256, upstream Git commit,
upstream package checksum and declared export revision/URL. The upstream pack
is append-only and combines previous snapshots: its revision is export-level
provenance, **not an invented modification date for every label**. The original
pack remains retrievable from that commit. `off-regional.jsonl` contains exactly
the 891 additional source observations, so the build needs no live API.

Nutrola's advertised GitHub dataset returned 404 during this work; **0 imported**.
FOODpedia's historical license listing alone is insufficient evidence of a
currently obtainable, authoritative nutrition dump; **0 imported**. Retailer
web pages do not by themselves grant database redistribution rights. No retailer
scraping, purchase, subscription, outreach, or extraction of private endpoints
was performed. See `RETAIL-SOURCES.md` for the acquisition register.

Source review is a human responsibility. Approval flags in configuration
**record existing permission**; the importer cannot verify or grant legal rights.
OFF is community-contributed label data: passing these technical checks is not
manual verification of every package or a guarantee that the recipe is current.

## Reproduce the shipped catalog

Python 3.11+ and Node.js 24. JSONL/CSV processing uses Python's standard library.

```sh
npm ci
python3 scripts/build-regional.py
python3 -m syto_catalog.engine verify preview/catalog/regional-v2
python3 -m unittest discover -s tests -p regional_engine_test.py
npm test
npm run build
npx playwright install chromium
node --test tests/regional-browser.cjs
```

`npm run regional:build`, `regional:test`, `regional:verify`, `regional:browser`
and `regional:bench` are shortcuts. Supply `SYTO_CHROMIUM=/path/to/browser` for
an installed compatible Chromium. CI builds and verifies this branch without
publishing a site or APK. `git diff --exit-code` checks that rebuilding committed
source observations produces identical packages, manifest and review queue.

## Import another licensed source

1. Review the actual redistribution terms for the offline APK and web build.
   Keep incompatible licensed databases separate; do not combine a closed
   proprietary feed with the ODbL-derived database without reviewing obligations.
2. Produce CSV or JSONL with one source observation per line, using confirmed
   values. Unknown optional fields are null or omitted, never zero-filled.
3. Add a configuration JSON based on `syto_catalog/sources/off.json`. Set
   `sourceId` (stable lowercase namespace), `source`, `license`,
   `permissionEvidence`, `offlineRedistributionAllowed: true`,
   `publicWebDistributionAllowed: true`, `input`, `format`, and the actual
   `sha256` of the input. These approvals must have real supporting evidence.
   `fieldMap` maps canonical field names to supplier column names. Use
   `delimiter: ";"` when appropriate. `updatedAt` belongs on each record if
   supplied; the import date must not replace it.
4. Stage/import, inspect `review.jsonl` and build without changing application
   code. For several sources, repeat `import` into the same working database.

```sh
python3 -m syto_catalog.engine import /tmp/regional.sqlite syto_catalog/sources/off.json
python3 -m syto_catalog.engine import /tmp/regional.sqlite /path/to/supplier.json
python3 -m syto_catalog.engine build /tmp/regional.sqlite preview/catalog/regional-v2 \
  --baseline preview/catalog/off-ru.json --review syto_catalog/reports/review.jsonl
python3 -m syto_catalog.engine verify preview/catalog/regional-v2
```

For a clean reproducible multi-source build, use repeatable
`--source configuration.json` arguments to `scripts/build-regional.py`.
The JSON/Parquet/XML readers from the original staging module remain available;
they require `ijson`, `pyarrow`, or `defusedxml` respectively. There is no unsafe
XML parser fallback and no whole-export JSON loading fallback. Malformed input
aborts the transaction rather than activating a partial snapshot.

| Record field | Contract |
|---|---|
| sku | Required stable source SKU, text |
| name / brand | Name required; absent brand stays empty |
| gtin | Optional valid EAN-8, UPC-A, EAN-13 or GTIN-14; canonical 14 digits |
| basis | Exactly `100g` or `100ml`; never infer density |
| kcal, protein, fat, carbs | Required finite per-100 values |
| market | Explicit `en:russia`, `en:belarus`, etc.; JSON array for several markets |
| sourceUrl | HTTPS product/source evidence URL |
| manufacturer | Optional confirmed producer |
| fiber | Optional grams, null when unknown |
| extras | Known app nutrient keys with app units; see `food-detail.js` |
| category / subcategory / categoryTags | Optional explicit taxonomy; unknown stays unclassified |
| package | Optional `{value: 900, unit: "ml"}`; no density inference |
| portions | Optional `[{value: 30, unit: "g", label: "Порция"}]`, same basis as product |
| updatedAt | Optional source-provided ISO date/time |

## Identity and quality policy

- OFF identifiers remain `off-<canonical GTIN>`. Other sources use the prior
  licensed-feed convention `ru-fact-<sourceId>-<SHA256(SKU)[:24]>`.
- Reuse existing streaming readers and GTIN rules from `syto_catalog/staging.py`.
  Fix the original validator's missing final modulo for check digit zero.
- Never deduplicate by similar names. Different fat levels, flavours, units,
  nutrition, package sizes or portions on one identity create a conflict.
- Block all linked observations when a source SKU conflicts. Block all cards
  sharing a conflicting barcode, including competing sources. Do not merge
  nutrients from different rows. Exact duplicates select one complete payload
  deterministically; provenance observations remain in the working SQLite DB.
- Require explicit regional markets, nutrition basis and source evidence.
  Existing baseline barcodes stay authoritative and are not replaced by this
  additive layer. A future baseline update requires its own compatibility review.
- Reject non-finite/negative/out-of-range values, grams whose macro sum exceeds
  100.5 g, sugar above carbohydrate, saturated fat above total fat, and large
  energy inconsistencies. Energy comparison uses 4/9/4 plus known fiber at 2
  kcal/g, with max(25 kcal, 20%) tolerance. Products with alcohol/polyols or other
  unsupported energy contributions can require manual review.
- Gram mass balance is not imposed on 100 ml without density evidence. Obvious
  category contradictions are rejected; taxonomy coverage is intentionally
  conservative and does not amount to a complete ontology validator.
- Rejected/conflicting raw observations remain in SQLite and in the deterministic
  `syto_catalog/reports/review.jsonl`. The queue is **not shipped in runtime assets**.
  Resolve by correcting evidence in a reviewed source input and reimporting;
  there is no button that silently approves suspect records.

## Versions, deltas and rollback

Import fingerprints include input/configuration checksums and validator code.
An identical import is a no-op and cannot rewind a newer active source. Default
mode is a complete **source snapshot**. A new source snapshot replaces that
source's previous observations; it never deletes a different source's records.

For incremental input, configure `mode: "delta"` and `baseRun` equal to the
current source import's returned run hash. Incoming SKUs replace their previous
observations. A record `{sku: "old-sku", deleted: true}` explicitly withdraws a
SKU. A wrong base is rejected. An invalid replacement goes to review rather than
silently retaining the old supposedly current card. Import activation is atomic.

Export uses 16 stable hash partitions, splitting each at 1,000 cards. Packages
are SHA-256-addressed. Export writes all packages first, then atomically replaces
`manifest.json`; versioned manifests remain available. The same normalized
observations produce identical package bytes. Changed input ordering may alter
source/audit hashes but not the accepted package payloads.

```sh
python3 -m syto_catalog.engine diff old/manifest.json new/manifest.json
python3 -m syto_catalog.engine rollback preview/catalog/regional-v2 VERSION_SHA256
```

Rollback verifies the selected manifest and packages before switching the pointer.
A source-database rollback is intentionally not implicit: reimport a reviewed
snapshot into a fresh working DB when changing source history. Keep working DBs
and permission evidence in appropriate private durable storage outside git when
required by their license. No user database is used by these commands.

## Application integration and capacity

`regional-catalog.js` uses the separate `syto-regional-nutrition-v2` IndexedDB.
Rows have indexed ID, canonical barcode and multi-entry normalized word tokens.
Queries choose the longest typed prefix/alias group and filter remaining terms;
a full index count on common words would itself scan too many rows.
Only up to 1,000 products are decoded during package installation and at most
500 displayed/resolved products are retained in the UI cache. No array containing
the whole new catalog is built for searching.

The shared food picker serves both diary and meal planning; recipe search and
scanner call the same engine. Custom products retain precedence, including when
an edited custom card no longer matches an original source name. Snapshotting
keeps ID, per-100 values, units, portions and provenance in diary/recipe/plan
records. Updating the reference catalog cannot rewrite historical nutrition.
Backup validation remains compatible; no storage schema migration is added.

Existing search results display immediately during initial indexing. New results
have generation checks so an older asynchronous query cannot replace a newer
query or a closed form. Failure leaves the existing catalog usable and indicates
that the regional supplement is unavailable.

The application verifies manifest/package hashes, counts, formats, nutrition and
cross-package ID/barcode uniqueness. It commits the active manifest only after
all packages are installed. Unchanged package hashes are reused from IndexedDB;
failed or interrupted installs cannot replace the active catalog. The previous
catalog's packages remain for `await SytoRegional.rollback()`; the rejected
version is remembered across restarts. Other obsolete packages are garbage
collected. Browser updates reuse content-addressed packages in the service worker
cache and download assets in batches of 16. All packages are bundled in the APK
and cached for web offline use after successful installation.

The contract allows 1,000,000 records and 4,096 packages. The disk pipeline
was verified at 300,000 synthetic cards; the browser engine was measured
at 100,000 with its initial broad-search implementation, and the final search
was measured at 30,000. Measurements and important limits are recorded in
`syto_catalog/reports/performance.json`. A 300,000-card browser installation
was not completed; its first-install indexing time needs further optimization.
At very broad prefixes, search examines at most 400 candidate rows and asks
the user to narrow the query. Exact GTIN and ID lookup do not use that cap.
This is bounded top-results retrieval, not exhaustive enumeration/pagination.
For 30,000 synthetic cards in desktop Chromium, final median exact search was
0.3 ms versus 11.2 ms before, barcode 0.4 ms versus 31.8 ms, and broad
search 15.6 ms versus 33.9 ms. Initial installation still took 91.7 seconds;
these timings are not Samsung device measurements.

## Verification and remaining limits

New tests cover GTIN zero/UPC equivalence, snapshot replay, order-independent
package content, delta updates/deletions, rollback, malformed-input atomicity,
rights/checksum gates, incomplete/invalid nutrition, conflicting SKUs and GTINs,
fat/flavour/unit/package distinctions, source collisions, offline reload,
favorites, runtime package integrity and real diary/recipe/plan/scanner paths.

A pre-existing `tests/browser.cjs` nutrition run fails at its shared startup
selector for heading `Сегодня`: Orbit renders a time-dependent greeting instead.
That suite has not been represented as passing; the new browser test starts from
the current application state and exercises the affected flows directly.

Remaining work:

- More permitted source exports: only one provider is integrated in this change.
- Review the 35 quarantined rows and improve taxonomy for 224 unclassified cards
  using evidence. No invented manufacturer, package size or last-modified date.
- Phone-specific benchmarks on the target Samsung; desktop Chromium results do
  not establish real-device latency, quota or battery behavior.
- Initial large-database installation still builds local indexes; 100,000
  synthetic cards took 7.2 minutes and about 104 MB on desktop Chromium. It consumes
  time and disk. Web offline availability requires one completed download/index
  installation. Browsers may evict origin data; native bundled packages can
  reconstruct it. Storage/quota failures retain the previous active version.
- Prefix/alias search is indexed; typo correction remains in the legacy search.
  Very broad results are bounded and are not a full export of all matches.
- Existing legacy catalog loading remains unchanged and can still allocate its
  own in-memory indexes. The new bounded engine does not falsely claim to have
  migrated those libraries or eliminated all application memory costs.
- No UI for reviewing source conflicts or administering rollback. CLI/runtime
  APIs are provided and tested. No external source is polled automatically;
  acquisition is an explicit rights-reviewed build input.
