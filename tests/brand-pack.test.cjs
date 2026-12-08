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

test("large reference catalog is indexed once across cloned diary states",()=>{
 const count=100000;
 const refs=Array.from({length:count},(_,i)=>({id:"ref-"+i,name:"Продукт "+i,syn:"",source:"test",category23:"custom"}));
 let indexed=0;
 const cached=SytoSearch.catalogCache(p=>{indexed++;return p.category23});
 const custom=[{id:"mine",name:"Мой йогурт",syn:"",category23:"custom"}];
 const first=cached(custom,refs);
 assert.equal(indexed,count+1);
 for(let i=0;i<10;i++)assert.equal(cached(structuredClone(custom),refs),first);
 assert.equal(indexed,count+1);
 assert.equal(first.byId.get("ref-99999"),refs[99999]);
 const edited=[{...custom[0],name:"Новый йогурт"}];
 const next=cached(edited,refs);
 assert.notEqual(next,first);
 assert.equal(indexed,count+2);
 assert.equal(SytoSearch.search(next,"новый йогурт")[0].id,"mine");
 const shadow={...custom[0],id:"ref-99999"};
 const withShadow=cached([shadow],refs);
 assert.equal(withShadow.byId.get(shadow.id).name,shadow.name);
 assert.equal([...withShadow.rows].filter(x=>x.product.id===shadow.id).length,1);
 const empty=cached([],refs);
 assert.equal(empty.byId.get(shadow.id),refs[99999]);
 const more=[...refs,{id:"new",name:"Новый продукт",syn:"",category23:"custom"}];
 assert.equal(cached([],more).byId.get("new").name,"Новый продукт");
});

test("brand category and bilingual aliases do not change food values",()=>{
 const {classify,brandAliases}=SytoBrands;
 assert.equal(classify("Йогурт натуральный · Danone","Danone"),"dairy");
 assert.equal(classify("Сок яблочный","Тест"),"drinks");
 assert.equal(classify("Пицца с сыром","Тест"),"dishes");
 assert.equal(classify("Danone Йогурт","Danone"),"dairy");
 assert.equal(classify("Молоко","Кофе"),"dairy");
 assert.equal(classify("Неизвестный продукт","Danone"),"unclassified");
 assert.equal(classify("Сывороточный протеин","Тест"),"sport");
 assert.match(brandAliases("Danone"),/данон/);
 assert.match(brandAliases("Данон"),/danone/);
 assert.match(brandAliases("Nestlé"),/нестле/);
 const body="460701000001";let code;
 for(let i=0;i<10;i++)if(SytoScan.validBarcode(body+i))code=body+i;
 const fixture={...pack,foods:[[code.padStart(14,"0"),code,"Йогурт натуральный","Danone","g",[80,4,2,11,null],{},["en:russia"]]]};
 const [p]=SytoBrands.parse(fixture);
 assert.equal(p.category23,"dairy");assert.equal(p.k,80);assert.equal(p.fib,null);
 const index=SytoSearch.index([p],x=>x.category23);
 assert.equal(SytoSearch.search(index,"йогурт данон",{category:"dairy"})[0].id,p.id);
 assert.equal(SytoSearch.search(index,"йогурт данон",{category:"custom"}).length,0);
});

test("specific categories and optional OFF source taxonomy are backward compatible",()=>{
 const B=SytoBrands;
 for(const [name,expected] of [["Пломбир ванильный","sweets"],["Чипсы картофельные","snacks"],["Чесночный соус","condiments"],["Творожный мусс","dairy"],["Филе лосося","fish"],["Сардельки с телятиной","meat"],["Протеиновый батончик","sport"],["Мука пшеничная","groats"],["Неизвестное название","unclassified"]])
  assert.equal(B.classify(name,"Тест"),expected,name);
 assert.equal(B.classify("Название не раскрывает тип","Тест",["en:dairies","en:yogurts"]),"dairy");
 assert.equal(B.classify("Название не раскрывает тип","Тест",["en:salty-snacks","en:crisps"]),"snacks");
 assert.equal(B.classify("Мороженое","Тест",["en:dairies"]),"sweets");
 const body="460701000001";let code;
 for(let i=0;i<10;i++)if(SytoScan.validBarcode(body+i))code=body+i;
 const base=[code.padStart(14,"0"),code,"Тестовый продукт","Тест","g",[80,4,2,11,null],{},["en:russia"]];
 assert.equal(B.parse({...pack,foods:[base]})[0].category23,"unclassified");
 assert.equal(B.parse({...pack,foods:[[...base,["en:fish"]]]})[0].category23,"fish");
 assert.throws(()=>B.parse({...pack,foods:[[...base,[123]]]}));
});

test("released USDA branded shards are valid, globally unique and disjoint from OFF", () => {
 const zlib = require("node:zlib");
 const manifest = require("../preview/catalog/usda-branded.json");
 const keys = new Set(pack.foods.map(row => row[0]));
 const ids = new Set(), products = [];
 for (const {name,first,last} of manifest.files) {
   const rows = JSON.parse(zlib.gunzipSync(fs.readFileSync(require.resolve("../preview/catalog/" + name))));
   assert.equal(rows[0][0],first);
   assert.equal(rows.at(-1)[0],last);
   for(const row of rows) {
     assert.equal(keys.has(row[0]),false);
     assert.equal(ids.has(row[2]),false);
     keys.add(row[0]); ids.add(row[2]);
   }
   products.push(...SytoBrands.parseUsda(rows));
 }
 assert.equal(products.length, 30000);
 assert.equal(products.length, manifest.count);
 assert.ok(products.some(p=>p.fib === null));
 const candidate=products.find(p=>p.extras.calcium!==undefined);
 assert.ok(candidate);
 assert.equal(candidate.unit,"g");
 assert.equal(candidate.source,SytoBrands.usdaSource);
 const index=SytoSearch.index(products,p=>p.category23);
 assert.equal(SytoSearch.search(index,candidate.barcode)[0].id,candidate.id);
});

test("regional markets are retained and similarly matching local labels rank first",()=>{
 const body="460701000001";let code;
 for(let i=0;i<10;i++)if(SytoScan.validBarcode(body+i))code=body+i;
 const fixture={...pack,foods:[[code.padStart(14,"0"),code,"Йогурт натуральный","", "g",[80,4,2,11,null],{},["en:kazakhstan"],["en:yogurts"]]]};
 const [local]=SytoBrands.parse(fixture);
 assert.deepEqual(local.market,["en:kazakhstan"]);
 assert.equal(local.brand,"");
 const international={...local,id:"foreign",source:SytoBrands.usdaSource,market:["United States"],barcode:undefined};
 assert.equal(SytoSearch.search(SytoSearch.index([international,local],p=>p.category23),"йогурт")[0].id,local.id);
 assert.equal(SytoSearch.search(SytoSearch.index([international,local],p=>p.category23),code)[0].id,local.id);
 assert.throws(()=>SytoBrands.parse({...fixture,foods:[fixture.foods[0].map((v,i)=>i===7?[]:v)]}));
});

test("international extension adds distinct GTINs without rewriting base labels", () => {
 const {gunzipSync}=require("node:zlib");
 const base=require("../preview/catalog/usda-branded.json");
 const extra=require("../preview/catalog/usda-expansion.json");
 const keys=new Set(pack.foods.map(row=>row[0]));
 let expansionCount=0;
 const already=new Set();
 for(const manifest of [base,extra]){
   for(const {name,first,last} of manifest.files){
     const rows=JSON.parse(gunzipSync(fs.readFileSync(require.resolve("../preview/catalog/"+name))));
     assert.equal(rows[0][0],first);
     assert.equal(rows.at(-1)[0],last);
     for(const row of rows){
       assert.ok(!keys.has(row[0]),row[0]);
       assert.ok(!already.has(row[2]),row[2]);
       keys.add(row[0]);already.add(row[2]);
     }
     if(manifest===extra)expansionCount+=SytoBrands.parseUsda(rows,6000).length;
   }
 }
 assert.equal(expansionCount,95000);
 assert.equal(expansionCount,extra.count);
 assert.equal(keys.size,pack.foods.length+base.count+extra.count);
});

test("regional brand aliases reach actual local catalog labels without altering nutrients",()=>{
 const rows=SytoBrands.parse(pack),index=SytoSearch.index(rows,p=>p.category23);
 for(const [query,brand] of [["samokat","самокат"],["savushkin","савушкин"],["bombbar","bombbar"],["makfa","makfa"],["magnit","магнит"],["azbuka vkusa","азбука вкуса"],["perekrestok","перекресток"]]){
   const result=SytoSearch.search(index,query,{limit:200});
   assert.ok(result.some(p=>SytoCatalog.normalize(p.brand)===brand),query);
 }
 assert.ok(SytoBrands.brandAliases("Зелёная Линия").includes("zelenaya liniya"));
 assert.ok(!SytoBrands.brandAliases("Лавка").includes("yandex"));
 assert.ok(!SytoBrands.brandAliases("ВВ").includes("vkusvill"));
 const original=new Map(pack.foods.map(row=>[row[0],row]));
 for(const p of rows){const row=original.get(p.id.slice(4));assert.deepEqual([p.k,p.p,p.f,p.c,p.fib],row[5]);assert.equal(p.brand,row[3]);}
});
