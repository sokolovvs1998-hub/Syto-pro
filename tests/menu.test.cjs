const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/menu-intelligence.js");
const E=SytoEngine,C=SytoCatalog,M=SytoMenu;
const profile={...E.emptyProfile(),sex:"m",age:35,height:180,weight:85,pal:"light",goal:"maintain",trainFreq:3};
const target={k:2200,p:110,f:73,c:275,fib:31};
test("local day menu uses sourced products and recalculable portions for three diets",()=>{
  for(const preference of ["any","vegetarian","vegan"]){
    const draft=M.generate({profile:{...profile,preference},target,catalog:C.products});
    assert.equal(draft.code,"ok",preference);
    assert.equal(draft.meals.length,4);
    const items=draft.meals.flatMap(m=>m.items);
    assert.ok(items.every(x=>x.product.source==="USDA SR28"&&C.saferDiet(x.product,preference)&&x.grams>=5&&x.grams<=350));
    for(const k of C.keys)assert.ok(Math.abs(E.sum(items)[k]-draft.t[k])<1e-8);
    assert.ok(draft.t.k>=target.k*.9&&draft.t.k<=target.k*1.05);
  }
});
test("restricted profiles, free-text limitations, missing goals and empty catalog do not generate menus",()=>{
  const base={profile,target,catalog:C.products};
  for(const p of [{age:17},{restricted:true},{allergies:"орехи"},{prefs:"ограничение"}])assert.equal(M.generate({...base,profile:{...profile,...p}}).code,"restricted");
  assert.equal(M.generate({...base,target:{...target,p:0}}).code,"target");
  assert.equal(M.generate({...base,catalog:[]}).code,"unavailable");
});

test("menu exclusions filter every serving and previous meals guide variety without changing diet guards",()=>{
 const input={profile:{...profile,preference:"vegetarian"},target,catalog:C.products};
 const first=M.generate(input);
 assert.equal(first.code,"ok");
 const next=M.generate({...input,variant:1,exclude:["йогурт"],priorMeals:first.meals});
 assert.equal(next.code,"ok");
 assert.ok(next.meals.flatMap(meal=>meal.items).every(item=>!item.product.name.toLowerCase().includes("йогурт")));
 assert.notDeepEqual(first.meals,next.meals);
 assert.equal(M.generate({...input,profile:{...input.profile,allergies:"Орехи"},exclude:["орехи"]}).code,"restricted");
});
