import csv,json,tempfile,unittest
from pathlib import Path
from syto_catalog.staging import stage,export,canonical_gtin,norm,FIELDS

class StagingTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.p=Path(self.tmp.name);self.src=self.p/"data.jsonl";self.meta=self.p/"manifest.json"
        self.meta.write_text(json.dumps({"source":"synthetic fixture","sourceId":"fixture","license":"test-only","permissionEvidence":"synthetic test only","offlineRedistributionAllowed":True}),encoding="utf8")
        self.code=next("460701000001"+str(i) for i in range(10) if self.valid("460701000001"+str(i)))
        self.row=dict(zip(FIELDS,["1","Молоко 3,2%","Тест","100g","https://example.org/product","en:russia",60,3,3.2,4.7,self.code]))
    def valid(self,code):
        try:canonical_gtin(code);return True
        except ValueError:return False
    def run_rows(self,rows):
        self.src.write_text("\n".join(json.dumps(r,ensure_ascii=False) for r in rows),encoding="utf8")
        return stage(self.src,self.meta,self.p/"stage.db","jsonl")
    def test_conflicts_quarantined_and_distinct_variants_retained(self):
        r=self.row
        result=self.run_rows([r,{**r,"sku":"2"},{**r,"sku":"3","fat":4},{**r,"sku":"4","gtin":"","name":"Молоко 3,2%"},{**r,"sku":"5","gtin":"","name":"Молоко 32%"},{**r,"sku":"6","gtin":"","basis":"serving"},{**r,"sku":"7","gtin":"","protein":None}])
        self.assertEqual(result["exportable"],2)
        self.assertEqual(result["duplicate"],1)
        self.assertEqual(result["conflict"],1)
        export(self.p/"stage.db",self.p/"out.csv",self.p/"out.json")
        with (self.p/"out.csv").open(encoding="utf8") as f:rows=list(csv.DictReader(f))
        self.assertEqual({r["sku"] for r in rows},{"4","5"})
        self.assertNotEqual(norm("Молоко 3,2%"),norm("Молоко 32%"))
    def test_invalid_barcode_and_missing_permission(self):
        self.assertFalse(self.valid("4601234567890"))
        m=json.loads(self.meta.read_text());m["offlineRedistributionAllowed"]=False
        self.meta.write_text(json.dumps(m))
        with self.assertRaises(ValueError):self.run_rows([self.row])
    def test_repeat_sku_conflict(self):
        result=self.run_rows([self.row,{**self.row,"name":"Другая позиция"}])
        self.assertEqual(result["exportable"],0)
    def test_every_barcode_of_conflicting_sku_is_quarantined(self):
        first=self.row
        second=next("460701000002"+str(i) for i in range(10) if self.valid("460701000002"+str(i)))
        third=next("460701000003"+str(i) for i in range(10) if self.valid("460701000003"+str(i)))
        rows=[first,{**first,"sku":"alias1"},{**first,"gtin":second},
              {**first,"sku":"alias2","gtin":second},{**first,"gtin":third},
              {**first,"sku":"alias3","gtin":third},{**first,"sku":"safe","gtin":"","name":"Кефир"}]
        result=self.run_rows(rows)
        self.assertEqual(result["exportable"],1)
        export(self.p/"stage.db",self.p/"out.csv",self.p/"out.json")
        with (self.p/"out.csv").open(encoding="utf8") as f:
            self.assertEqual([r["sku"] for r in csv.DictReader(f)],["safe"])
    def test_basis_and_missing_macros(self):
        result=self.run_rows([{**self.row,"basis":"serving"},{**self.row,"carbs":None},{**self.row,"kcal":"NaN"}])
        self.assertEqual(result["exportable"],0)
if __name__=="__main__":unittest.main()
