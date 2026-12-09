# Regional bulk import

Use only a supplier export with documented permission for offline redistribution inside the app (including commercial distribution if applicable). The importer verifies a declared approval field, not the legal validity of the evidence. Review the actual agreement before use.

CSV fields: sku,name,brand,basis,sourceUrl,market,kcal,protein,fat,carbs,gtin. Basis must be 100g or 100ml. Market uses en:russia etc. GTIN is optional and is stored as identity metadata; scanner integration for this new layer is not yet implemented. No estimated or missing macros. JSON manifest: source, sourceId, license, permissionEvidence, offlineRedistributionAllowed. Run `python3 scripts/import-licensed-regional.py export.csv rights.json`. Review report and conflicts, run Python and npm tests before release. Current research-only extracts are not authorized inputs.
