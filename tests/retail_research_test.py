import importlib.util,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("retail",Path(__file__).resolve().parents[1]/"scripts/collect-retail-research.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Test(unittest.TestCase):
 def test_complete(self):
  html="<h1>Гречка с овощами</h1><h4>Пищевая ценность на 100 грамм</h4><div>120 Ккал</div><div>3 Белки, г</div><div>4 Жиры, г</div><div>18 Углеводы, г</div>"
  row,reason=m.parse_page(html,"https://vkusvill.ru/goods/grechka-123/");self.assertIsNone(reason);self.assertEqual(row["kcal"],120);self.assertIsNone(row["brand"])
 def test_no_guess(self):
  self.assertIsNone(m.parse_page("<h1>Молоко</h1>100 Ккал","https://vkusvill.ru/goods/moloko-1/")[0])
 def test_scope(self):
  self.assertFalse(m.allowed_url("https://example.org/"));self.assertFalse(m.allowed_url("https://vkusvill.ru/goods/1/?secret=1"))
if __name__=="__main__":unittest.main()
