import importlib.util
import unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("fndds",Path(__file__).resolve().parents[1]/"scripts/generate-fndds.py")
fndds=importlib.util.module_from_spec(spec);spec.loader.exec_module(fndds)
class GeneratorTest(unittest.TestCase):
 def fixture(self):
  return {"foodCode":12345678,"fdcId":1234567,"description":"Chicken soup","foodNutrients":[{"nutrient":{"id":key,"unitName":unit},"amount":value} for key,unit,value in [(1008,"KCAL",50),(1003,"G",3),(1004,"G",2),(1005,"G",5),(1093,"MG",220)]],"foodPortions":[{"portionDescription":"1 cup","gramWeight":245}],"wweiaFoodCategory":{"wweiaFoodCategoryDescription":"Soups"}}
 def test_missing_preserved(self):
  row,reason=fndds.convert(self.fixture());self.assertIsNone(reason)
  self.assertEqual(row[4][:5],[50,3,2,5,None]);self.assertEqual(row[5],[["1 cup",245]])
 def test_wrong_unit_and_missing(self):
  f=self.fixture();f["foodNutrients"][0]["nutrient"]["unitName"]="kJ";self.assertEqual(fndds.convert(f)[1],"invalid-nutrient")
  f=self.fixture();f["foodNutrients"].pop(0);self.assertEqual(fndds.convert(f)[1],"missing-macros")
if __name__=="__main__": unittest.main()
