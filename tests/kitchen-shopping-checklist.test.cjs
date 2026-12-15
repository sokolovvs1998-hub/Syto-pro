const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root={SytoFoodDetail:{baseUnit:p=>p.unit||"g"},SytoCatalog:{normalize:s=>s.toLowerCase()}};
new Function("globalThis",fs.readFileSync(path.join(__dirname,"../preview/src/meal-plan.js"),"utf8"))(root);
const P=root.SytoMealPlan,period="2026-12-07|2026-12-13";
const item=(id,name,grams,unit="g")=>({product:{id,name,unit},grams});
const slots=[{items:[item("rice","Рис",100),item("milk","Молоко",500,"ml")]},{items:[{...item("dish","Каша",300),ingredients:[item("rice","Рис",150),item("milk","Молоко",100,"ml")]}]}];
test("aggregates recipe ingredient snapshots and preserves existing checked keys",()=>{
 const before=JSON.stringify(slots),c=P.shoppingChecklist(slots,period,[period+"|rice|g|250.000"]);
 assert.equal(c.total,2);assert.equal(c.done,1);
 assert.equal(c.purchased[0].amount,250);assert.equal(c.pending[0].amount,600);
 assert.equal(c.pending[0].unit,"ml");assert.equal(JSON.stringify(slots),before);
});
test("quantity or period changes do not incorrectly mark purchases",()=>{
 const checked=[period+"|rice|g|250.000"];
 const revised=JSON.parse(JSON.stringify(slots));revised[0].items[0].grams=101;
 assert.equal(P.shoppingChecklist(revised,period,checked).done,0);
 assert.equal(P.shoppingChecklist(slots,"2026-12-12",checked).done,0);
 assert.deepEqual(P.shoppingChecklist([],period,checked),{entries:[],pending:[],purchased:[],covered:[],total:0,done:0});
});
test("export contains only supplied entries and normalizes line breaks in names",()=>{
 const c=P.shoppingChecklist(slots,period,[period+"|rice|g|250.000"]);
 assert.equal(P.shoppingText(c.pending,(n,u)=>n+" "+u),"Молоко — 600 ml");
 assert.equal(P.shoppingText([],String),"");
 assert.equal(P.shoppingText([{name:"  Хлеб\n белый ",amount:200,unit:"g"}],(n,u)=>n+" "+u),"Хлеб белый — 200 g");
});
