import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("off", Path(__file__).resolve().parents[1] / "scripts/generate-off-ru.py")
off = importlib.util.module_from_spec(spec)
spec.loader.exec_module(off)

class BrandlessRecovery(unittest.TestCase):
    def record(self):
        digits = "460123456789"
        check = (10 - sum(int(d)*(3 if i%2==0 else 1) for i,d in enumerate(reversed(digits)))%10)%10
        return dict(code=digits+str(check), product_name=[dict(lang="ru",text="Хлопья овсяные")], brands="", categories_tags=["en:oats"], countries_tags=[], lang="ru", nutrition_data_per="100g", product_quantity_unit="g", nutriments=[dict(name=k,**{"100g":v}) for k,v in [("energy-kcal",360),("proteins",12),("fat",6),("carbohydrates",64)]])

    def test_strict_brandless_recovery(self):
        p = self.record()
        self.assertEqual(off.convert(p,True,True)[1],"brand")
        row,reason = off.convert(p,True,True,True)
        self.assertIsNone(reason)
        self.assertEqual(row[3],"")
        self.assertEqual(row[7],[])
        self.assertEqual(row[4],"g")
        self.assertEqual(row[5][:4],[360,12,6,64])

    def test_reject_weak_or_foreign_evidence(self):
        for changes in [dict(categories_tags=[]),dict(product_name=[dict(lang="ru",text="Хлопья")]),dict(lang="en",product_name=[dict(lang="en",text="Rolled oats")]),dict(countries_tags=["en:france"]),dict(nutrition_data_per="100ml",data_quality_errors_tags=["bad"])]:
            with self.subTest(changes=changes):
                p=self.record()
                p.update(changes)
                self.assertIsNone(off.convert(p,True,True,True)[0])

    def test_no_invented_macros_or_bad_energy(self):
        p=self.record()
        p["nutriments"]=[n for n in p["nutriments"] if n["name"]!="proteins"]
        self.assertEqual(off.convert(p,True,True,True)[1],"macros")
        p=self.record()
        p["nutriments"][0]["100g"]=20
        self.assertEqual(off.convert(p,True,True,True)[1],"energy-balance")

if __name__ == "__main__":
    unittest.main()
