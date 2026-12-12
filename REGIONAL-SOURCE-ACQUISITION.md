# Independent source acquisition — 09.12.2026

**Deferred:** no external partnership or licensing outreach until a useful closed beta has been tested and the owner explicitly approves commercial discussions. No paid data. Contacts below are future references only, not tasks to execute now. See [CLOSED-BETA-STRATEGY.md](CLOSED-BETA-STRATEGY.md).

## SEKVO
https://sekvo.site/how-we-count.html describes a regional OFF layer and retail sources. A public redistributable full dump has not been verified. Contact: support@sekvo.site. After the commercial-stage gate, request an export sample and actual agreement covering commercial offline distribution, provenance per record, sublicensing, fees, updates, and deduplication. Do not extract the app's private backend or distribute an unlicensed database.

## Nutrola
https://nutrola.app/en/blog/nutrola-open-food-nutrition-dataset-download advertises 500k+ CC BY-SA 4.0 entries. The exact GitHub repository and latest-release API returned 404. No working archive or regional record count verified. After the commercial-stage gate, contact the publisher for the official archive and checksum; do not count advertised records as imported.

## OFF recovery
Recover only missing kcal from source energy in kJ (divide by 4.184, verify macro consistency), or preserve a longer name up to 120 characters. Keep missing protein/fat/carbs excluded, no guessed brand, no fabricated barcode. Existing cards immutable. CI counts actual newly recovered cards by rejection reason; a zero result is possible.

## Supplier export request
CSV/JSON/Parquet with stable SKU, GTIN where available, name, brand, manufacturer, market, energy, protein, fat, carbohydrates, per-100g/ml basis, source, updated timestamp, license. Request counts by complete nutrition and market. Import via scripts/import-licensed-regional.py only after rights review.

## Engine 2.0 update — 11.12.2026

Rechecked the advertised Nutrola GitHub repository: API returned 404; still zero
imported records. Existing authorized OFF acquisition is reused: 891 observations
absent from atelier baseline, 856 accepted, 35 held for review. Source inputs and
checksums are pinned in `syto_catalog/sources/off.json`. No outreach, purchase or
new retailer access was initiated. The implementation and source policy now live
in `REGIONAL-NUTRITION-ENGINE.md`.
