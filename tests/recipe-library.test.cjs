const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
require("../preview/src/catalog-data.js");
const source=fs.readFileSync(require.resolve("../preview/src/food-ui.js"),"utf8");
const start=source.indexOf("const recipeStarters=["),end=source.indexOf("function recipeStarterCards()",start);
const starters=vm.runInNewContext(source.slice(start,end)+"\nrecipeStarters");
test("all 84 recipe starters use source-bound ingredients",()=>{
 const catalog=new Map(SytoCatalogRows.map(row=>[row[0],row]));
 assert.equal(starters.length,84);
 assert.equal(new Set(starters.map(r=>r.name)).size,84);
 assert.equal(new Set(starters.map(r=>r.group)).size,7);
 for(const r of starters){
  assert.ok(r.items.length>=2&&r.items.length<=20,r.name);
  assert.equal(new Set(r.items.map(x=>x[0])).size,r.items.length,r.name);
  assert.equal(Object.hasOwn(r,"cooked"),false);
  for(const [id,grams] of r.items){assert.ok(catalog.has(id),r.name+" "+id);assert.ok(Number.isFinite(grams)&&grams>=1&&grams<=5000,r.name);}
 }
});
