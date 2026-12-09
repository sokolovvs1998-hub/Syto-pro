"""Synthetic data only: test the complete offline staging-to-runtime pipeline."""
import csv,gzip,hashlib,importlib.util,json,tempfile,unittest
from pathlib import Path
from syto_catalog.staging import stage,export,canonical_gtin,FIELDS

spec=importlib.util.spec_from_file_location("runtime_import",Path(__file__).resolve().parents[1]/"scripts/import-licensed-regional.py")
runtime=importlib.util.module_from_spec(spec);spec.loader.exec_module(runtime)

def code_for(prefix):
    for digit in range(10):
        code=prefix+str(digit)
        try:
            canonical_gtin(code)
            return code
        except ValueError:pass
    raise AssertionError("invalid synthetic prefix")

class EndToEnd(unittest.TestCase):
    def test_gzip_csv_to_runtime_preserves_variants_and_existing_data(self):
        with tempfile.TemporaryDirectory() as directory:
            p=Path(directory)
            codes=[code_for("46070100000"+str(i)) for i in range(1,5)]
            src=p/"source.csv.gz";rights=p/"rights.json";reviewed=p/"reviewed.csv";manifest=p/"reviewed.json";db=p/"staging.db";target=p/"runtime.json";off=p/"off.json"
            row=dict(zip(FIELDS,["1","Молоко 3,2%","Тест","100g","https://example.org/product","en:russia",60,3,3.2,4.7,codes[0]]))
            rows=[row,{**row,"sku":"2","gtin":codes[1]},{**row,"sku":"3","gtin":codes[2]},{**row,"sku":"4","gtin":codes[2],"fat":4},{**row,"sku":"5","gtin":codes[3],"basis":"serving"}]
            with gzip.open(src,"wt",encoding="utf8",newline="") as f:
                writer=csv.DictWriter(f,fieldnames=FIELDS);writer.writeheader();writer.writerows(rows)
            rights.write_text(json.dumps({"source":"synthetic test","sourceId":"fixture","license":"test only","permissionEvidence":"fixture only","offlineRedistributionAllowed":True}),encoding="utf8")
            original={"id":"existing","name":"Existing","brand":"Test","unit":"g","k":60,"p":3,"f":3.2,"c":4.7}
            target.write_text(json.dumps({"version":1,"entries":[original]}),encoding="utf8");off.write_text('{"foods":[]}',encoding="utf8")
            stats=stage(src,rights,db,"csv")
            self.assertEqual(stats["exportable"],2)
            export(db,reviewed,manifest)
            m=json.loads(manifest.read_text())
            self.assertEqual(m["originalSha256"],hashlib.sha256(src.read_bytes()).hexdigest())
            self.assertEqual(m["reviewedSha256"],hashlib.sha256(reviewed.read_bytes()).hexdigest())
            self.assertEqual(runtime.run(reviewed,manifest,target,off)["added"],2)
            pack=json.loads(target.read_text())
            self.assertEqual(pack["entries"][0],original)
            self.assertEqual({r["gtin"] for r in pack["entries"][1:]},{canonical_gtin(c) for c in codes[:2]})
            self.assertEqual(runtime.run(reviewed,manifest,target,off)["added"],0)
            before=target.read_bytes()
            with reviewed.open("a") as f:f.write("\n")
            with self.assertRaisesRegex(ValueError,"checksum"):runtime.run(reviewed,manifest,target,off)
            self.assertEqual(target.read_bytes(),before)

if __name__=="__main__":unittest.main()
