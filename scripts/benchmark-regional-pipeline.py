"""Synthetic source-capacity check in a temporary directory, never a shipped pack."""
import argparse
from pathlib import Path
import hashlib
import json
import sys
import tempfile
from time import perf_counter

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from syto_catalog.engine import ingest, publish, verify, encode, digest


def gtin(n):
    digits=str(460000000000+n)
    check=(-sum(int(v)*(3 if i%2==0 else 1) for i,v in enumerate(reversed(digits))))%10
    return digits+str(check)


def run(count):
    with tempfile.TemporaryDirectory(prefix='syto-capacity-') as temp:
        base=Path(temp);feed=base/'products.jsonl';t=perf_counter()
        with feed.open('w') as f:
            for n in range(count):
                r=dict(sku='synthetic-'+str(n),gtin=gtin(n),name='Синтетический продукт '+str(n),brand='Тест',basis='100g',sourceUrl='https://example.org/test/'+str(n),market=['en:russia'],kcal=52,protein=3,fat=2.5,carbs=4.5)
                f.write(encode(r)+'\n')
        generated=perf_counter()-t
        m=dict(source='Synthetic capacity benchmark',sourceId='benchmark',license='test-only',permissionEvidence='Synthetic fixture; no actual food data',offlineRedistributionAllowed=True,publicWebDistributionAllowed=True,sha256=digest(feed),input=feed.name,format='jsonl')
        config=base/'source.json';config.write_text(encode(m))
        t=perf_counter();imported=ingest(base/'engine.sqlite',config);import_time=perf_counter()-t
        t=perf_counter();result=publish(base/'engine.sqlite',base/'pack',review=base/'review.jsonl');build_time=perf_counter()-t
        t=perf_counter();verified=verify(base/'pack');verify_time=perf_counter()-t
        return dict(synthetic=True,count=count,generatedSeconds=round(generated,3),importSeconds=round(import_time,3),buildSeconds=round(build_time,3),verifySeconds=round(verify_time,3),sourceBytes=feed.stat().st_size,packages=len(list((base/'pack').glob('pack-*.json'))),accepted=result['accepted'],verified=verified['verified'],rejected={k:v for k,v in imported.items() if k.startswith('rejected:')})


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--count',type=int,default=300000);parser.add_argument('--output',type=Path)
    a=parser.parse_args();result=run(a.count);print(json.dumps(result,ensure_ascii=False))
    if a.output:a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
