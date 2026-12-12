"""Reproduce committed regional packages from rights-reviewed local inputs."""
import argparse
import json
from pathlib import Path
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from syto_catalog.engine import ingest, publish, verify

p=argparse.ArgumentParser()
p.add_argument('--source',action='append',type=Path)
p.add_argument('--output',type=Path,default=ROOT/'preview/catalog/regional-v2')
p.add_argument('--review',type=Path,default=ROOT/'syto_catalog/reports/review.jsonl')
a=p.parse_args()
with tempfile.TemporaryDirectory(prefix='syto-regional-') as temp:
    db=Path(temp)/'catalog.sqlite'
    imports=[ingest(db,source) for source in (a.source or [ROOT/'syto_catalog/sources/off.json'])]
    result=publish(db,a.output,ROOT/'preview/catalog/off-ru.json',a.review)
    integrity=verify(a.output)
print(json.dumps({'imports':imports,'result':result,'integrity':integrity},ensure_ascii=False,indent=2))
