# Regional bulk import

The previous staging-only flow is now connected to the application through
[Regional Nutrition Engine 2.0](REGIONAL-NUTRITION-ENGINE.md). Use
`python3 scripts/build-regional.py` to reproduce the included OFF supplement.

For a new supplier use a permission-reviewed source configuration, then
`python3 -m syto_catalog.engine import`, `build` and `verify`. Do not promote
unlicensed research files. Exact contracts, deltas, conflict rules, rollback,
source evidence and test commands are in the linked implementation guide.
The original `python3 -m syto_catalog.staging` interface remains available.
