# Retail feed contract

A retailer/manufacturer CSV or JSONL must come with actual rights permitting
redistribution in both the offline app and web build. Approval fields record
that decision; they do not grant permission. No retailer has been approved or
imported as an independent source in this change.

Use the canonical source contract in
[REGIONAL-NUTRITION-ENGINE.md](REGIONAL-NUTRITION-ENGINE.md). Existing supplier
headers can be mapped without changing application code:

```json
{"fieldMap":{"sku":"source_id","sourceUrl":"source_url","gtin":"gtin"}}
```

Markets use explicit `en:russia`, `en:belarus`, etc. Convert supplier country
codes using a reviewed adapter before import. Do not infer countries from
barcode prefixes or translate grams into milliliters without density evidence.
Only complete validated food records reach search, scanner, recipes and diary.
