"""Versioned regional nutrition pipeline. Standard library, disk-backed, no network.

The original staging reader and GTIN validator are reused. Source approval is a
human rights review recorded in configuration, never granted by this program.
"""
import argparse
from collections import Counter
from datetime import datetime
import hashlib
import json
import re
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit

from .staging import MARKETS, canonical_gtin, norm, number, read_rows, text

SCHEMA = 2
CATEGORIES = {'dairy','meat','fish','bread','groats','dishes','drinks','sport','fruit','veg','nuts','beans','sweets','snacks','condiments','other','unclassified'}
EXTRAS = {'sugar':100,'saturated':100,'salt':100,'sodium':100000,'potassium':100000,'calcium':100000,'magnesium':100000,'iron':100000,'vitC':100000,'vitD':100000,'vitB12':100000,'caffeine':2000}
FIELDS = {'sku','name','brand','manufacturer','basis','sourceUrl','market','kcal','protein','fat','carbs','gtin','fiber','extras','category','subcategory','categoryTags','package','portions','updatedAt','deleted'}


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def connect(path):
    db = sqlite3.connect(path)
    db.executescript('''
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS imports (id TEXT PRIMARY KEY, source TEXT, config TEXT, report TEXT);
        CREATE TABLE IF NOT EXISTS active (source TEXT PRIMARY KEY, run TEXT);
        CREATE TABLE IF NOT EXISTS observations (run TEXT, ordinal INTEGER, sku TEXT, gtin TEXT,
            signature TEXT, payload TEXT, reason TEXT, PRIMARY KEY(run, ordinal));
        CREATE INDEX IF NOT EXISTS obs_run ON observations(run);
        CREATE INDEX IF NOT EXISTS obs_sku ON observations(sku);
        CREATE INDEX IF NOT EXISTS obs_gtin ON observations(gtin) WHERE gtin<>'';
    ''')
    return db


def config(path):
    m = json.loads(Path(path).read_text())
    for key in ('source','sourceId','license','permissionEvidence','sha256','input','format'):
        if not isinstance(m.get(key), str) or not m[key].strip():
            raise ValueError('source configuration: '+key)
    if not re.fullmatch(r'[a-z0-9-]{1,50}', m['sourceId']):
        raise ValueError('sourceId')
    if not re.fullmatch(r'[a-f0-9]{64}', m['sha256']):
        raise ValueError('sha256')
    if m.get('offlineRedistributionAllowed') is not True or m.get('publicWebDistributionAllowed') is not True:
        raise ValueError('documented offline and web redistribution required')
    mapping = m.get('fieldMap', {})
    if not isinstance(mapping, dict) or any(k not in FIELDS or not isinstance(v,str) for k,v in mapping.items()):
        raise ValueError('fieldMap')
    if m.get('mode','snapshot') not in ('snapshot','delta'):
        raise ValueError('mode')
    return m


def timestamp(value):
    if value is None or value == '': return None
    value = text(value)
    try: datetime.fromisoformat(value.replace('Z','+00:00'))
    except ValueError: raise ValueError('updatedAt')
    return value


def quantity(raw):
    if not isinstance(raw, dict) or raw.get('unit') not in ('g','ml'):
        raise ValueError('quantity-unit')
    value = number(raw.get('value'), 100000)
    if value <= 0: raise ValueError('quantity-value')
    return {'value':value, 'unit':raw['unit']}


def validate(raw, m):
    if not isinstance(raw, dict): raise ValueError('row-type')
    r = {k:raw.get(m.get('fieldMap',{}).get(k,k)) for k in FIELDS}
    sku, name, brand = (text(r[k]) for k in ('sku','name','brand'))
    if not sku or len(sku)>250 or not name or len(name)>120 or len(brand)>100:
        raise ValueError('identity')
    if norm(name) in {'продукт','товар','food','unknown','test','тест'}: raise ValueError('placeholder')
    basis = r['basis']
    if basis not in ('100g','100ml'): raise ValueError('basis')
    url = text(r['sourceUrl']); parsed = urlsplit(url)
    if parsed.scheme!='https' or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError('source-url')
    market = r['market']
    if isinstance(market,str): market = [market]
    if not isinstance(market,list) or not market or any(x not in MARKETS for x in market):
        raise ValueError('unconfirmed-market')
    k,p,f,c = (number(r[x],1000 if x=='kcal' else 100) for x in ('kcal','protein','fat','carbs'))
    # Per-volume density is unknown: do not assert that 100 ml weighs 100 g.
    if basis=='100g' and p+f+c>100.5: raise ValueError('mass-balance')
    fib = number(r['fiber'],100) if r['fiber'] is not None else None
    expected = 4*p+9*f+4*c + 2*(fib or 0)
    if abs(k-expected)>max(25,k*.2): raise ValueError('energy-consistency')
    extra = r['extras'] or {}
    if not isinstance(extra,dict) or any(x not in EXTRAS for x in extra): raise ValueError('extra-nutrients')
    extra = {x:number(v,EXTRAS[x]) for x,v in extra.items() if v is not None}
    if extra.get('sugar',0)>c+1: raise ValueError('sugar-carbs')
    if extra.get('saturated',0)>f+1: raise ValueError('saturated-fat')
    code = canonical_gtin(text(r['gtin'])) if r['gtin'] else ''
    category = r['category'] or 'unclassified'
    if category not in CATEGORIES: raise ValueError('category')
    tags = r['categoryTags'] or []
    if not isinstance(tags,list) or len(tags)>100 or any(not isinstance(x,str) or len(x)>200 for x in tags):
        raise ValueError('category-tags')
    # Only unequivocal contradictions; do not infer categories from brand names.
    if category=='drinks' and re.match(r'^(?:сыр|творог|колбаса|хлеб)(?:\s|$)',norm(name)):
        raise ValueError('category-conflict')
    producer = text(r['manufacturer']) or None
    if producer and len(producer)>250: raise ValueError('manufacturer')
    subcategory = text(r['subcategory']) or None
    if subcategory and len(subcategory)>200: raise ValueError('subcategory')
    package = quantity(r['package']) if r['package'] is not None else None
    portions=[]
    for item in r['portions'] or []:
        amount=quantity(item)
        # No implicit density conversion for portions or packages.
        if amount['unit']!=basis[3:]: raise ValueError('portion-basis')
        label=text(item.get('label'))
        if not label or len(label)>70: raise ValueError('portion-label')
        if not 1<=amount['value']<=5000: raise ValueError('portion-amount')
        portions.append(dict(id='source-'+str(len(portions)),factor=amount['value'],label=label,origin=m['source'][:40]))
    if len(portions)>8: raise ValueError('portions')
    ident = ('off-'+code) if m['sourceId']=='off' and code else 'ru-fact-'+m['sourceId']+'-'+hashlib.sha256(sku.encode()).hexdigest()[:24]
    product=dict(id=ident,source=m['source'],sourceId=sku,sourceKey=m['sourceId'],sourceUrl=url,
        license=m['license'],permissionEvidence=m['permissionEvidence'],name=name,brand=brand,
        manufacturer=producer,market=sorted(set(market)),unit=basis[3:],k=k,p=p,f=f,c=c,fib=fib,
        extras=extra,category23=category,subcategory=subcategory,categoryTags=sorted(set(tags)),
        package=package,portions=portions,updatedAt=timestamp(r['updatedAt']),
        snapshotRevision=m.get('snapshotRevision'),barcode=code or None)
    # Full identity: flavour, fat percentage, unit, nutrition, portions and package.
    sig = encode({x:product[x] for x in ('name','brand','manufacturer','market','unit','k','p','f','c','fib','extras','package','portions','category23','subcategory','categoryTags','sourceUrl','updatedAt')})
    return sku,code,sig,product


def ingest(db_path, config_path):
    m = config(config_path)
    src = Path(config_path).parent / m['input']
    if digest(src)!=m['sha256']: raise ValueError('source checksum mismatch')
    # Include previous source version for deltas. Identical replay is a no-op.
    db = connect(db_path)
    try:
        fingerprint = hashlib.sha256((encode(m)+digest(__file__)+digest(Path(__file__).with_name('staging.py'))).encode()).hexdigest()
        old = db.execute('SELECT report FROM imports WHERE id=?',(fingerprint,)).fetchone()
        if old: return {**json.loads(old[0]),'replayed':True}
        stats=Counter(); previous=db.execute('SELECT run FROM active WHERE source=?',(m['sourceId'],)).fetchone()
        with db:
            if m.get('mode')=='delta':
                if not previous or m.get('baseRun')!=previous[0]: raise ValueError('delta baseRun mismatch')
                db.execute('INSERT INTO observations SELECT ?,ordinal,sku,gtin,signature,payload,reason FROM observations WHERE run=?',(fingerprint,previous[0]))
            ordinal=db.execute('SELECT coalesce(max(ordinal),0) FROM observations WHERE run=?',(fingerprint,)).fetchone()[0]
            db.execute('CREATE TEMP TABLE incoming(sku TEXT PRIMARY KEY)')
            for raw in read_rows(src,m['format'],m.get('delimiter',',')):
                stats['scanned']+=1; ordinal+=1
                sku_raw=raw.get(m.get('fieldMap',{}).get('sku','sku')) if isinstance(raw,dict) else None
                sku=sku_raw.strip() if isinstance(sku_raw,str) else ''
                if m.get('mode')=='delta' and sku and not db.execute('SELECT 1 FROM incoming WHERE sku=?',(sku,)).fetchone():
                    db.execute('DELETE FROM observations WHERE run=? AND sku=?',(fingerprint,sku))
                    db.execute('INSERT INTO incoming VALUES (?)',(sku,))
                if isinstance(raw,dict) and raw.get(m.get('fieldMap',{}).get('deleted','deleted')) is True:
                    if m.get('mode')!='delta' or not sku: raise ValueError('invalid tombstone')
                    stats['deleted']+=1; continue
                try:
                    sku,gtin,sig,product=validate(raw,m); reason=''; payload=encode(product)
                except (ValueError,TypeError,AttributeError) as exc:
                    reason=str(exc); gtin=''; sig=''; payload=encode(raw); stats['rejected:'+reason]+=1
                    if isinstance(raw,dict):
                        try:gtin=canonical_gtin(text(raw.get(m.get('fieldMap',{}).get('gtin','gtin'))))
                        except (ValueError,TypeError):pass
                db.execute('INSERT INTO observations VALUES (?,?,?,?,?,?,?)',(fingerprint,ordinal,sku,gtin,sig,payload,reason))
            report={**dict(stats),'run':fingerprint,'source':m['sourceId']}
            db.execute('INSERT INTO imports VALUES (?,?,?,?)',(fingerprint,m['sourceId'],encode(m),encode(report)))
            db.execute('INSERT OR REPLACE INTO active VALUES (?,?)',(m['sourceId'],fingerprint))
        return report
    finally: db.close()


def prepare(db):
    db.executescript('''
        DROP TABLE IF EXISTS temp.current;
        CREATE TEMP TABLE current AS SELECT o.*, a.source FROM observations o JOIN active a ON a.run=o.run;
        CREATE INDEX current_sku ON current(source,sku);
        CREATE INDEX current_gtin ON current(gtin);
        DROP TABLE IF EXISTS temp.block_sku;
        CREATE TEMP TABLE block_sku AS SELECT source,sku FROM current WHERE sku<>''
            GROUP BY source,sku HAVING count(DISTINCT signature)>1 OR max(reason<>'');
        DROP TABLE IF EXISTS temp.block_code;
        CREATE TEMP TABLE block_code AS SELECT gtin FROM current WHERE gtin<>'' GROUP BY gtin
            HAVING count(DISTINCT signature)>1 OR count(DISTINCT source)>1 OR max(reason<>'');
        INSERT INTO block_code SELECT DISTINCT c.gtin FROM current c JOIN block_sku b
            ON c.source=b.source AND c.sku=b.sku WHERE c.gtin<>'';
        DROP TABLE IF EXISTS temp.accepted;
        CREATE TEMP TABLE accepted AS SELECT min(payload) payload, source,sku,gtin FROM current c
            WHERE reason='' AND NOT EXISTS(SELECT 1 FROM block_sku b WHERE b.source=c.source AND b.sku=c.sku)
            AND NOT EXISTS(SELECT 1 FROM block_code b WHERE b.gtin=c.gtin)
            GROUP BY source,CASE WHEN gtin<>'' THEN gtin ELSE sku END;
    ''')


def publish(db_path, output, baseline=None, review=None):
    """Write content-addressed bounded packages, then atomically switch manifest."""
    output=Path(output); output.mkdir(parents=True,exist_ok=True)
    db=connect(db_path)
    try:
        prepare(db)
        # Existing application cards stay authoritative. Never silently replace them.
        baseline_codes=set()
        if baseline:
            baseline_codes={r[0] for r in json.loads(Path(baseline).read_text())['foods']}
        stats=Counter(accepted=0,russia=0,cisExcludingRussia=0,russiaCisOverlap=0); markets=Counter(); sources=Counter()
        # Disk partitioning keeps each JSON package bounded, independent of total size.
        db.execute('CREATE TEMP TABLE exported(bucket TEXT,id TEXT PRIMARY KEY,payload TEXT)')
        db.execute('CREATE TEMP TABLE baseline_review(payload TEXT)')
        for (payload,) in db.execute('SELECT payload FROM accepted ORDER BY payload'):
            p=json.loads(payload)
            if p['barcode'] in baseline_codes:
                stats['existingBarcode']+=1
                db.execute('INSERT INTO baseline_review VALUES (?)',(payload,));continue
            bucket=hashlib.sha256(p['id'].encode()).hexdigest()[:1]
            db.execute('INSERT INTO exported VALUES (?,?,?)',(bucket,p['id'],payload))
            stats['accepted']+=1; sources[p['sourceKey']]+=1;markets.update(p['market'])
            if 'en:russia' in p['market']: stats['russia']+=1
            if any(x!='en:russia' for x in p['market']): stats['cisExcludingRussia']+=1
            if 'en:russia' in p['market'] and any(x!='en:russia' for x in p['market']): stats['russiaCisOverlap']+=1
        for reason,count in db.execute("SELECT reason,count(*) FROM current WHERE reason<>'' GROUP BY reason"):
            stats['rejected:'+reason]=count
        stats['conflictingObservations']=db.execute("SELECT count(*) FROM current c WHERE reason='' AND (EXISTS(SELECT 1 FROM block_sku b WHERE b.source=c.source AND b.sku=c.sku) OR EXISTS(SELECT 1 FROM block_code b WHERE b.gtin=c.gtin))").fetchone()[0]
        stats['duplicateObservations']=db.execute("SELECT count(*) FROM current WHERE reason=''").fetchone()[0]-db.execute('SELECT count(*) FROM accepted').fetchone()[0]-stats['conflictingObservations']
        review_path=Path(review) if review else Path(str(db_path)+'.review.jsonl')
        review_path.parent.mkdir(parents=True,exist_ok=True)
        with review_path.open('w') as f:
            for source,sku,reason,payload in db.execute("SELECT source,sku,CASE WHEN reason<>'' THEN reason ELSE 'identity-conflict' END,payload FROM current c WHERE reason<>'' OR EXISTS(SELECT 1 FROM block_sku b WHERE b.source=c.source AND b.sku=c.sku) OR EXISTS(SELECT 1 FROM block_code b WHERE b.gtin=c.gtin) ORDER BY source,sku,payload"):
                f.write(encode(dict(source=source,sku=sku,reason=reason,record=json.loads(payload)))+'\n')
            for (payload,) in db.execute('SELECT payload FROM baseline_review ORDER BY payload'):
                row=json.loads(payload)
                f.write(encode(dict(source=row['sourceKey'],sku=row['sourceId'],reason='baseline-identity-retained',record=row))+'\n')
        db.execute('CREATE INDEX exported_bucket ON exported(bucket,id)')
        packages=[]
        for (bucket,) in db.execute('SELECT DISTINCT bucket FROM exported ORDER BY bucket'):
            cursor=db.execute('SELECT payload FROM exported WHERE bucket=? ORDER BY id',(bucket,)); part=0
            while True:
                chunk=cursor.fetchmany(1000)
                if not chunk:break
                data=('['+','.join(x[0] for x in chunk)+']\n').encode(); sha=hashlib.sha256(data).hexdigest()
                filename='pack-'+sha+'.json'
                if not (output/filename).exists(): (output/filename).write_bytes(data)
                packages.append(dict(key=bucket+'-'+str(part),file=filename,sha256=sha,count=len(chunk),bytes=len(data)));part+=1
        source_meta=[json.loads(x[0]) for x in db.execute('SELECT i.config FROM imports i JOIN active a ON i.id=a.run ORDER BY a.source')]
        body=dict(schema=SCHEMA,count=stats['accepted'],packages=packages,sources=source_meta,statistics=dict(stats),markets=dict(sorted(markets.items())),sourceCounts=dict(sources))
        version=hashlib.sha256(encode(body).encode()).hexdigest()
        manifest={**body,'version':version}
        data=encode(manifest)+'\n'
        (output/('manifest-'+version+'.json')).write_text(data)
        tmp=output/'manifest.tmp';tmp.write_text(data);tmp.replace(output/'manifest.json')
        return {**dict(stats),'version':version,'markets':dict(markets),'sources':dict(sources)}
    finally:db.close()


def diff(old,new):
    a=json.loads(Path(old).read_text());b=json.loads(Path(new).read_text())
    ap={p['key']:p for p in a['packages']};bp={p['key']:p for p in b['packages']}
    return dict(fromVersion=a['version'],toVersion=b['version'],before=a['count'],after=b['count'],
        changed=[bp[k] for k in sorted(bp) if k not in ap or ap[k]['sha256']!=bp[k]['sha256']],
        removed=[k for k in sorted(ap) if k not in bp],unchanged=sum(k in ap and ap[k]['sha256']==v['sha256'] for k,v in bp.items()))


def verify(directory, manifest_name='manifest.json'):
    m=json.loads((Path(directory)/manifest_name).read_text());body={k:v for k,v in m.items() if k!='version'}
    if hashlib.sha256(encode(body).encode()).hexdigest()!=m['version']:raise ValueError('manifest checksum')
    count=0;ids=set();codes=set()
    for p in m['packages']:
        if not re.fullmatch(r'pack-[a-f0-9]{64}\.json',p['file']):raise ValueError('package path')
        file=Path(directory)/p['file']
        if digest(file)!=p['sha256'] or file.stat().st_size!=p['bytes']:raise ValueError('package checksum')
        rows=json.loads(file.read_text())
        if len(rows)!=p['count'] or len(rows)>1000:raise ValueError('package count')
        for r in rows:
            if r['id'] in ids or (r['barcode'] and r['barcode'] in codes):raise ValueError('duplicate identity')
            ids.add(r['id']);codes.add(r['barcode'])
        count+=len(rows)
    if count!=m['count']:raise ValueError('catalog count')
    return dict(version=m['version'],verified=count)


def main():
    parser=argparse.ArgumentParser(); sub=parser.add_subparsers(dest='command',required=True)
    i=sub.add_parser('import');i.add_argument('db');i.add_argument('config')
    b=sub.add_parser('build');b.add_argument('db');b.add_argument('output');b.add_argument('--baseline');b.add_argument('--review')
    d=sub.add_parser('diff');d.add_argument('old');d.add_argument('new')
    v=sub.add_parser('verify');v.add_argument('directory')
    r=sub.add_parser('rollback');r.add_argument('directory');r.add_argument('version')
    args=parser.parse_args()
    if args.command=='import':result=ingest(args.db,args.config)
    elif args.command=='build':result=publish(args.db,args.output,args.baseline,args.review)
    elif args.command=='diff':result=diff(args.old,args.new)
    elif args.command=='verify':result=verify(args.directory)
    else:
        if not re.fullmatch('[a-f0-9]{64}',args.version):raise ValueError('version')
        root=Path(args.directory);candidate=root/('manifest-'+args.version+'.json')
        result=verify(root,candidate.name)
        if result['version']!=args.version:raise ValueError('version mismatch')
        (root/'manifest.tmp').write_bytes(candidate.read_bytes())
        (root/'manifest.tmp').replace(root/'manifest.json');result={'active':args.version}
    print(encode(result))

if __name__=='__main__':main()
