"""Build a separate ODbL offline catalog from a pinned official OFF Parquet export.
This is a bulk export, not mass API scraping. No user data or network runtime.
"""
import argparse, json, math, re, hashlib, gzip
from collections import Counter
from pathlib import Path

REVISION="268043bd839cfc5a8f8ca318ebbfb7596f196f8d"
SOURCE_BASE="https://huggingface.co/datasets/openfoodfacts/product-database/resolve/"
REGIONS={"en:russia","en:belarus","en:kazakhstan","en:kyrgyzstan","en:armenia","en:uzbekistan"}
EXPANDED_REGIONS=REGIONS | {"en:azerbaijan","en:tajikistan","en:turkmenistan"}
LOCAL_LANGUAGES={"ru","be","kk","ky","hy","uz","az","tg","tk"}
PLACEHOLDERS={"product","продукт","еда","food","unknown","неизвестно","без названия","нет названия","no name","товар","test","тест"}
LIMIT=100000
# GS1 allocation is a discovery signal, not proof of country of sale or manufacture.
REGIONAL_PREFIX=r"^(?:0)?(?:46[0-9]|481|487|470|485|478|476|488|483)[0-9]{10}$"
def gtin(code):
 if not isinstance(code,str) or not re.fullmatch(r"(?:\d{8}|\d{12,14})",code) or set(code)=={"0"}: return None
 if (10-sum(int(d)*(3 if i%2==0 else 1) for i,d in enumerate(reversed(code[:-1])))%10)%10!=int(code[-1]): return None
 # Reject internal/variable-price retailer codes (including EAN-13 20–29).
 if code.zfill(13).startswith(("02","20","21","22","23","24","25","26","27","28","29")): return None
 return code.zfill(14)

def convert(p,expanded=False,prefix_discovery=False,recover=False):
 code=gtin(p.get("code"))
 if not code:return None,"barcode"
 if p.get("obsolete") or p.get("no_nutrition_data") or p.get("data_quality_errors_tags"):return None,"source-quality"
 countries=set(p.get("countries_tags") or [])
 regions=EXPANDED_REGIONS if expanded else REGIONS
 names={x.get("lang"):x.get("text") for x in p.get("product_name") or [] if isinstance(x,dict) and isinstance(x.get("text"),str) and x["text"].strip()}
 localized=any(lang in LOCAL_LANGUAGES for lang in names) or p.get("lang") in LOCAL_LANGUAGES
 # Language is a discovery signal, never evidence of a market. Explicit foreign-only markets are excluded from new expansion.
 prefix_candidate=prefix_discovery and not countries and bool(re.fullmatch(REGIONAL_PREFIX,p["code"]))
 eligible=(bool(countries & regions) or (not countries and (localized or prefix_candidate))) if expanded else (bool(countries & regions) or p.get("lang")=="ru")
 if not eligible:return None,"region"
 local_name=names.get(p.get("lang")) if p.get("lang") in LOCAL_LANGUAGES else None
 name=names.get("ru") or local_name or (next((names[k] for k in sorted(LOCAL_LANGUAGES) if k in names),None) if expanded else None) or names.get("main") or names.get(p.get("lang")) or names.get("en")
 if not name or len(name.strip())>(120 if recover else 105):return None,"name"
 name=name.strip()
 if name.casefold() in PLACEHOLDERS:return None,"name"
 brand=(p.get("brands") or "").strip()[:100]
 if not brand:
  if not expanded or len(name)<4 or not any(c.isalpha() for c in name):return None,"brand"
  categorized=any(isinstance(t,str) and t.startswith("en:") for t in p.get("categories_tags") or [])
  words=re.findall(r"[^\W\d_]+",name,flags=re.UNICODE)
  descriptive=len(name)>=10 and len([w for w in words if len(w)>=3 and w.casefold() not in PLACEHOLDERS])>=2
  if countries & regions:
   if not categorized and not descriptive:return None,"brand"
  else:
   # Recovery only: unknown market, regional GTIN allocation, explicitly local
   # language, a descriptive name and category. Do not invent a market or brand.
   if not (recover and prefix_candidate and localized and categorized and descriptive):return None,"brand"
 # Only as-sold per-100 data with explicit basis; never convert grams to ml.
 basis=p.get("nutrition_data_per")
 volume=str(p.get("product_quantity_unit") or "").lower() in {"ml","cl","dl","l","fl oz"}
 categories=p.get("categories_tags") or []
 # OFF exports normalized 100g nutrients even when the original label is per serving.
 # Accept only unequivocally weight-based solids, and for serving labels verify the normalization.
 # See https://openfoodfacts.github.io/documentation/docs/Product-Opener/dev/explain-nutrition-data/
 if expanded and basis in {None,"","serving"} and not volume and "en:beverages" not in categories:
  weight_unit=str(p.get("product_quantity_unit") or "").lower()
  # A verified gram-based serving establishes mass normalization even if package weight is absent.
  if weight_unit not in {"g","kg","mg"} and not (recover and basis=="serving" and not weight_unit):return None,"basis"
  if basis=="serving":
   serving=re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*(?:g|г)\s*",str(p.get("serving_size") or ""),flags=re.I)
   if not serving:return None,"basis"
   grams=float(serving[1].replace(",","."))
   try:normalized=float(p.get("serving_quantity") or 0)
   except (ValueError,TypeError):return None,"basis"
   if not math.isfinite(grams) or not 0<grams<=3000 or abs(grams-normalized)>0.01:return None,"basis"
   required={"energy-kcal","proteins","fat","carbohydrates"}
   verified=set()
   for n in p.get("nutriments") or []:
    if not isinstance(n,dict) or n.get("name") not in required:continue
    a,b=n.get("100g"),n.get("serving")
    if type(a) not in (int,float) or type(b) not in (int,float) or not math.isfinite(a) or not math.isfinite(b) or abs(a*grams/100-b)>max(.15,abs(b)*.02):return None,"basis"
    verified.add(n["name"])
   if verified!=required:return None,"basis"
  basis="100g"
 if basis not in {"100g","100ml"} or (basis=="100g" and (volume or "en:beverages" in categories)):return None,"basis"
 fields={n["name"]:n.get("100g") for n in p.get("nutriments") or [] if isinstance(n,dict) and isinstance(n.get("name"),str)}
 def value(key,maxval):
  v=fields.get(key)
  return v if type(v) in (float,int) and math.isfinite(v) and 0<=v<=maxval else None
 k=value("energy-kcal",1000); proteins=value("proteins",100); fat=value("fat",100); carbs=value("carbohydrates",100)
 # Only recover kcal from source-reported kJ, never infer missing protein/fat/carbs.
 if recover and k is None and fields.get("energy-kcal") is None and None not in (proteins,fat,carbs):
  kj=value("energy",4184)
  if kj is not None:
   converted=round(kj/4.184,2)
   if abs(converted-(4*proteins+9*fat+4*carbs))<=max(35,converted*.25):k=converted
 if None in [k,proteins,fat,carbs]:return None,"macros"
 if proteins+fat+carbs>105:return None,"mass-balance"
 # Additional guard for recovered brandless products without market evidence.
 if not brand and not (countries & regions):
  if abs(k-(4*proteins+9*fat+4*carbs))>max(35,k*.25):return None,"energy-balance"
 sugar=value("sugars",100); saturated=value("saturated-fat",100)
 if sugar is not None and sugar>carbs+2:return None,"sugar"
 if saturated is not None and saturated>fat+2:return None,"saturated"
 fiber=value("fiber",100); sodium=value("sodium",100)
 extras={"sugar":sugar,"saturated":saturated,"salt":value("salt",100),"sodium":None if sodium is None else sodium*1000}
 extras={k:v for k,v in extras.items() if v is not None}
 display=name if not brand or brand.casefold() in name.casefold() or len(name)+len(brand)+3>120 else name+" · "+brand
 market=sorted(countries & regions)
 return [code,p["code"],display,brand,"ml" if basis=="100ml" else "g",[k,proteins,fat,carbs,fiber],extras,market,sorted({t for t in categories if isinstance(t,str) and 0<len(t)<=200})[:100]],None

def generate(output,local=None,expanded=False,revision=REVISION,prefix_discovery=False,recover=False):
 if not re.fullmatch(r"[0-9a-f]{40}",revision) or (revision!=REVISION and not expanded):
  raise ValueError("A new snapshot requires append-only expansion and a pinned revision")
 import duckdb
 db=duckdb.connect()
 db.execute("SET threads=4")
 if not local:
  db.execute("INSTALL httpfs"); db.execute("LOAD httpfs")
  db.execute("SET http_timeout=120000")
  db.execute("SET http_retries=5")
 source=SOURCE_BASE+revision+"/food.parquet"
 src=str(local) if local else source
 # Project only needed columns and filter before bringing rows into Python.
 query="""SELECT code, product_name, brands, categories_tags, countries_tags, lang,
  nutrition_data_per, product_quantity_unit, serving_size, serving_quantity, nutriments, obsolete, no_nutrition_data,
  data_quality_errors_tags, last_modified_t, popularity_key
  FROM read_parquet(?)
  WHERE (list_has_any(countries_tags, ?) OR {language_filter})
  ORDER BY (CASE WHEN list_contains(countries_tags,'en:russia') THEN 1 ELSE 0 END) DESC,
  coalesce(popularity_key,0) DESC, coalesce(last_modified_t,0) DESC, code"""
 language_filter="(coalesce(len(countries_tags),0)=0 AND (lang IN ('ru','be','kk','ky','hy','uz','az','tg','tk') OR coalesce(len(list_filter(product_name, n -> n.lang IN ('ru','be','kk','ky','hy','uz','az','tg','tk'))),0)>0))" if expanded else "lang='ru'"
 if expanded and prefix_discovery:
  language_filter=f"({language_filter} OR (coalesce(len(countries_tags),0)=0 AND regexp_full_match(code, '{REGIONAL_PREFIX}')))"
 query=query.format(language_filter=language_filter)
 cursor=db.execute(query,[src,sorted(EXPANDED_REGIONS if expanded else REGIONS)]); keys=[x[0] for x in cursor.description]
 rows=[]; seen=set(); skipped=Counter(); recovered=Counter(); scanned=0
 # Append-only expansion: keep old rows byte-for-byte and avoid overlap with shipped USDA shards.
 previous_bytes=output.read_bytes() if output.exists() else None
 previous=json.loads(previous_bytes) if previous_bytes else None
 if expanded:
  if not previous or previous.get("version")!=1 or previous.get("source")!="Open Food Facts · ODbL" or not previous.get("foods"):raise ValueError("Expansion requires existing OFF pack")
  rows=list(previous["foods"]);seen={r[0] for r in rows}
  usda=set()
  for manifest_path in sorted(output.parent.glob("usda-*.json")):
   manifest=json.loads(manifest_path.read_bytes())
   for file in manifest["files"]:
    with gzip.open(output.parent/file["name"],"rt",encoding="utf-8") as fp:usda.update(r[0] for r in json.load(fp))
  if not usda:raise ValueError("Expansion requires existing USDA branded shards")
  if seen & usda:raise ValueError("Existing overlap")
 else:usda=set()
 while len(rows)<LIMIT:
  batch=cursor.fetchmany(2048)
  if not batch:break
  for record in batch:
   scanned+=1
   record=dict(zip(keys,record))
   row,reason=convert(record,expanded,prefix_discovery)
   original_reason=reason
   if row is None and recover:row,reason=convert(record,expanded,prefix_discovery,True)
   if row is None:skipped[reason]+=1;continue
   if row[0] in usda:skipped["usda-overlap"]+=1;continue
   if row[0] in seen:skipped["duplicate-gtin"]+=1;continue
   seen.add(row[0]);rows.append(row)
   if original_reason:recovered[original_reason]+=1
   if len(rows)>=LIMIT:break
 if len(rows)<1000:raise ValueError("Too few usable products: "+str(len(rows)))
 pack={"version":1,"source":"Open Food Facts · ODbL","revision":revision,"url":source,"license":"https://opendatacommons.org/licenses/odbl/1-0/","scanned":scanned,"skipped":dict(skipped),"foods":sorted(rows,key=lambda x:x[0])}
 # A taxonomy-only refresh of this pinned dataset must not silently change
 # previously imported GTINs, source values, units or product names.
 if expanded:
  old_rows={r[0]:r for r in previous["foods"]}
  new_rows={r[0]:r for r in pack["foods"]}
  if any(new_rows.get(key)!=value for key,value in old_rows.items()):raise ValueError("Expansion changed existing products")
  if len(new_rows)<=len(old_rows):
   if prefix_discovery:
    print(json.dumps({"included":len(rows),"added":0,"scanned":scanned,"skipped":dict(skipped),"recovered":dict(recovered)}));return
   raise ValueError("Expansion added no products")
  pack["expansion"]={"baseline":len(previous["foods"]),"added":len(rows)-len(previous["foods"]),"markets":dict(Counter(t for row in rows for t in row[7])),"brand_unknown":sum(not row[3] for row in rows),"market_unconfirmed":sum(not row[7] for row in rows),"new_markets":dict(Counter(t for row in rows if row[0] not in old_rows for t in row[7])),"new_market_unconfirmed":sum(not row[7] for row in rows if row[0] not in old_rows)}
  pack["recovery"]={"enabled":recover,"recovered_new":dict(recovered)}
  pack["previous_pack"]={"revision":previous["revision"],"url":previous["url"],"sha256":hashlib.sha256(previous_bytes).hexdigest()}
 elif previous and previous.get("revision")==revision and previous.get("foods"):
  old={r[0]:r[:8] for r in previous["foods"]}
  new={r[0]:r[:8] for r in pack["foods"]}
  if old!=new:raise ValueError("Pinned taxonomy refresh changed existing products")
 output.write_text(json.dumps(pack,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
 print(json.dumps({"included":len(rows),"scanned":scanned,"skipped":dict(skipped),"sha256":hashlib.sha256(output.read_bytes()).hexdigest(),"bytes":output.stat().st_size}))
if __name__=="__main__":
 p=argparse.ArgumentParser();p.add_argument("output",type=Path);p.add_argument("--parquet",type=Path);p.add_argument("--expand-regional",action="store_true");p.add_argument("--revision",default=REVISION);p.add_argument("--prefix-discovery",action="store_true");p.add_argument("--recover-source-fields",action="store_true");a=p.parse_args();generate(a.output,a.parquet,a.expand_regional,a.revision,a.prefix_discovery,a.recover_source_fields)
