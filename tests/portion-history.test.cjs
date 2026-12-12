const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/food-detail.js");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const a=source.indexOf("let portionHistorySnapshot"),b=source.indexOf("// Rank only actually recorded foods",a);
assert.ok(a>=0&&b>a);
const portions=new Function("Food",source.slice(a,b)+";return historicalPortions;")(SytoFoodDetail);
const product={id:"milk",unit:"ml",name:"Молоко 2,5%"};
const entry=(date,grams,p=product)=>({date,grams,product:p});
test("historical portions are distinct, ordered, limited and use exact product and base unit",()=>{
 const state={food:[entry("2026-12-01",150),entry("2026-12-03",250),entry("2026-12-02",200),entry("2026-12-04",250),entry("2026-12-05",100),entry("2026-12-06",400,{...product,unit:"g"}),entry("2026-12-06",500,{...product,id:"another"}),entry("2026-12-06",0),entry("2026-12-07",6000),entry("2026-12-12",300)]};
 assert.deepEqual(portions(state,product,"2026-12-11","2026-12-11"),[100,250,200]);
 assert.deepEqual(portions(state,product,"2026-12-03","2026-12-11"),[200,150]);
 assert.deepEqual(portions(state,product,"2026-12-20","2026-12-11"),[100,250,200]);
 assert.deepEqual(portions(state,{...product,id:"missing"},"2026-12-11","2026-12-11"),[]);
 assert.deepEqual(portions(state,{...product,unit:"g"},"2026-12-11","2026-12-11"),[400]);
 assert.deepEqual(portions({food:[entry("2026-12-10",175)]},product,"2026-12-11","2026-12-11"),[175]);
});
test("no history from current date or undated product, preserve exact fractional amounts",()=>{
 const state={food:[entry("2026-12-10",175.125),entry("2026-12-11",400)]};
 assert.deepEqual(portions(state,product,"2026-12-11","2026-12-11"),[175.125]);
 assert.deepEqual(portions(state,{name:"Молоко",unit:"ml"},"2026-12-11","2026-12-11"),[]);
 assert.deepEqual(portions({food:[]},product,"2026-12-11","2026-12-11"),[]);
});
