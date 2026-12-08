"""Regional product identities from the pinned OFF dump, never nutrition substitutes."""
import argparse, json, re, hashlib
from collections import Counter
from pathlib import Path
from importlib.util import spec_from_file_location,module_from_spec
spec=spec_from_file_location("off",Path(__file__).with_name("generate-off-ru.py"))
off=module_from_spec(spec);spec.loader.exec_module(off)

def convert(p, existing):
    code=off.gtin(p.get("code"))
    if not code or code in existing:return None
    if p.get("obsolete"):return None
    markets=sorted(set(p.get("countries_tags") or []) & off.EXPANDED_REGIONS)
    if not markets:return None
    names={n.get("lang"):n["text"].strip() for n in p.get("product_name") or [] if isinstance(n,dict) and isinstance(n.get("text"),str) and n["text"].strip()}
    name=names.get("ru") or names.get(p.get("lang")) or names.get("main") or names.get("en")
    if not name or len(name)>120 or len(name)<3 or name.casefold() in off.PLACEHOLDERS or not any(c.isalpha() for c in name):return None
    brand=(p.get("brands") or "").strip()[:100]
    categories=sorted({x for x in p.get("categories_tags") or [] if isinstance(x,str) and x.startswith("en:") and len(x)<=200})[:80]
    if not brand and not categories:return None
    aliases=sorted({v for k,v in names.items() if k in off.LOCAL_LANGUAGES and v!=name and 3<=len(v)<=120 and v.casefold() not in off.PLACEHOLDERS and any(c.isalpha() for c in v)})
    return {"gtin":code,"sourceCode":p["code"],"name":name,"brand":brand,"markets":markets,"categories":categories,"aliases":aliases,"nutritionStatus":"not-verified","sourceUrl":"https://world.openfoodfacts.org/product/"+p["code"]}

def generate(parquet, active, output):
    import duckdb
    pack=json.loads(active.read_text(encoding="utf-8"))
    existing={r[0] for r in pack["foods"]}
    db=duckdb.connect()
    db.execute("SET threads=4")
    cursor=db.execute("""SELECT code,product_name,brands,categories_tags,countries_tags,lang,obsolete
      FROM read_parquet(?) WHERE list_has_any(countries_tags, ?)
      ORDER BY coalesce(last_modified_t,0) DESC,code""",[str(parquet),sorted(off.EXPANDED_REGIONS)])
    keys=[x[0] for x in cursor.description]
    rows={};scanned=0
    while batch:=cursor.fetchmany(2048):
        for values in batch:
            scanned+=1
            row=convert(dict(zip(keys,values)),existing)
            if row and row["gtin"] not in rows:rows[row["gtin"]]=row
    if not rows:raise ValueError("Empty identity pack")
    payload={"version":1,"source":"Open Food Facts contributors","license":"https://opendatacommons.org/licenses/odbl/1-0/","revision":pack["revision"],"sourceUrl":pack["url"],"activePackSha256":hashlib.sha256(active.read_bytes()).hexdigest(),"status":"identity-only; never use for nutrition calculations; market reported by source; not verified labels","count":len(rows),"scanned":scanned,"markets":dict(Counter(c for r in rows.values() for c in r["markets"])),"products":[rows[k] for k in sorted(rows)]}
    assert not existing.intersection(rows)
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    print(json.dumps({k:v for k,v in payload.items() if k!="products"},ensure_ascii=False))

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for arg in ("parquet","active","output"):p.add_argument(arg,type=Path)
    a=p.parse_args();generate(a.parquet,a.active,a.output)
