# Retail feed contract

Use a CSV export supplied by a retailer, manufacturer or licensed dataset vendor. Headers: source_id,name,brand,source_url,market,gtin,basis,kcal,protein,fat,carbs. A missing barcode is allowed for loose products and prepared dishes. Basis must be 100g or 100ml. No fabricated macros or estimated brand data.

Provide approval.json containing source, license, evidence, approvedBy, date, offlineDistributionApproved=true and publicWebDistributionApproved=true. These fields document existing rights, not self-issued permission. Keep original export private unless rights permit publication.

Run python scripts/import-retail-feed.py feed.csv approval.json output.json. The generated pack is a validated intermediate for future integration, not automatically connected to the UI. Reject ambiguous units, missing macros and conflicting duplicates. Never publish unapproved research output.
