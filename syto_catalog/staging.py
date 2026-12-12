"""Disk-backed staging for independently licensed nutrition exports.

Never modifies the application catalog. One manifest and one source per staging DB.
No network, no guessing missing nutrition, no field-wise merging.
"""
import argparse
import csv
import gzip
import hashlib
import json
import math
import re
import sqlite3
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

MARKETS = {"en:"+x for x in ("russia","belarus","kazakhstan","armenia","uzbekistan","kyrgyzstan","azerbaijan","tajikistan","turkmenistan")}
FIELDS = ("sku","name","brand","basis","sourceUrl","market","kcal","protein","fat","carbs","gtin")
REQUIRED = FIELDS[:-1]

def norm(s):
    return " ".join(unicodedata.normalize("NFKC",s).casefold().replace("ё","е").split())

def canonical_gtin(s):
    if not re.fullmatch(r"[0-9]{8}|[0-9]{12,14}",s) or set(s)=={"0"}:
        raise ValueError("invalid-gtin")
    if (10-sum(int(v)*(3 if i%2==0 else 1) for i,v in enumerate(reversed(s[:-1])))%10)%10!=int(s[-1]):
        raise ValueError("invalid-gtin")
    if s.zfill(14)[1:3] in {"02","20","21","22","23","24","25","26","27","28","29"}:
        raise ValueError("retailer-variable-code")
    return s.zfill(14)

def text(value):
    if value is None:return ""
    if not isinstance(value,str):raise ValueError("identity-must-be-text")
    return value.strip()

def number(value,limit):
    if isinstance(value,bool) or value is None:raise ValueError("missing-nutrient")
    try:v=float(value.replace(",",".") if isinstance(value,str) else value)
    except (TypeError,ValueError,OverflowError):raise ValueError("missing-nutrient")
    if not math.isfinite(v) or not 0<=v<=limit:raise ValueError("nutrient-range")
    return v

def validate(raw,mapping):
    r={k:raw.get(mapping.get(k,k)) for k in FIELDS}
    sku,name,brand,basis,url,market=(text(r[k]) for k in REQUIRED[:6])
    if not sku or len(sku)>250 or not name or not brand or len(brand)>100 or len(name)+len(brand)+3>120:
        raise ValueError("identity")
    if norm(name) in {"продукт","товар","food","unknown","test","тест"}:raise ValueError("placeholder")
    if basis not in {"100g","100ml"}:raise ValueError("basis")
    parsed=urlsplit(url)
    if parsed.scheme!="https" or not parsed.hostname or parsed.username or parsed.password:raise ValueError("source-url")
    if market not in MARKETS:raise ValueError("market")
    k,p,f,c=(number(r[k],1000 if k=="kcal" else 100) for k in REQUIRED[6:])
    if p+f+c>105 or abs(k-(4*p+9*f+4*c))>max(40,k*.2):raise ValueError("nutrition-consistency")
    barcode=text(r["gtin"])
    return dict(zip(FIELDS,(sku,name,brand,basis,url,market,k,p,f,c,canonical_gtin(barcode) if barcode else "")))

def read_rows(path,fmt,delimiter=","):
    opener=gzip.open if path.name.endswith(".gz") else open
    if fmt in {"csv","jsonl"}:
        with opener(path,"rt",encoding="utf-8-sig",newline="") as stream:
            if fmt=="csv":
                yield from csv.DictReader(stream,delimiter=delimiter)
            else:
                for line in stream:
                    if line.strip():yield json.loads(line)
    elif fmt=="json":
        # Never fall back to loading the entire export into memory.
        import ijson
        with opener(path,"rb") as stream:yield from ijson.items(stream,"item",use_float=True)
    elif fmt=="parquet":
        import pyarrow.parquet as pq
        for batch in pq.ParquetFile(path).iter_batches(batch_size=4096):
            yield from batch.to_pylist()
    elif fmt=="xml":
        # Require defusedxml; no unsafe parser fallback.
        from defusedxml.ElementTree import iterparse
        with opener(path,"rb") as stream:
            stack=[]
            for event,el in iterparse(stream,events=("start","end")):
                if event=="start":stack.append(el);continue
                if el.tag=="product":
                    yield {child.tag:child.text for child in el}
                    if len(stack)>1:stack[-2].remove(el)
                    el.clear()
                stack.pop()
    else:raise ValueError("unsupported format")

def load_manifest(path):
    m=json.loads(path.read_text(encoding="utf-8"))
    if m.get("offlineRedistributionAllowed") is not True or not all(isinstance(m.get(k),str) and m[k].strip() for k in ("source","sourceId","license","permissionEvidence")):
        raise ValueError("documented redistribution permission required")
    if not re.fullmatch(r"[a-z0-9-]{1,50}",m["sourceId"]):raise ValueError("sourceId")
    mapping=m.get("fieldMap",{})
    if not isinstance(mapping,dict) or any(k not in FIELDS or not isinstance(v,str) or not v for k,v in mapping.items()):
        raise ValueError("fieldMap")
    return m

def signature(r):
    return json.dumps([norm(r["name"]),norm(r["brand"]),r["basis"],r["kcal"],r["protein"],r["fat"],r["carbs"]],ensure_ascii=False,separators=(",",":"))

def stage(source,manifest,db_path,fmt,delimiter=","):
    m=load_manifest(manifest)
    if db_path.exists():raise FileExistsError(db_path)
    # The database contains the audit trail, not user data or runtime content.
    with db_path.open("xb"):pass
    db=sqlite3.connect(db_path)
    stats=Counter()
    try:
        db.executescript("""
          PRAGMA journal_mode=WAL;
          CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
          CREATE TABLE observations(id INTEGER PRIMARY KEY,sku TEXT NOT NULL,gtin TEXT NOT NULL,signature TEXT NOT NULL, payload TEXT NOT NULL, disposition TEXT NOT NULL);
          CREATE INDEX by_sku ON observations(sku);
          CREATE INDEX by_gtin ON observations(gtin) WHERE gtin<>'';
          CREATE TABLE blocked_sku(sku TEXT PRIMARY KEY);
          CREATE TABLE blocked_gtin(gtin TEXT PRIMARY KEY);
        """)
        db.execute("INSERT INTO metadata VALUES ('manifest',?)",(json.dumps(m,ensure_ascii=False),))
        with source.open("rb") as f:digest=hashlib.file_digest(f,"sha256").hexdigest()
        db.execute("INSERT INTO metadata VALUES ('sha256',?)",(digest,))
        db.execute("INSERT INTO metadata VALUES ('complete','false')")
        db.commit()
        for raw in read_rows(source,fmt,delimiter):
            stats["scanned"]+=1
            try:
                if not isinstance(raw,dict):raise ValueError("row-type")
                r=validate(raw,m.get("fieldMap",{}))
            except (ValueError,TypeError) as e:
                stats["rejected:"+str(e)]+=1
                continue
            sig=signature(r)
            same=db.execute("SELECT gtin,signature FROM observations WHERE sku=? LIMIT 1",(r["sku"],)).fetchone()
            gt=db.execute("SELECT signature FROM observations WHERE gtin=? LIMIT 1",(r["gtin"],)).fetchone() if r["gtin"] else None
            disposition="candidate"
            if same and same!=(r["gtin"],sig):
                disposition="conflict"
                db.execute("INSERT OR IGNORE INTO blocked_sku VALUES (?)",(r["sku"],))
                for code in (row[0] for row in db.execute("SELECT DISTINCT gtin FROM observations WHERE sku=? UNION SELECT ?",(r["sku"],r["gtin"]))):
                    if code:db.execute("INSERT OR IGNORE INTO blocked_gtin VALUES (?)",(code,))
            elif gt and gt[0]!=sig:
                disposition="conflict"
                db.execute("INSERT OR IGNORE INTO blocked_gtin VALUES (?)",(r["gtin"],))
            elif same or gt:disposition="duplicate"
            db.execute("INSERT INTO observations(sku,gtin,signature,payload,disposition) VALUES (?,?,?,?,?)",(r["sku"],r["gtin"],sig,json.dumps(r,ensure_ascii=False),disposition))
            stats[disposition]+=1
            if stats["scanned"]%1000==0:db.commit()
        # Quarantine every barcode linked to a conflicting SKU, including
        # later observations. This avoids an order-dependent escape through
        # another SKU sharing a barcode with a previously blocked record.
        db.execute("""
          INSERT OR IGNORE INTO blocked_gtin
          SELECT DISTINCT o.gtin FROM observations o
          JOIN blocked_sku b ON b.sku=o.sku WHERE o.gtin<>''
        """)
        db.execute("UPDATE metadata SET value='true' WHERE key='complete'")
        db.commit()
        stats["exportable"]=db.execute("SELECT count(*) FROM observations o WHERE "+EXPORT_WHERE).fetchone()[0]
        return dict(stats)
    finally:db.close()

EXPORT_WHERE="o.disposition='candidate' AND NOT EXISTS(SELECT 1 FROM blocked_sku b WHERE b.sku=o.sku) AND NOT EXISTS(SELECT 1 FROM blocked_gtin b WHERE b.gtin=o.gtin)"

def export(db_path,csv_path,manifest_path):
    if not db_path.is_file():raise FileNotFoundError(db_path)
    if csv_path.exists() or manifest_path.exists() or csv_path==manifest_path:raise FileExistsError("output exists or paths conflict")
    db=sqlite3.connect(db_path)
    try:
        meta=dict(db.execute("SELECT key,value FROM metadata"))
        if meta.get("complete")!="true":raise ValueError("incomplete staging run")
        manifest=json.loads(meta["manifest"])
        manifest.pop("fieldMap",None)
        manifest["originalSha256"]=meta["sha256"]
        with csv_path.open("x",encoding="utf-8",newline="") as f:
            writer=csv.DictWriter(f,fieldnames=FIELDS);writer.writeheader()
            for (payload,) in db.execute("SELECT payload FROM observations o WHERE "+EXPORT_WHERE+" ORDER BY id"):
                writer.writerow(json.loads(payload))
        with csv_path.open("rb") as f:manifest["reviewedSha256"]=hashlib.file_digest(f,"sha256").hexdigest()
        with manifest_path.open("x",encoding="utf-8") as f:json.dump(manifest,f,ensure_ascii=False,indent=2)
    finally:db.close()

def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest="action",required=True)
    s=sub.add_parser("stage");s.add_argument("source",type=Path);s.add_argument("manifest",type=Path);s.add_argument("db",type=Path);s.add_argument("--format",choices=["csv","jsonl","json","parquet","xml"],required=True);s.add_argument("--delimiter",default=",")
    e=sub.add_parser("export");e.add_argument("db",type=Path);e.add_argument("csv",type=Path);e.add_argument("manifest",type=Path)
    a=p.parse_args()
    if a.action=="stage":print(json.dumps(stage(a.source,a.manifest,a.db,a.format,a.delimiter),ensure_ascii=False))
    else:export(a.db,a.csv,a.manifest)
if __name__=="__main__":main()
