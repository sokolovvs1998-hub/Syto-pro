"""Generate the Russian catalog from USDA SR28 ABBREV.txt (Table 16)."""
import csv
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
nutrients = {"sugar": 9, "sodium": 15, "saturated": 44, "calcium": 10, "iron": 11,
             "magnesium": 12, "potassium": 14, "vitC": 20, "vitD": 41, "vitB12": 31}
unit_names = {"cup": "Стакан (мерный)", "tbsp": "Ст. ложка", "tsp": "Ч. ложка",
              "slice": "Ломтик", "clove": "Зубчик", "package": "Упаковка",
              "large": "Крупная штука", "medium": "Средняя штука",
              "small": "Небольшая штука", "piece": "Штука"}
descriptions = {"chopped": "измельчённый", "sliced": "нарезка", "mashed": "пюре",
                "diced": "кубиками", "shredded": "тёртый", "packed": "утрамбованный",
                "whole": "целый", "dry": "сухой", "cooked": "готовый"}

def number(value):
    return float(value) if value.strip() else None

def measure(row, index):
    count_description = row[index + 1].strip("~").lower()
    matched = re.fullmatch(r"1 (cup|tbsp|tsp|slice|clove|package|large|medium|small|piece)(?:, ([a-z ]+))?", count_description)
    factor = number(row[index])
    if not matched or not factor or not 1 <= factor <= 5000:
        return None
    kind, detail = matched.groups()
    if detail and detail not in descriptions:
        return None
    label = unit_names[kind] + (" · " + descriptions[detail] if detail else "")
    return {"id": f"usda-{index}", "label": label, "factor": factor, "origin": "USDA SR28"}

with open(sys.argv[1], encoding="latin1") as source:
    sr28 = {row[0].strip("~"): row for row in csv.reader(source, delimiter="^")}
rows = []
codes = set()
for line in (root / "scripts/sr28-map.tsv").read_text().splitlines():
    code, name, category, diet, portion = line.split("\t")
    if code in codes:
        raise ValueError(f"Duplicate USDA id: {code}")
    codes.add(code)
    row = sr28[code]
    values = [number(row[i]) for i in [3, 4, 5, 7, 8]]
    extras = {key: value for key, i in nutrients.items() if (value := number(row[i])) is not None}
    portions = [value for index in [48, 50] if (value := measure(row, index))]
    rows.append([code, name, category.strip(), diet, int(portion), *values, extras, portions])
    print(code, name, row[1])
(root / "preview/src/catalog-data.js").write_text(
    "/* USDA National Nutrient Database for Standard Reference, Release 28. */\n"
    "globalThis.SytoCatalogRows = [\n" +
    "".join("  " + json.dumps(row, ensure_ascii=False) + ",\n" for row in rows) + "];\n",
    encoding="utf-8"
)
