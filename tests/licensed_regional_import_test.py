import csv,importlib.util,json,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("imp",Path(__file__).resolve().parents[1]/"scripts/import-licensed-regional.py")
imp=importlib.util.module_from_spec(spec);spec.loader.exec_module(imp)
class ImportTest(unittest.TestCase):
 def test_import(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);source=p/"test.csv";meta=p/"meta.json";out=p/"out.json";off=p/"off.json"
   fields=["sku","name","brand","basis","sourceUrl","market","kcal","protein","fat","carbs","gtin"]
   row=dict(zip(fields,["1","Synthetic test food","Test","100g","https://example.org/test","en:russia","100","5","4","11",""]))
   with source.open("w",newline="",encoding="utf8") as f:
    w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows([row,row,{**row,"sku":"2","basis":"serving"},{**row,"sku":"3","fat":"NaN"}])
   out.write_text('{"version":1,"entries":[]}',encoding="utf8");off.write_text('{"foods":[]}',encoding="utf8")
   m={"source":"synthetic test","license":"fixture","permissionEvidence":"test fixture only","sourceId":"test","offlineRedistributionAllowed":False}
   meta.write_text(json.dumps(m),encoding="utf8")
   with self.assertRaises(ValueError):imp.run(source,meta,out,off)
   m["offlineRedistributionAllowed"]=True;meta.write_text(json.dumps(m),encoding="utf8")
   result=imp.run(source,meta,out,off)
   self.assertEqual(result["added"],1);self.assertEqual(sum(result["skipped"].values()),3)
   self.assertEqual(imp.run(source,meta,out,off)["added"],0)
 def test_distinct_valid_gtins_with_same_name_and_macros(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);source=p/"test.csv";meta=p/"meta.json";out=p/"out.json";off=p/"off.json"
   fields=["sku","name","brand","basis","sourceUrl","market","kcal","protein","fat","carbs","gtin"]
   codes=[next(prefix+str(i) for i in range(10) if imp.gtin(prefix+str(i))) for prefix in ("460701000001","460701000002")]
   rows=[dict(zip(fields,[str(i),"Синтетический товар","Тест","100g","https://example.org/test","en:russia","100","5","4","11",code])) for i,code in enumerate(codes)]
   with source.open("w",newline="",encoding="utf8") as f:
    w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
   out.write_text('{"version":1,"entries":[]}',encoding="utf8");off.write_text('{"foods":[]}',encoding="utf8")
   meta.write_text(json.dumps({"source":"synthetic fixture","license":"fixture","permissionEvidence":"test only","sourceId":"test","offlineRedistributionAllowed":True}),encoding="utf8")
   self.assertEqual(imp.run(source,meta,out,off)["added"],2)
   self.assertEqual(imp.run(source,meta,out,off)["added"],0)
if __name__=="__main__":unittest.main()
