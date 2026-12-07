"""Build the optional USDA SR28 catalogue from the official ABBREV.txt file."""
import csv
import gzip
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
fields = {"sugar": 9, "sodium": 15, "saturated": 44, "calcium": 10, "iron": 11,
          "magnesium": 12, "potassium": 14, "vitC": 20, "vitD": 41, "vitB12": 31}
curated = {line.split("\t")[0] for line in (root / "scripts/sr28-map.tsv").read_text().splitlines()}

def number(value):
    return float(value) if value.strip() else None

source = Path(sys.argv[1])
digest = hashlib.sha256(source.read_bytes()).hexdigest()
if digest != "289acf4a3f1e019f318e46c5558944a77add116e985b9f31fe17637542c40777":
    raise ValueError(f"Unexpected USDA archive: {digest}")
rows, used = [], set(curated)
with source.open(encoding="latin1") as file:
    for row in csv.reader(file, delimiter="^"):
        code = row[0].strip("~")
        name = " ".join(row[1].strip("~").split())
        if not re.fullmatch(r"[0-9]{5}", code) or not name or code in used:
            continue
        figures = [number(row[index]) for index in (3, 4, 5, 7, 8)]
        if all(value is None for value in figures):
            continue
        used.add(code)
        extras = [number(row[index]) for index in fields.values()]
        rows.append([code, name, *figures, extras])

destination = root / "preview/catalog/sr28.json.gz"
bundle = {"version":1,"columns":list(fields),"foods":sorted(rows)}
destination.write_bytes(gzip.compress(json.dumps(bundle,ensure_ascii=False,separators=(",",":")).encode(),mtime=0))
print(f"{len(rows)} additional records, {destination.stat().st_size} bytes")
