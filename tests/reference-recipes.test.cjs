const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
test("licensed reference recipe pack has complete Russian instructions and no fabricated cooked yield",()=>{
 const pack=JSON.parse(fs.readFileSync("preview/catalog/unitools-recipes-ru.json","utf8"));
 assert.equal(pack.license,"CC BY-SA 4.0");assert.equal(pack.recipes.length,501);
 assert.equal(new Set(pack.recipes.map(r=>r.slug)).size,501);
 const countries=new Set(pack.countries.map(c=>c.code));
 const regions=new Set(["RU","BY","UA","KZ","AM","GE","UZ","AZ","KG","TJ","MD","TM"]);
 assert.equal(pack.recipes.filter(r=>regions.has(r.country)).length,47);
 for(const r of pack.recipes){
  assert.ok(countries.has(r.country));assert.ok(r.name&&r.ingredients.length&&r.steps.length,r.slug);
  assert.ok(r.servings>0);assert.equal(Object.hasOwn(r,"cooked"),false);
  assert.ok(r.ingredients.every(i=>i.name&&i.unit));assert.ok(r.steps.every(s=>s.text));
 }
});
