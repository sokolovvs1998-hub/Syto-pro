import importlib.util,unittest
from pathlib import Path
s=importlib.util.spec_from_file_location("feed",Path(__file__).resolve().parents[1]/"scripts/import-retail-feed.py")
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Test(unittest.TestCase):
 def row(self):
  return {"name":"Гречка с овощами","brand":"Тест","source_id":"a","source_url":"https://example.org/a","basis":"100g","market":"RU","gtin":"","kcal":"120","protein":"3","fat":"4","carbs":"18"}
 def test_loose_food(self):
  r=m.convert(self.row(),"fixture");self.assertIsNone(r["barcode"]);self.assertEqual(r["k"],120)
 def test_invalid_basis(self):
  row=self.row();row["basis"]="serving"
  with self.assertRaises(ValueError):m.convert(row,"fixture")
 def test_no_invented_nutrients(self):
  row=self.row();row["protein"]=""
  with self.assertRaises(ValueError):m.convert(row,"fixture")
if __name__=="__main__":unittest.main()
