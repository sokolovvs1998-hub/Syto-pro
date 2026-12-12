import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from syto_catalog import engine as E
from syto_catalog.staging import canonical_gtin


def barcode(n):
    s=str(460000000000+n)
    return s+str((-sum(int(v)*(3 if i%2==0 else 1) for i,v in enumerate(reversed(s))))%10)


def row(**changes):
    return dict(dict(sku='milk',name='Молоко 2,5%',brand='Марка',basis='100ml',sourceUrl='https://example.org/product/milk',market=['en:russia'],kcal=52,protein=3,fat=2.5,carbs=4.5,gtin=barcode(1)),**changes)


class Pipeline(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.db=self.root/'data.sqlite'
    def tearDown(self):self.temp.cleanup()
    def source(self,rows,source='fixture',**options):
        file=self.root/(source+'.jsonl');file.write_text(''.join(E.encode(r)+'\n' for r in rows))
        conf=dict(source='Synthetic fixture',sourceId=source,license='test-only',permissionEvidence='test fixture; never distribute as food',offlineRedistributionAllowed=True,publicWebDistributionAllowed=True,sha256=E.digest(file),input=file.name,format='jsonl',**options)
        path=self.root/(source+'.json');path.write_text(E.encode(conf));return path
    def build(self):
        output=self.root/'out';result=E.publish(self.db,output);E.verify(output)
        self.assertFalse((output/'review.jsonl').exists())
        return result
    def test_gtin_zero_and_equivalent_upc(self):
        for n in range(30):self.assertEqual(canonical_gtin(barcode(n)),barcode(n).zfill(14))
        self.assertEqual(canonical_gtin('012345678905'),canonical_gtin('0012345678905'))
        with self.assertRaises(ValueError):canonical_gtin('0000000000000')
    def test_repeatable_order_independent_and_replay(self):
        a=row();b=row(sku='bread',name='Хлеб',gtin=barcode(2))
        conf=self.source([b,a,a]);r=E.ingest(self.db,conf);first=self.build()
        self.assertTrue(E.ingest(self.db,conf)['replayed']);self.assertEqual(first['accepted'],2)
        self.assertEqual(first['duplicateObservations'],1)
        conf=self.source([a,b,a]);E.ingest(self.db,conf);second=self.build()
        # Package bytes and accepted payloads independent of input order (audit source hash differs).
        old=json.loads((self.root/'out'/('manifest-'+first['version']+'.json')).read_text())
        new=json.loads((self.root/'out'/'manifest.json').read_text())
        self.assertEqual(old['packages'],new['packages'])
    def test_variants_and_units_quarantined_for_same_barcode(self):
        for changes in [dict(name='Молоко 3,2%'),dict(name='Молоко ванильное'),dict(basis='100g'),dict(fat=3.2),dict(package={'unit':'ml','value':900})]:
            conf=self.source([row(),row(sku='other',**changes)]);E.ingest(self.db,conf)
            self.assertEqual(self.build()['accepted'],0)
    def test_differing_market_or_provenance_for_same_identity_requires_review(self):
        for changes in [dict(market=['en:kazakhstan']),dict(sourceUrl='https://example.org/another')]:
            E.ingest(self.db,self.source([row(),row(**changes)]))
            self.assertEqual(self.build()['accepted'],0)
    def test_similar_names_never_dedup_without_identity(self):
        E.ingest(self.db,self.source([row(gtin='',sku='a'),row(gtin='',sku='b')]))
        self.assertEqual(self.build()['accepted'],2)
    def test_conflicting_sku_blocks_all_linked_barcodes(self):
        E.ingest(self.db,self.source([row(),row(gtin=barcode(2),name='Молоко шоколадное'),row(sku='b',gtin=barcode(2))]))
        self.assertEqual(self.build()['accepted'],0)
    def test_invalid_observation_blocks_valid_same_sku(self):
        E.ingest(self.db,self.source([row(),row(kcal=None)]))
        self.assertEqual(self.build()['accepted'],0)
    def test_incomplete_conflicting_card_still_blocks_claimed_barcode(self):
        E.ingest(self.db,self.source([row(),row(sku='second',kcal=None)]))
        self.assertEqual(self.build()['accepted'],0)
    def test_optional_unknowns_not_zero_and_quality_rules(self):
        conf=json.loads(self.source([]).read_text());p=E.validate(row(),conf)[3]
        self.assertIsNone(p['fib']);self.assertIsNone(p['manufacturer']);self.assertIsNone(p['updatedAt'])
        for changes in [dict(kcal=None),dict(kcal=float('inf')),dict(protein=-1),dict(market=[]),dict(extras={'sugar':99}),dict(extras={'saturated':20}),dict(kcal=500),dict(category='wrong'),dict(category='drinks',name='Сыр'),dict(portions=[{'unit':'g','value':30,'label':'Порция'}])]:
            with self.assertRaises(ValueError):E.validate(row(**changes),conf)
    def test_confirmed_metadata_portion_and_micronutrients(self):
        conf=json.loads(self.source([]).read_text())
        item=row(manufacturer='Молочный завод',category='dairy',subcategory='кефир',
            package={'value':900,'unit':'ml'},portions=[{'value':200,'unit':'ml','label':'Стакан'}],
            extras={'calcium':120,'sugar':4.5},updatedAt='2026-12-01T12:00:00Z')
        p=E.validate(item,conf)[3]
        self.assertEqual(p['manufacturer'],'Молочный завод')
        self.assertEqual(p['package'],{'value':900.0,'unit':'ml'})
        self.assertEqual(p['portions'][0]['factor'],200.0)
        self.assertEqual(p['extras']['calcium'],120.0)
        self.assertEqual(p['updatedAt'],'2026-12-01T12:00:00Z')
    def test_rights_and_checksum_fail_closed(self):
        p=self.source([row()]);m=json.loads(p.read_text());m['publicWebDistributionAllowed']=False;p.write_text(E.encode(m))
        with self.assertRaises(ValueError):E.ingest(self.db,p)
        p=self.source([row()]);(self.root/'fixture.jsonl').write_text('{}\n')
        with self.assertRaises(ValueError):E.ingest(self.db,p)
    def test_delta_removal_update_replay_and_wrong_base(self):
        initial=E.ingest(self.db,self.source([row(),row(sku='bread',gtin=barcode(2))]));self.build()
        config=self.source([row(kcal=53),{'sku':'bread','deleted':True}],mode='delta',baseRun=initial['run'])
        E.ingest(self.db,config);self.assertEqual(self.build()['accepted'],1);self.assertTrue(E.ingest(self.db,config)['replayed'])
        with self.assertRaises(ValueError):E.ingest(self.db,self.source([row(kcal=54)],mode='delta',baseRun='wrong'))
        self.assertEqual(self.build()['accepted'],1)
    def test_malformed_input_does_not_change_active_source(self):
        E.ingest(self.db,self.source([row()]));before=self.build()
        p=self.source([row()]);f=self.root/'fixture.jsonl';f.write_text(f.read_text()+'broken\n');m=json.loads(p.read_text());m['sha256']=E.digest(f);p.write_text(E.encode(m))
        with self.assertRaises(ValueError):E.ingest(self.db,p)
        self.assertEqual(self.build()['version'],before['version'])
    def test_version_diff_and_cli_rollback(self):
        E.ingest(self.db,self.source([row()]));first=self.build()
        original=self.root/'first.json';original.write_bytes((self.root/'out'/'manifest.json').read_bytes())
        E.ingest(self.db,self.source([row(),row(sku='bread',gtin=barcode(2))]));second=self.build()
        changes=E.diff(original,self.root/'out'/'manifest.json')
        self.assertEqual((changes['before'],changes['after']),(1,2))
        subprocess.run([sys.executable,'-m','syto_catalog.engine','rollback',str(self.root/'out'),first['version']],check=True,capture_output=True)
        self.assertEqual(E.verify(self.root/'out')['verified'],1)
        self.assertEqual(second['accepted'],2)
    def test_cross_source_conflict_and_integrity(self):
        E.ingest(self.db,self.source([row()]));E.ingest(self.db,self.source([row()],source='second'))
        self.assertEqual(self.build()['accepted'],0)
        E.ingest(self.db,self.source([],source='second'));self.assertEqual(self.build()['accepted'],1)
        m=json.loads((self.root/'out'/'manifest.json').read_text());(self.root/'out'/m['packages'][0]['file']).write_text('[]')
        with self.assertRaises(ValueError):E.verify(self.root/'out')
    def test_shipped_data_and_protected_baseline(self):
        m=json.loads(Path('preview/catalog/regional-v2/manifest.json').read_text())
        self.assertGreater(m['count'],0);E.verify('preview/catalog/regional-v2')
        old={x[0] for x in json.loads(Path('preview/catalog/off-ru.json').read_text())['foods']}
        for package in m['packages']:
            for p in json.loads((Path('preview/catalog/regional-v2')/package['file']).read_text()):
                self.assertNotIn(p['barcode'],old)

if __name__=='__main__':unittest.main()
