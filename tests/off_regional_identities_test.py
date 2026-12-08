import unittest,importlib.util
from pathlib import Path
s=importlib.util.spec_from_file_location("ident",Path(__file__).resolve().parents[1]/"scripts/generate-off-regional-identities.py")
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class IdentityTests(unittest.TestCase):
 def row(self,**changes):
  return dict({"code":"4601234567893","countries_tags":["en:russia"],"product_name":[{"lang":"ru","text":"Творог 5%"}],"brands":"Марка","categories_tags":["en:cheeses"],"lang":"ru","obsolete":False},**changes)
 def test_only_identity(self):
  p=self.row();p["code"]="460123456789"+str((10-sum(int(d)*(3 if i%2==0 else 1) for i,d in enumerate(reversed("460123456789")))%10)%10)
  row=m.convert(p,set());self.assertIsNotNone(row);self.assertEqual(row["nutritionStatus"],"not-verified");self.assertNotIn("kcal",row);self.assertIsNone(m.convert(p,{row["gtin"]}))
  self.assertIsNone(m.convert(dict(p,countries_tags=["en:france"]),set()))
  self.assertIsNone(m.convert(dict(p,obsolete=True),set()))
  self.assertIsNone(m.convert(dict(p,product_name=[{"lang":"ru","text":"Продукт"}]),set()))
if __name__=="__main__":unittest.main()
