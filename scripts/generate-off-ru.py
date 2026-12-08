"""Build a separate ODbL offline catalog from a pinned official OFF Parquet export.
This is a bulk export, not mass API scraping. No user data or network runtime.
"""
import argparse, json, math, re, hashlib
from collections import Counter
from pathlib import Path

REVISION="268043bd839cfc5a8f8ca318ebbfb7596f196f8d"
SOURCE="https://huggingface.co/datasets/openfoodfacts/product-database/resolve/"+REVISION+"/food.parquet"
REGIONS={"en:russia","en:belarus","en:kazakhstan","en:kyrgyzstan","en:armenia","en:uzbekistan"}
LIMIT=100000
def gtin(code):
 if not isinstance(code,str) or not re.fullmatch(r"(?:\d{8}|\d{12,14})",code) or set(code)=={"0"}: return None
 if (10-sum(int(d)*(3 if i%2==0 else 1) for i,d in enumerate(reversed(code[:-1])))%10)%10!=int(code[-1]): return None
 # Reject internal/variable-price retailer codes (including EAN-13 20–29).
 if code.zfill(13).startswith(("02","20","21","22","23","24","25","26","27","28","29")): return None
 return code.zfill(14)

def convert(p):
 code=gtin(p.get("code"))
 if not code:return None,"barcode"
 if p.get("obsolete") or p.get("no_nutrition_data") or p.get("data_quality_errors_tags"):return None,"source-quality"
 countries=set(p.get("countries_tags") or [])
 if not (countries & REGIONS or p.get("lang")=="ru"):return None,"region"
 names={x.get("lang"):x.get("text") for x in p.get("product_name") or [] if isinstance(x,dict) and isinstance(x.get("text"),str) and x["text"].strip()}
 name=names.get("ru") or names.get("main") or names.get(p.get("lang")) or names.get("en")
 if not name or len(name.strip())>105:return None,"name"
 name=name.strip()
 brand=(p.get("brands") or "").strip()[:100]
 if not brand:return None,"brand"
 # Only as-sold per-100 data with explicit basis; never convert grams to ml.
 basis=p.get("nutrition_data_per")
 volume=str(p.get("product_quantity_unit") or "").lower() in {"ml","cl","dl","l","fl oz"}
 categories=p.get("categories_tags") or []
 if basis not in {"100g","100ml"} or (basis=="100g" and (volume or "en:beverages" in categories)):return None,"basis"
 fields={n["name"]:n.get("100g") for n in p.get("nutriments") or [] if isinstance(n,dict) and isinstance(n.get("name"),str)}
 def value(key,maxval):
  v=fields.get(key)
  return v if type(v) in (float,int) and math.isfinite(v) and 0<=v<=maxval else None
 k=value("energy-kcal",1000); proteins=value("proteins",100); fat=value("fat",100); carbs=value("carbohydrates",100)
 if None in [k,proteins,fat,carbs]:return None,"macros"
 if proteins+fat+carbs>105:return None,"mass-balance"
 sugar=value("sugars",100); saturated=value("saturated-fat",100)
 if sugar is not None and sugar>carbs+2:return None,"sugar"
 if saturated is not None and saturated>fat+2:return None,"saturated"
 fiber=value("fiber",100); sodium=value("sodium",100)
 extras={"sugar":sugar,"saturated":saturated,"salt":value("salt",100),"sodium":None if sodium is None else sodium*1000}
 extras={k:v for k,v in extras.items() if v is not None}
 display=name if brand.casefold() in name.casefold() or len(name)+len(brand)+3>120 else name+" · "+brand
 market=sorted(countries & REGIONS)
 return [code,p["code"],display,brand,"ml" if basis=="100ml" else "g",[k,proteins,fat,carbs,fiber],extras,market,sorted({t for t in categories if isinstance(t,str) and 0<len(t)<=200})[:100]],None

def generate(output,local=None):
 import duckdb
 db=duckdb.connect()
 db.execute("SET threads=4")
 if not local:
  db.execute("INSTALL httpfs"); db.execute("LOAD httpfs")
  db.execute("SET http_timeout=120000")
  db.execute("SET http_retries=5")
 src=str(local) if local else SOURCE
 # Project only needed columns and filter before bringing rows into Python.
 query="""SELECT code, product_name, brands, categories_tags, countries_tags, lang,
  nutrition_data_per, product_quantity_unit, nutriments, obsolete, no_nutrition_data,
  data_quality_errors_tags, last_modified_t, popularity_key
  FROM read_parquet(?)
  WHERE (list_has_any(countries_tags, ['en:russia','en:belarus','en:kazakhstan','en:kyrgyzstan','en:armenia','en:uzbekistan']) OR lang='ru')
  ORDER BY (CASE WHEN list_contains(countries_tags,'en:russia') THEN 1 ELSE 0 END) DESC,
  coalesce(popularity_key,0) DESC, coalesce(last_modified_t,0) DESC, code"""
 cursor=db.execute(query,[src]); keys=[x[0] for x in cursor.description]
 rows=[]; seen=set(); skipped=Counter(); scanned=0
 while True:
  batch=cursor.fetchmany(2048)
  if not batch:break
  for record in batch:
   scanned+=1
   row,reason=convert(dict(zip(keys,record)))
   if row is None:skipped[reason]+=1;continue
   if row[0] in seen:skipped["duplicate-gtin"]+=1;continue
   seen.add(row[0]);rows.append(row)
   if len(rows)>=LIMIT:break
  if len(rows)>=LIMIT:break
 if len(rows)<1000:raise ValueError("Too few usable products: "+str(len(rows)))
 pack={"version":1,"source":"Open Food Facts · ODbL","revision":REVISION,"url":SOURCE,"license":"https://opendatacommons.org/licenses/odbl/1-0/","scanned":scanned,"skipped":dict(skipped),"foods":sorted(rows,key=lambda x:x[0])}
 # A taxonomy-only refresh of this pinned dataset must not silently change
 # previously imported GTINs, source values, units or product names.
 if output.exists():
  previous=json.loads(output.read_text(encoding="utf-8"))
  if previous.get("revision")==REVISION and previous.get("foods"):
   old={r[0]:r[:8] for r in previous["foods"]}
   new={r[0]:r[:8] for r in pack["foods"]}
   if old!=new:raise ValueError("Pinned taxonomy refresh changed existing products")
 output.write_text(json.dumps(pack,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
 print(json.dumps({"included":len(rows),"scanned":scanned,"skipped":dict(skipped),"sha256":hashlib.sha256(output.read_bytes()).hexdigest(),"bytes":output.stat().st_size}))
if __name__=="__main__":
 p=argparse.ArgumentParser();p.add_argument("output",type=Path);p.add_argument("--parquet",type=Path);a=p.parse_args();generate(a.output,a.parquet)
