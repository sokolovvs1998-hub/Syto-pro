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
 def test_regional_expansion(self):
  f=self.fixture();f["countries_tags"]=["en:azerbaijan"];f["lang"]="az"
  self.assertEqual(off.convert(f)[1],"region")
  row,reason=off.convert(f,True);self.assertIsNone(reason);self.assertEqual(row[7],["en:azerbaijan"])
  f["brands"]="";f["categories_tags"]=["en:yogurts"]
  row,reason=off.convert(f,True);self.assertIsNone(reason);self.assertEqual(row[3],"");self.assertEqual(row[2],"Йогурт")
  f["categories_tags"]=[];self.assertEqual(off.convert(f,True)[1],"brand")
  f["categories_tags"]=["en:yogurts"];f["countries_tags"]=[];f["lang"]="ru";self.assertEqual(off.convert(f,True)[1],"brand")
  f["countries_tags"]=["en:russia"];f["product_name"]=[{"lang":"ru","text":"продукт"}];self.assertEqual(off.convert(f,True)[1],"name")
 def test_regional_discovery_without_market_claim(self):
  f=self.fixture();f["countries_tags"]=[];f["lang"]="en";f["product_name"]=[{"lang":"kk","text":"Айран"},{"lang":"en","text":"Ayran"}]
  row,reason=off.convert(f,True);self.assertIsNone(reason);self.assertEqual(row[7],[])
  f["countries_tags"]=["en:france"];self.assertEqual(off.convert(f,True)[1],"region")
  f["countries_tags"]=[];f["brands"]="";self.assertEqual(off.convert(f,True)[1],"brand")
 def test_descriptive_brandless_explicit_market(self):
  f=self.fixture();f["brands"]="";f["product_name"]=[{"lang":"ru","text":"Творог мягкий"}]
  row,reason=off.convert(f,True);self.assertIsNone(reason);self.assertEqual(row[3],"");self.assertEqual(row[7],["en:russia"])
  f["product_name"]=[{"lang":"ru","text":"без названия"}];self.assertEqual(off.convert(f,True)[1],"name")
  f["product_name"]=[{"lang":"ru","text":"Творог мягкий"}];f["nutrition_data_per"]="serving";self.assertEqual(off.convert(f,True)[1],"basis")
 def test_recover_weight_based_normalized_data(self):
  f=self.fixture();f["nutrition_data_per"]=None
  row,reason=off.convert(f,True);self.assertIsNone(reason);self.assertEqual(row[4],"g")
  f["product_quantity_unit"]="ml";self.assertEqual(off.convert(f,True)[1],"basis")
  f["product_quantity_unit"]="g";f["nutrition_data_per"]="serving";f["serving_size"]="50 g";f["serving_quantity"]="50"
  for n in f["nutriments"]:n["serving"]=n["100g"]/2
  row,reason=off.convert(f,True);self.assertIsNone(reason);self.assertEqual(row[5],[80,4,2,11,None])
  f["nutriments"][0]["serving"]=999;self.assertEqual(off.convert(f,True)[1],"basis")
  f["serving_size"]="50 ml";self.assertEqual(off.convert(f,True)[1],"basis")
 def test_prefix_discovery_never_claims_market(self):
  f=self.fixture();f["countries_tags"]=[];f["lang"]="en";f["product_name"]=[{"lang":"en","text":"Yogurt"}]
  self.assertEqual(off.convert(f,True)[1],"region")
  row,reason=off.convert(f,True,True);self.assertIsNone(reason);self.assertEqual(row[7],[])
  f["countries_tags"]=["en:france"];self.assertEqual(off.convert(f,True,True)[1],"region")
 def test_recover_source_energy(self):
  f=self.fixture()
  f["nutriments"]=[n for n in f["nutriments"] if n["name"]!="energy-kcal"]
  f["nutriments"].append({"name":"energy","100g":334.72})
  self.assertEqual(off.convert(f,True)[1],"macros")
  row,reason=off.convert(f,True,True,True);self.assertIsNone(reason);self.assertEqual(row[5][0],80)
  f["nutriments"]=[n for n in f["nutriments"] if n["name"]!="proteins"]
  self.assertEqual(off.convert(f,True,True,True)[1],"macros")
 def test_recover_gram_serving_with_missing_package_unit(self):
  f=self.fixture();f["nutrition_data_per"]="serving";f["product_quantity_unit"]=None;f["serving_size"]="50 g";f["serving_quantity"]="50"
  for n in f["nutriments"]:n["serving"]=n["100g"]/2
  self.assertEqual(off.convert(f,True)[1],"basis")
  row,reason=off.convert(f,True,True,True);self.assertIsNone(reason);self.assertEqual(row[4],"g")
  f["serving_size"]="50 ml";self.assertEqual(off.convert(f,True,True,True)[1],"basis")
  f["serving_size"]="50 g";f["categories_tags"]=["en:beverages"];self.assertEqual(off.convert(f,True,True,True)[1],"basis")
 def test_long_name_no_truncation(self):
  f=self.fixture();f["product_name"]=[{"lang":"ru","text":"А"*115}]
  self.assertEqual(off.convert(f,True)[1],"name")
  row,reason=off.convert(f,True,True,True);self.assertIsNone(reason);self.assertEqual(row[2],"А"*115)
if __name__=="__main__":unittest.main()
