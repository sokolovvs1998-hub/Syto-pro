# Regional Nutrition Engine 2.0

Production import, offline application integration, updates and rollback: [REGIONAL-NUTRITION-ENGINE.md](../REGIONAL-NUTRITION-ENGINE.md).

The original staging API below is preserved. Its check-digit-zero bug is fixed.

# Data staging (adapted from DeepSeek proposal)

Independent offline preparation, not a second application database. The existing OFF pipeline remains authoritative for ODbL content. Do not use unverified Nutrola URLs or assume its schema. No source download is built into the package. The manifest requires explicit offline redistribution permission; software cannot verify the legal evidence automatically.

CSV and JSONL (including gzip) work with the standard library. Optional streaming JSON arrays: ijson; Parquet: pyarrow; XML with flat product elements: defusedxml. No unbounded JSON fallback. Supply fieldMap in the source manifest for verified columns; all basis/market values must already be canonical. See REGIONAL-BULK-IMPORT.md.

```
python -m syto_catalog.staging stage supplier.csv rights.json staging.db --format csv
python -m syto_catalog.staging export staging.db reviewed.csv reviewed-rights.json
python scripts/import-licensed-regional.py reviewed.csv reviewed-rights.json
```

The SQLite database keeps accepted observations, duplicates, and conflicting identities; exports exclude conflicting SKU and GTIN groups. It never fills missing macros from other records or merges different barcodes just because names match. Distinct barcode-less SKU records are retained in staging. The downstream importer preserves distinct valid GTINs even when names and macros match. Exact barcode-less matches are conservatively deduplicated; review the source SKU report. Preserve the original file and manifest to reproduce the import. Review reports and actual redistribution rights before publishing. Do not commit temporary databases or raw supplier files. No new real products are included by this change.

The reviewed manifest records both source and exported CSV checksums. The runtime importer rejects a changed reviewed CSV before modifying the target. End-to-end CI uses synthetic fixtures only and tests distinct GTINs, conflict quarantine, idempotence, and unchanged existing records. Optional reader formats are not covered by this end-to-end test.
