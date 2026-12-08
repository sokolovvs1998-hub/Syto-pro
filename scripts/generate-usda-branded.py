"""Import a pinned USDA Branded release, preserving label units and provenance."""
import argparse
import csv
import gzip
import hashlib
import importlib
import io
import json
import math
import re
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

gtin = importlib.import_module("generate-off-ru").gtin
RELEASE = "2026-10-29"
SOURCE = f"https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_csv_{RELEASE}.zip"
SHA = "17f1e52ea91854d8c6c266487597bf1dd6ce63441bfe27c9e61f64e2768440c7"
EXPANSION_SHA = "8083c1ee3d64d34b2ce5339bfca691b5c46cc675e51a938a64cb7c7eb9eab5e5"
MAP = dict(zip(
    ("1008", "1003", "1004", "1005", "1079", "2000", "1093", "1258",
     "1087", "1089", "1090", "1092", "1162", "1114", "1178", "1057"),
    ("k", "p", "f", "c", "fib", "sugar", "sodium", "saturated",
     "calcium", "iron", "magnesium", "potassium", "vitC", "vitD", "vitB12", "caffeine"),
))
MIN_RECENT = "2022-01-01"

def records(archive, name):
    entry = next(x for x in archive.namelist() if x.rsplit("/", 1)[-1] == name + ".csv")
    with archive.open(entry) as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))

def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def clean(value):
    return " ".join(value.split())

def nutrients_ok(values):
    if not {"k", "p", "f", "c"} <= values.keys():
        return False
    if any(not math.isfinite(v) or not 0 <= v <= (1000 if k == "k" else 100 if k in {"p", "f", "c", "fib", "sugar", "saturated"} else 2000 if k == "caffeine" else 100000) for k, v in values.items()):
        return False
    return (
        sum(values[k] for k in ("p", "f", "c")) <= 105
        and values.get("sugar", 0) <= values["c"] + 2
        and values.get("saturated", 0) <= values["f"] + 2
        and (values["k"] > 0 or sum(values[k] for k in ("p", "f", "c")) <= 1)
    )

def category(name):
    groups = [
        ("sport", r"sport|nutrition bars|protein supplement"),
        ("dairy", r"yogurt|cheese|dairy|milk|egg"),
        ("meat", r"meat|poultry|sausage"),
        ("fish", r"fish|seafood"),
        ("veg", r"vegetable|mushroom"),
        ("fruit", r"fruit"),
        ("beans", r"bean|legume"),
        ("nuts", r"nut|seed"),
        ("bread", r"bread|roll|tortilla"),
        ("groats", r"cereal|rice|pasta|flour|grain"),
        ("dishes", r"soup|meal|entree|pizza|prepared|sandwich"),
        ("sweets", r"candy|dessert|chocolate|cookie|cake|ice cream"),
        ("snacks", r"snack|chip|cracker"),
        ("condiments", r"sauce|oil|dressing|condiment|spice"),
    ]
    return next((key for key, pattern in groups if re.search(pattern, name, re.I)), "unclassified")

def generate(source, off, output, limit, extend=False):
    source_sha = EXPANSION_SHA if extend else SHA
    if digest(source) != source_sha:
        raise ValueError("Unexpected USDA archive checksum")
    excluded = {row[0] for row in json.loads(off.read_text())["foods"]}
    prefix = "usda-expansion" if extend else "usda-branded"
    earliest = "2021-01-01" if extend else MIN_RECENT
    if extend:
        baseline = json.loads((output / "usda-branded.json").read_text())
        if baseline["sha256"] != SHA:
            raise ValueError("Unexpected base USDA release")
        for part in baseline["files"]:
            with gzip.open(output / part["name"], "rt", encoding="utf-8") as stream:
                excluded.update(row[0] for row in json.load(stream))
    meta = {}
    latest = {}
    stats = Counter()
    with zipfile.ZipFile(source) as archive:
        for row in records(archive, "branded_food"):
            key = gtin(row["gtin_upc"])
            if not key or key in excluded:
                stats["invalid-or-existing-gtin"] += 1
                continue
            # The label serving is explicitly in grams. Exclude prepared, inactive
            # and volumetric records, and do not convert any volume to mass.
            if (row["serving_size_unit"].lower() not in {"g", "grm"}
                or row["discontinued_date"] or row["modified_date"] < earliest
                or row["preparation_state_code"].upper() not in {"", "UNPREPARED", "AS_SOLD", "READY_TO_EAT"}):
                stats["basis-date-or-status"] += 1
                continue
            brand = clean(row["brand_name"] or row["brand_owner"])
            if not brand or len(brand) > 100:
                stats["brand"] += 1
                continue
            group = clean(row["branded_food_category"])
            fdc = row["fdc_id"]
            entry = (key, row["gtin_upc"], brand, group, clean(row["market_country"]), row["modified_date"])
            if extend:
                old = latest.get(key)
                if old and (old[1][-1],int(old[0])) >= (entry[-1],int(fdc)):
                    stats["superseded-label-edition"] += 1
                    continue
                latest[key] = (fdc,entry)
            else:
                meta[fdc] = entry
        if extend:
            meta = dict(latest.values())
            latest.clear()
        names = {}
        for row in records(archive, "food"):
            fdc = row["fdc_id"]
            if fdc in meta:
                name = clean(row["description"])
                if 2 <= len(name) <= 120 and row["data_type"] == "branded_food":
                    names[fdc] = name
        values = defaultdict(dict)
        conflicts = set()
        for row in records(archive, "food_nutrient"):
            fdc, key = row["fdc_id"], MAP.get(row["nutrient_id"])
            if key is None or fdc not in names or not row["amount"]:
                continue
            amount = float(row["amount"])
            previous = values[fdc].setdefault(key, amount)
            if previous != amount:
                conflicts.add(fdc)
    accepted = {}
    channels = defaultdict(list)
    for fdc in sorted(names, key=lambda id: (meta[id][-1], int(id)), reverse=True):
        key, code, brand, group, market, date = meta[fdc]
        if fdc in conflicts or not nutrients_ok(values.get(fdc, {})):
            stats["nutrients-or-conflicting-values"] += 1
            continue
        if key in accepted:
            stats["duplicate-gtin"] += 1
            continue
        name = names[fdc]
        category_id = category(group)
        if brand.casefold() not in name.casefold() and len(name) + len(brand) <= 117:
            name += " · " + brand
        fields = values[fdc]
        row = [key, code, fdc, name, brand, category_id,
               [fields.get(k) for k in tuple(MAP.values())[:5]],
               {k: v for k, v in fields.items() if k not in tuple(MAP.values())[:5]}, market]
        accepted[key] = row
        channels[category_id].append(row)
    chosen = []
    # Spread across categories, favoring the newest label in each category.
    for index in range(max(map(len, channels.values()), default=0)):
        for key in sorted(channels):
            if index < len(channels[key]):
                chosen.append(channels[key][index])
        if len(chosen) >= limit:
            break
    chosen = sorted(chosen[:limit], key=lambda row: row[0])
    if not chosen:
        raise ValueError("No acceptable branded foods")
    output.mkdir(parents=True, exist_ok=True)
    files = []
    block = 6000 if extend else 3000
    for part, start in enumerate(range(0, len(chosen), block), 1):
        name = f"{prefix}-{part:02}.bin"
        shard = chosen[start:start+block]
        blob = gzip.compress(json.dumps(shard, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0)
        (output / name).write_bytes(blob)
        files.append({"name": name, "first": shard[0][0], "last": shard[-1][0]})
    # Remove older surplus shards on a verified, successful regeneration.
    file_names = {shard["name"] for shard in files}
    for path in output.glob(prefix + "-*.bin"):
        if path.name not in file_names:
            path.unlink()
    manifest = {"version": 1, "release": RELEASE, "url": SOURCE, "sha256": source_sha,
                "offSha256": digest(off), "count": len(chosen), "files": files,
                "excluded": dict(stats), "categories": dict(Counter(row[5] for row in chosen))}
    (output / (prefix + ".json")).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(manifest, ensure_ascii=False))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--off", type=Path, default=Path("preview/catalog/off-ru.json"))
    parser.add_argument("--output", type=Path, default=Path("preview/catalog"))
    parser.add_argument("--limit", type=int, choices=range(1, 120001), metavar="1–120000", default=30000)
    parser.add_argument("--extend", action="store_true")
    args = parser.parse_args()
    if args.limit > 50000 and not args.extend:
        parser.error("The original pack supports up to 50,000 records")
    generate(args.source, args.off, args.output, args.limit, args.extend)
