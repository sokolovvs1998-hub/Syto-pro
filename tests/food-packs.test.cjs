const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/food-detail.js");
require("../preview/src/catalog-archive.js");
require("../preview/src/catalog-search.js");
require("../preview/src/catalog-packs.js");
const P=SytoFoodPacks,pack=JSON.parse(fs.readFileSync(require.resolve("../preview/catalog/fndds.json"),"utf8"));
test("offline FNDDS parser preserves source, unknowns, measures and aliases",()=>{
 const fixture={...pack,foods:[["12345678",1234567,"Chicken soup","Soups",[50,3,2,5,null,null,220,null,null,null,null,null,null,null,null,null],[["1 cup",245]]]]};
 const [p]=P.parse(fixture);
 assert.equal(p.id,"fndds-12345678");assert.equal(p.fib,null);
 assert.equal(p.extras.sugar,undefined);assert.equal(p.extras.sodium,220);
 assert.equal(p.portions[0].factor,245);assert.equal(p.category23,"dishes");
 const index=SytoSearch.index([p],x=>x.category23);
 assert.equal(SytoSearch.search(index,"суп курица")[0].id,p.id);
 assert.equal(SytoSearch.search(index,"fndds-12345678")[0].id,p.id);
 assert.throws(()=>P.parse({...fixture,foods:[fixture.foods[0],fixture.foods[0]]}));
});
test("all shipped FNDDS rows are distinct and complete enough for the app",()=>{
 const products=P.parse(pack);assert.equal(products.length,pack.foods.length);
 if(pack.sourceCount){
  assert.ok(products.length>=4000);assert.match(pack.sha256,/^[a-f0-9]{64}$/);
  assert.equal(products.length+Object.values(pack.skipped).reduce((a,b)=>a+b,0),pack.sourceCount);
 }
 assert.equal(new Set(products.map(p=>p.id)).size,products.length);
});

test("localized FNDDS entries retain original descriptors and nutrient snapshots",()=>{
 const row=pack.foods.find(x=>x[0]==="11411400");
 assert.ok(row);
 const [p]=P.parse({...pack,foods:[row]});
 assert.equal(p.name,"Греческий йогурт из цельного молока без добавок");
 assert.equal(p.archiveName,row[2]+" · FDC "+row[1]);
 assert.equal(p.id,"fndds-"+row[0]);
 assert.deepEqual([p.k,p.p,p.f,p.c,p.fib],row[4].slice(0,5));
 const index=SytoSearch.index([p],x=>x.category23);
 assert.equal(SytoSearch.search(index,"греческий йогурт")[0].id,p.id);
 assert.equal(SytoSearch.search(index,"greek yogurt")[0].id,p.id);
 const [changed]=P.parse({...pack,foods:[[...row.slice(0,2),"Different yogurt",...row.slice(3)]]});
 assert.equal(changed.name,"Different yogurt");
});

test("expanded Russian localization matches source and keeps original values",()=>{
 const products=P.parse(pack), byId=new Map(products.map(p=>[p.sourceId,p]));
 for(const [code,name] of [["11112110","Молоко 2%"],["31105010","Яйцо жареное без добавления жира"],["56203056","Овсяная каша из обычных или быстрых хлопьев на воде без добавления жира"],["56205008","Рис белый приготовленный без добавления жира"]]){
  const p=byId.get(code), row=pack.foods.find(x=>x[0]===code);
  assert.equal(p.name,name);assert.deepEqual([p.k,p.p,p.f,p.c,p.fib],row[4].slice(0,5));
  assert.equal(p.archiveName,row[2]+" · FDC "+row[1]);
 }
 assert.equal(products.filter(p=>/[а-я]/i.test(p.name)).length,128);
});
