const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog-archive.js");
const source=fs.readFileSync(require.resolve("../preview/src/food-ui.js"),"utf8");
const start=source.indexOf("const recipeStarters=["),end=source.indexOf("function recipeStarterGroups(",start);
const starters=vm.runInNewContext(source.slice(start,end)+"\nrecipeStarters");
test("all recipe starters use available ingredients with Russian labels",()=>{
 const archive=JSON.parse(require("node:zlib").gunzipSync(fs.readFileSync("preview/catalog/sr28.json.gz")));
 const catalog=new Map(archive.foods.map(([id,name])=>[id,SytoArchive.displayName(id,name)]));
 for(const [id,name] of SytoCatalogRows)catalog.set(id,name);
 assert.ok(starters.length>=215,"recipe library must not regress below the current baseline");
 assert.equal(new Set(starters.map(r=>r.name)).size,starters.length);
 assert.equal(new Set(starters.map(r=>r.group)).size,8);
 for(const r of starters){
  assert.ok(r.items.length>=2&&r.items.length<=20,r.name);
  assert.equal(new Set(r.items.map(x=>x[0])).size,r.items.length,r.name);
  assert.equal(Object.hasOwn(r,"cooked"),false);
  for(const [id,grams] of r.items){assert.match(catalog.get(id)||"",/[а-яё]/iu,r.name+" "+id);assert.ok(Number.isFinite(grams)&&grams>=1&&grams<=5000,r.name);}
 }
});
