import importlib.util, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("off",Path(__file__).resolve().parents[1]/"scripts/generate-off-ru.py")
off=importlib.util.module_from_spec(spec);spec.loader.exec_module(off)
class TestOFF(unittest.TestCase):
 def fixture(self):
  code=next("460701000001"+str(i) for i in range(10) if off.gtin("460701000001"+str(i)))
  return {"code":code,"countries_tags":["en:russia"],"lang":"ru","product_name":[{"lang":"ru","text":"Йогурт"}],"brands":"Тест","nutrition_data_per":"100g","product_quantity_unit":"g","nutriments":[{"name":k,"100g":v} for k,v in [("energy-kcal",80),("proteins",4),("fat",2),("carbohydrates",11),("sodium",0.1)]]}
 def test_source_data(self):
  row,reason=off.convert(self.fixture());self.assertIsNone(reason)
  self.assertEqual(row[5],[80,4,2,11,None]);self.assertEqual(row[6]["sodium"],100)
 def test_ambiguous_basis_and_incomplete(self):
  f=self.fixture();f["product_quantity_unit"]="ml";self.assertEqual(off.convert(f)[1],"basis")
  f=self.fixture();f["nutriments"].pop(0);self.assertEqual(off.convert(f)[1],"macros")
  f=self.fixture();f["data_quality_errors_tags"]=["invalid"];self.assertEqual(off.convert(f)[1],"source-quality")
 def test_source_category_tags(self):
  f=self.fixture();f["categories_tags"]=["en:yogurts","en:dairies","en:yogurts",None,"x"*201]
  row,reason=off.convert(f);self.assertIsNone(reason)
  self.assertEqual(row[8],["en:dairies","en:yogurts"])
if __name__=="__main__":unittest.main()
