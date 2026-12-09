"""Build an offline retail pack from explicitly approved supplier CSV exports.
Usage: python scripts/import-retail-feed.py feed.csv approval.json output.json
Approval must cover distribution in app/APK and public web build; this tool cannot grant rights.
"""
import argparse,csv,hashlib,json,math,re,unicodedata
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
def norm(s):
 return " ".join(unicodedata.normalize("NFKC",s).casefold().replace("ё","е").split())
def gtin(code):
 if not re.fullmatch(r"(?:[0-9]{8}|[0-9]{12,14})",code) or not any(c!="0" for c in code):return None
 if (10-sum(int(d)*(3 if i%2==0 else 1) for i,d in enumerate(reversed(code[:-1])))%10)%10!=int(code[-1]):return None
 return code.zfill(14)
def number(s,hi):
 try:v=float(s.replace(",","."))
 except (ValueError,AttributeError):raise ValueError("nutrition")
 if not math.isfinite(v) or not 0<=v<=hi:raise ValueError("nutrition")
 return v
def convert(row,source):
 name=row["name"].strip();brand=row["brand"].strip();sku=row["source_id"].strip();url=row["source_url"].strip();basis=row["basis"].strip();market=row["market"].strip()
 if not 1<=len(name)<=120 or len(brand)>100 or not 1<=len(sku)<=120:raise ValueError("identity")
 if basis not in ("100g","100ml") or market not in ("RU","BY","KZ","AM","GE","UZ","AZ","KG","TJ","MD","TM"):raise ValueError("basis-market")
 if urlsplit(url).scheme!="https" or not urlsplit(url).hostname:raise ValueError("source-url")
 barcode=row.get("gtin","").strip();key=gtin(barcode) if barcode else None
 if barcode and key is None:raise ValueError("barcode")
 k,p,f,c=[number(row[x],1000 if x=="kcal" else 100) for x in ("kcal","protein","fat","carbs")]
 if p+f+c>105 or abs(k-(4*p+9*f+4*c))>max(35,k*.35):raise ValueError("nutrition-plausibility")
 identity=source+":"+sku
 return {"id":"retail-"+hashlib.sha256(identity.encode()).hexdigest()[:24],"source":source,"sourceId":sku,"sourceUrl":url,"name":name,"brand":brand,"market":market,"barcode":key,"unit":"g" if basis=="100g" else "ml","k":k,"p":p,"f":f,"c":c,"fib":None}
def build(feed,approval,output):
 rights=json.loads(approval.read_text(encoding="utf-8"))
 if rights.get("offlineDistributionApproved") is not True or rights.get("publicWebDistributionApproved") is not True or not all(isinstance(rights.get(k),str) and rights[k].strip() for k in ("source","license","evidence","approvedBy","date")):raise ValueError("Explicit distribution approval required")
 rows=[];seen={};codes={};rejected=Counter();scanned=0
 with feed.open(encoding="utf-8-sig",newline="") as handle:
  for raw in csv.DictReader(handle):
   scanned+=1
   try:r=convert(raw,rights["source"])
   except (ValueError,KeyError,AttributeError) as exc:rejected[str(exc)]+=1;continue
   if r["id"] in seen or (r["barcode"] and r["barcode"] in codes):
    old=seen.get(r["id"]) or codes[r["barcode"]]
    if any(old[k]!=r[k] for k in ("k","p","f","c","unit")):raise ValueError("Conflicting nutrition for duplicate identity")
    rejected["duplicate"]+=1;continue
   seen[r["id"]]=r
   if r["barcode"]:codes[r["barcode"]]=r
   rows.append(r)
 if not rows:raise ValueError("No usable rows")
 pack={"version":1,"rights":rights,"inputSha256":hashlib.sha256(feed.read_bytes()).hexdigest(),"scanned":scanned,"rejected":dict(rejected),"foods":rows}
 output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(pack,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
 print(json.dumps({"accepted":len(rows),"scanned":scanned,"rejected":dict(rejected)},ensure_ascii=False))
if __name__=="__main__":
 p=argparse.ArgumentParser()
 for name in ("feed","approval","output"):p.add_argument(name,type=Path)
 a=p.parse_args();build(a.feed,a.approval,a.output)
