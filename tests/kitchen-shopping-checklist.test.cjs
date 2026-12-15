const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root={SytoFoodDetail:{baseUnit:p=>p.unit||"g"},SytoCatalog:{normalize:s=>s.toLowerCase(),snapshot:p=>structuredClone(p)}};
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

test("department sorting preserves quantities, identities and purchase marks",()=>{
 const product=(id,name,category23,unit="g")=>({id,name,category23,unit});
 const rows=[{items:[
   {product:product("apple","Яблоко","fruit"),grams:200},
   {product:product("carrot","Морковь","veg"),grams:100},
   {product:product("milk","Молоко","dairy","ml"),grams:500},
   {product:product("rice","Рис","groats"),grams:150},
   {product:product("beans","Фасоль","beans"),grams:90},
   {product:product("unknown","Свой продукт","missing"),grams:10}
 ]}];
 const before=JSON.stringify(rows),list=P.shoppingChecklist(rows,period,[period+"|milk|ml|500.000"]);
 assert.equal(list.done,1);
 const groups=P.shoppingDepartments(list.pending);
 assert.deepEqual(groups.map(x=>x.id),["produce","groats","other"]);
 assert.equal(groups[0].entries.length,2);
 assert.equal(groups[1].entries.length,2);
 assert.equal(groups[2].entries[0].name,"Свой продукт");
 assert.equal(P.shoppingDepartments(list.purchased)[0].id,"dairy");
 assert.equal(P.shoppingDepartmentText(list.pending,(n,u)=>n+" "+u),"Овощи и фрукты\nМорковь — 100 g\nЯблоко — 200 g\n\nКрупы, макароны и бобовые\nРис — 150 g\nФасоль — 90 g\n\nПрочее\nСвой продукт — 10 g");
 assert.equal(JSON.stringify(rows),before);
 assert.deepEqual(P.shoppingDepartments([]),[]);
});
test("conflicting categories fall back without splitting product identity",()=>{
 const a={...item("same","Продукт",100),product:{id:"same",name:"Продукт",unit:"g",category23:"dairy"}};
 const b={...a,grams:50,product:{...a.product,category23:"meat"}};
 const list=P.shoppingList([{items:[a,b,a]}]);
 assert.equal(list.length,1);
 assert.equal(list[0].amount,250);
 assert.equal(P.shoppingDepartments(list)[0].id,"other");
});

test("generated family menu uses identical preview and persisted quantities without multiplying personal food",()=>{
 const rows=[
  {date:"2026-12-07",code:"ok",draft:{meals:[{meal:"Завтрак",items:[item("rice","Рис",100),item("milk","Молоко",200,"ml")]},{meal:"Обед",items:[item("rice","Рис",150)]}]}},
  {date:"2026-12-08",code:"occupied"},
  {date:"2026-12-09",code:"unavailable"}
 ];
 const before=JSON.stringify(rows);
 const personal=P.menuHouseholdSlots(rows,1),family=P.menuHouseholdSlots(rows,4);
 assert.equal(family.length,2);assert.equal(family[0].householdServings,4);
 assert.equal(personal[0].householdServings,undefined);
 assert.deepEqual(personal.map(x=>x.items),family.map(x=>x.items));
 const needs=P.shoppingList(family);
 assert.equal(needs.find(x=>x.key==="rice|g").amount,1000);
 assert.equal(needs.find(x=>x.key==="milk|ml").amount,800);
 assert.equal(P.shoppingList(personal).find(x=>x.key==="rice|g").amount,250);
 assert.deepEqual(P.menuHouseholdSlots(rows,0),[]);
 assert.deepEqual(P.menuHouseholdSlots(rows,13),[]);
 assert.deepEqual(P.menuHouseholdSlots(rows,2.5),[]);
 family[0].items[0].product.name="Изменено";
 assert.equal(JSON.stringify(rows),before);
});
