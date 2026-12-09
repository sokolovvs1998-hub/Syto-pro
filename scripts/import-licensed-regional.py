"""Import a licensed Russian/CIS nutrition export; no network or scraping."""
import argparse,csv,json,math,re,hashlib,unicodedata
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter

def norm(s):
 return " ".join(unicodedata.normalize("NFKC",s).casefold().replace("ё","е").split())
def gtin(s):
 if not re.fullmatch(r"\d{8}|\d{12,14}",s) or set(s)=={"0"}:return None
 if (10-sum(int(v)*(3 if i%2==0 else 1) for i,v in enumerate(reversed(s[:-1])))%10)!=int(s[-1]):return None
 if s.zfill(14)[1:3] in {"02","20","21","22","23","24","25","26","27","28","29"}:return None
 return s.zfill(14)
def num(s,limit):
 v=float(s.replace(",","."))
 if not math.isfinite(v) or not 0<=v<=limit:raise ValueError("range")
 return v
def key(row):
 return (norm(row["brand"]),norm(row["name"]),row["unit"],row["k"],row["p"],row["f"],row["c"])
def run(source,manifest,output,off):
 meta=json.loads(manifest.read_text(encoding="utf-8"))
 if meta.get("offlineRedistributionAllowed") is not True or not all(isinstance(meta.get(k),str) and meta[k].strip() for k in ("source","license","permissionEvidence","sourceId")):raise ValueError("Explicit offline redistribution permission required")
 if not re.fullmatch(r"[a-z0-9-]{1,50}",meta["sourceId"]):raise ValueError("Invalid source ID")
 with source.open("rb") as raw: digest=hashlib.file_digest(raw,"sha256").hexdigest()
 if meta.get("reviewedSha256") is not None and meta["reviewedSha256"]!=digest:raise ValueError("Reviewed CSV checksum mismatch")
 pack=json.loads(output.read_text(encoding="utf-8"))
 baseline=len(pack["entries"])
 ids={r["id"] for r in pack["entries"]};keys={key(r) for r in pack["entries"] if not r.get("gtin")}
 codes={r[0] for r in json.loads(off.read_text(encoding="utf-8"))["foods"]}
 codes.update(r["gtin"] for r in pack["entries"] if r.get("gtin"))
 skipped=Counter()
 with source.open(encoding="utf-8-sig",newline="") as f:
  for r in csv.DictReader(f):
   try:
    sku=r["sku"].strip();name=r["name"].strip();brand=r["brand"].strip();basis=r["basis"].strip()
    url=r["sourceUrl"].strip();u=urlsplit(url)
    if not sku or not name or not brand or len(brand)>100 or len(name)+len(brand)+3>120 or basis not in ("100g","100ml") or u.scheme!="https" or not u.hostname or u.username or u.password:raise ValueError("identity/basis")
    if not re.fullmatch(r"en:(russia|belarus|kazakhstan|armenia|uzbekistan|kyrgyzstan|azerbaijan|tajikistan|turkmenistan)",r["market"]):raise ValueError("market")
    k,p,fa,c=(num(r[field],1000 if field=="kcal" else 100) for field in ("kcal","protein","fat","carbs"))
    if p+fa+c>105 or abs(k-(4*p+9*fa+4*c))>max(40,k*.2):raise ValueError("nutrition consistency")
    code=r.get("gtin","").strip();canonical=gtin(code) if code else None
    if code and not canonical:raise ValueError("invalid GTIN")
    ident="ru-fact-"+meta["sourceId"]+"-"+hashlib.sha256(sku.encode()).hexdigest()[:24]
    row={"id":ident,"brand":brand,"name":name,"category23":"unclassified","unit":"g" if basis=="100g" else "ml","k":k,"p":p,"f":fa,"c":c,"fib":None,"sourceUrl":url,"sourceKind":"licensed","sourceSku":sku,"market":[r["market"]],"license":meta["license"],"permissionEvidence":meta["permissionEvidence"]}
    if canonical:row["gtin"]=canonical
    if ident in ids or (not canonical and key(row) in keys) or canonical in codes:skipped["duplicate-or-conflict"]+=1;continue
    pack["entries"].append(row);ids.add(ident)
    if not canonical:keys.add(key(row))
    if canonical:codes.add(canonical)
   except (KeyError,ValueError,TypeError,AttributeError) as e:skipped["invalid:"+str(e)]+=1
 if len(pack["entries"])>300000:raise ValueError("Pack limit exceeded")
 pack.setdefault("imports",[]).append({"source":meta["source"],"license":meta["license"],"permissionEvidence":meta["permissionEvidence"],"sha256":digest,"originalSha256":meta.get("originalSha256",digest),"added":len(pack["entries"])-baseline,"skipped":dict(skipped)})
 temp=output.with_suffix(".tmp");temp.write_text(json.dumps(pack,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");temp.replace(output)
 return pack["imports"][-1]
if __name__=="__main__":
 a=argparse.ArgumentParser();a.add_argument("csv",type=Path);a.add_argument("manifest",type=Path);a.add_argument("--output",type=Path,default=Path("preview/catalog/ru-product-facts.json"));a.add_argument("--off",type=Path,default=Path("preview/catalog/off-ru.json"));v=a.parse_args();print(json.dumps(run(v.csv,v.manifest,v.output,v.off),ensure_ascii=False))
