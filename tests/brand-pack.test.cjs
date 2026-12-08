const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
require("../preview/src/catalog-data.js");require("../preview/src/catalog.js");require("../preview/src/food-detail.js");require("../preview/src/scan.js");require("../preview/src/catalog-search.js");require("../preview/src/catalog-brands.js");
const pack=JSON.parse(fs.readFileSync(require.resolve("../preview/catalog/off-ru.json"),"utf8"));
test("OFF pack preserves basis, barcode and missing fibre",()=>{
 const fixture={...pack,foods:[["04607010000018","4607010000018","Йогурт · Тест","Тест","g",[80,4,2,11,null],{sugar:8},["en:russia"]]]};
 // Generate a valid check digit rather than relying on a synthetic fixed code.
 const body="460701000001";let code;
 for(let i=0;i<10;i++)if(SytoScan.validBarcode(body+i))code=body+i;
 fixture.foods[0][0]=code.padStart(14,"0");fixture.foods[0][1]=code;
 const [p]=SytoBrands.parse(fixture);
 assert.equal(p.fib,null);assert.equal(p.extras.sugar,8);assert.equal(p.barcode,code);assert.equal(p.unit,"g");
 assert.equal(SytoSearch.search(SytoSearch.index([p],x=>x.category23),code)[0].id,p.id);
 assert.throws(()=>SytoBrands.parse({...fixture,foods:[fixture.foods[0],fixture.foods[0]]}));
});
test("all shipped brand rows parse and have unique GTIN keys",()=>{
 const rows=SytoBrands.parse(pack);assert.equal(rows.length,pack.foods.length);
 assert.equal(new Set(rows.map(p=>p.id)).size,rows.length);
 if(pack.scanned)assert.ok(rows.length>=1000);
});
