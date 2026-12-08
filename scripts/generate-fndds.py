"""Convert official 2021–2023 FNDDS JSON ZIP to a local, separately sourced pack."""
import argparse, hashlib, json, math, re, zipfile
from collections import Counter
from pathlib import Path
SOURCE = "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip"
FIELDS = {
 "k":(1008,"kcal",1000),"p":(1003,"g",100),"f":(1004,"g",100),"c":(1005,"g",100),
 "fib":(1079,"g",100),"sugar":(2000,"g",100),"sodium":(1093,"mg",100000),"saturated":(1258,"g",100),
 "calcium":(1087,"mg",100000),"iron":(1089,"mg",100000),"magnesium":(1090,"mg",100000),"potassium":(1092,"mg",100000),
 "vitC":(1162,"mg",100000),"vitD":(1114,"ug",100000),"vitB12":(1178,"ug",100000),"caffeine":(1057,"mg",2000)
}
def convert(food):
 code=str(food.get("foodCode","")); fdc=food.get("fdcId"); name=food.get("description")
 if not re.fullmatch(r"\d{8}",code) or type(fdc)!=int: raise ValueError("Unexpected food identity")
 if not isinstance(name,str) or not name.strip() or len(name)>120: return None,"name"
 nutrients={}
 for entry in food["foodNutrients"]:
  n=entry["nutrient"]; key=n["id"]
  if key not in {v[0] for v in FIELDS.values()}: continue
  unit=str(n.get("unitName")).lower().replace("μ","u").replace("µ","u").replace("mcg","ug")
  value=(unit,entry.get("amount"))
  if key in nutrients and nutrients[key]!=value: raise ValueError("Conflicting nutrient "+code)
  nutrients[key]=value
 values=[]
 for key,expected,limit in FIELDS.values():
  u,v=nutrients.get(key,("",None))
  if v is not None and (u!=expected or type(v) not in (int,float) or not math.isfinite(v) or not 0<=v<=limit): return None,"invalid-nutrient"
  values.append(v)
 if any(v is None for v in values[:4]): return None,"missing-macros"
 category=food.get("wweiaFoodCategory") or {}
 group=category.get("wweiaFoodCategoryDescription") or category.get("description") or ""
 if not isinstance(group,str): raise ValueError("Unexpected category")
 portions=[]
 for item in food.get("foodPortions") or []:
  label=item.get("portionDescription") or item.get("modifier"); grams=item.get("gramWeight")
  if isinstance(label,str) and label.strip() and len(label)<=70 and type(grams) in (int,float) and math.isfinite(grams) and 1<=grams<=5000 and [label,grams] not in portions: portions.append([label,grams])
  if len(portions)==8: break
 return [code,fdc,name.strip(),group[:160],values,portions],None
def generate(archive,output):
 digest=hashlib.sha256(archive.read_bytes()).hexdigest()
 with zipfile.ZipFile(archive) as z:
  members=[x for x in z.infolist() if x.filename.endswith(".json") and not x.filename.startswith("__MACOSX")]
  if len(members)!=1 or members[0].file_size>120_000_000: raise ValueError("Unexpected archive")
  data=json.loads(z.read(members[0]))
 foods=data["SurveyFoods"]
 if not 4500<=len(foods)<=7000: raise ValueError("Unexpected source count "+str(len(foods)))
 rows=[]; skipped=Counter(); seen=set()
 for food in foods:
  row,reason=convert(food)
  if row is None: skipped[reason]+=1; continue
  if row[0] in seen: raise ValueError("Duplicate FNDDS food code "+row[0])
  seen.add(row[0]); rows.append(row)
 if len(rows)<4000 or len(rows)<len(foods)*0.85: raise ValueError("Insufficient valid source records")
 pack={"version":1,"source":"USDA FNDDS 2021–2023","url":SOURCE,"sha256":digest,"columns":list(FIELDS),"sourceCount":len(foods),"skipped":dict(skipped),"foods":sorted(rows,key=lambda x:x[0])}
 output.write_text(json.dumps(pack,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
 print(json.dumps({"sourceCount":len(foods),"included":len(rows),"skipped":dict(skipped),"sha256":digest,"bytes":output.stat().st_size}))
if __name__=="__main__":
 p=argparse.ArgumentParser(); p.add_argument("archive",type=Path); p.add_argument("output",type=Path); a=p.parse_args(); generate(a.archive,a.output)
