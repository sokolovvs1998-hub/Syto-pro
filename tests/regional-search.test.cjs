const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/scan.js");
require("../preview/src/catalog-search.js");
const S=SytoSearch;
const row=(id,name,extra={})=>({id,name,category23:"dairy",source:"USDA SR28",...extra});
const catalog=S.index([row("a","Творог 5%"),row("b","Творог 15%"),row("c","Творог 0,5%"),row("d","Творог без уточнения"),row("e","Молоко 2,5%"),row("f","Молоко 2%"),row("g","Молоко 2.50%"),row("h","Йогурт натуральный",{brand:"Простоквашино"}),row("i","Йогурт натуральный",{brand:"Другой"})],p=>p.category23);
test("explicit label percentages must match numerically, not substring or separate digits",()=>{
 assert.deepEqual(S.search(catalog,"творог 5%").map(p=>p.id),["a"]);
 assert.deepEqual(S.search(catalog,"творог 0,5 %").map(p=>p.id),["c"]);
 assert.deepEqual(S.search(catalog,"молоко 2.5%").map(p=>p.id).sort(),["e","g"]);
 assert.deepEqual(S.search(catalog,"творог 9%"),[]);
 assert.equal(S.searchDetailed(catalog,"тварог 5%").items[0].id,"a");
 assert.equal(S.search(catalog,"йогурт простоквашино")[0].id,"h");
});
test("valid GTIN is exact, and regional labels take priority over imported retail for broad search",()=>{
 const code="4600338010984";
 const rows=[row("local","Йогурт",{barcode:code,source:"Open Food Facts · ODbL",market:["en:russia"]}),row("us","Йогурт",{source:"USDA Branded · этикетка",brand:"US Brand"}),row("misleading","Йогурт "+code)];
 const index=S.index(rows,p=>p.category23);
 assert.deepEqual(S.search(index,code).map(p=>p.id),["local"]);
 assert.equal(S.search(index,"йогурт",{regionalPriority:true})[0].id,"local");
 assert.equal(S.search(index,"йогурт us brand",{regionalPriority:true})[0].id,"us");
});

test("household Russian names locate the intended food without treating different meatball dishes as identical",()=>{
 const index=S.index([row("potato","Картофель отварной"),row("beet","Свёкла свежая"),row("milk","Молоко сгущённое"),row("aubergine","Баклажан свежий"),row("millet","Пшено"),row("barley","Крупа перловая"),row("tefteli","Тефтели"),row("meatballs","Фрикадельки")],p=>p.category23);
 for(const [q,id] of [["картоха","potato"],["буряк","beet"],["сгущенка","milk"],["синенькие","aubergine"],["пшёнка","millet"],["перловка","barley"],["тефтели","tefteli"]])assert.equal(S.search(index,q)[0]?.id,id,q);
 assert.deepEqual(S.search(index,"тефтели").map(p=>p.id),["tefteli"]);
});
