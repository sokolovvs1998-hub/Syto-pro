"""Generate verified per-100 g rows from the USDA SR28 ABBREV.txt distribution."""
import csv
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with open(sys.argv[1], encoding="latin1") as source:
    sr28 = {row[0].strip("~"): row for row in csv.reader(source, delimiter="^")}
rows = []
for line in (root / "scripts/sr28-map.tsv").read_text().splitlines():
    code, name, category, diet, portion = line.split("\t")
    row = sr28[code]
    values = [float(row[i]) if row[i] else None for i in [3, 4, 5, 7, 8]]
    rows.append([code, name, category.strip(), diet, int(portion), *values])
    print(code, name, row[1])
(root / "preview/src/catalog-data.js").write_text(
    "/* USDA National Nutrient Database for Standard Reference, Release 28. */\n"
    "globalThis.SytoCatalogRows = [\n" +
    "".join("  " + json.dumps(row, ensure_ascii=False) + ",\n" for row in rows) + "];\n",
    encoding="utf-8"
)
