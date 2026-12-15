const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const scope=vm.createContext({SytoFoodDetail:{baseUnit:p=>p.unit==='ml'?'ml':'g',validQuantity:()=>true},SytoCatalog:{normalize:v=>String(v).toLowerCase().replace(/ё/g,"е")}});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/src/meal-plan.js"),"utf8"),scope);
const P=scope.SytoMealPlan;
const rows=[
 {name:"Рис с курицей",ingredients:["Рис","Курица"],nutrition:{k:450,p:35}},
 {name:"Рис с овощами",ingredients:["Рис","Морковь"],nutrition:{k:250,p:6}},
 {name:"Рис с соусом",ingredients:["Рис","Соус"],nutrition:{k:null,p:null}},
 {name:"Омлет",ingredients:["Яйца"],nutrition:{k:300,p:24}}
];
const names=x=>Array.from(x,r=>r.name);
test("portion nutrients scale by ingredient quantity and serving count independently",()=>{
 const n=P.kitchenNutrition([{product:{k:200,p:10,f:4,c:30},grams:150},{product:{k:100,p:null,f:0,c:20},grams:50}],2);
 assert.equal(n.k,175);assert.equal(n.p,null);assert.equal(n.f,3);assert.equal(n.c,27.5);
 assert.equal(P.kitchenNutrition([],1).k,null);
 assert.equal(P.kitchenNutrition([{product:{k:0},grams:100}],1).k,0);
 assert.equal(P.kitchenNutrition([{product:{k:100},grams:100}],0).k,null);
});
test("nutrition filters compose with ingredients and reject unknown values",()=>{
 assert.deepEqual(names(P.kitchenMatches(rows,"рис",{maxEnergy:500,minProtein:20})),["Рис с курицей"]);
 assert.deepEqual(names(P.kitchenMatches(rows,"",{maxEnergy:300,minProtein:20})),["Омлет"]);
 assert.deepEqual(names(P.kitchenMatches(rows,"рис",{maxEnergy:250})),["Рис с овощами"]);
 assert.equal(P.kitchenMatches(rows,"",{}).length,0);
});
test("ranking retains unknown entries at the end without active constraints",()=>{
 assert.deepEqual(names(P.kitchenMatches(rows,"рис",{sort:"energy"})),["Рис с овощами","Рис с курицей","Рис с соусом"]);
 assert.deepEqual(names(P.kitchenMatches(rows,"рис",{sort:"protein"})),["Рис с курицей","Рис с овощами","Рис с соусом"]);
 assert.deepEqual(names(P.kitchenMatches(rows,"рис, курица",{mode:"complete"})),["Рис с курицей"]);
 assert.equal(rows[0].name,"Рис с курицей");
});

test("remaining targets preserve no-records, unknown, met and above separately",()=>{
 const goals={k:2300,p:150,f:80,c:250};
 let r=P.kitchenRemaining(goals,{k:1700,p:null,f:80,c:270},true);
 assert.equal(r.k.value,600);assert.equal(r.k.status,"remaining");
 assert.equal(r.p.status,"unknown");assert.equal(r.p.value,null);
 assert.equal(r.f.status,"met");assert.equal(r.f.value,0);
 assert.equal(r.c.status,"above");assert.equal(r.c.value,-20);
 assert.equal(P.kitchenRemaining(goals,{k:0},false).k.status,"no-records");
 assert.equal(P.kitchenRemaining(goals,{k:0},true).k.value,2300);
 assert.equal(P.kitchenRemaining({},null,false).k.status,"no-target");
 assert.equal(P.kitchenRemaining(goals,{k:-10},true).k.status,"unknown");
});
test("remaining energy can limit recipe search without writing diary or targets",()=>{
 const goals={k:2000},actual={k:1600};
 const r=P.kitchenRemaining(goals,actual,true);
 assert.deepEqual(names(P.kitchenMatches(rows,"",{maxEnergy:r.k.value})),["Омлет","Рис с овощами"]);
 assert.equal(goals.k,2000);assert.equal(actual.k,1600);
});

test("reference guides are specific, copied, and absent for unknown recipes",()=>{
 const name="Винегрет без фасоли — домашняя заготовка";
 const g=P.kitchenGuide(name);
 assert.equal(g.minutes,15);assert.equal(g.steps.length,3);
 assert.match(g.steps[0],/свёклу/);
 g.steps.pop();assert.equal(P.kitchenGuide(name).steps.length,3);
 assert.equal(P.kitchenGuide("Неизвестное блюдо"),null);
 const source=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
 const starters=source.slice(source.indexOf("const recipeStarters="),source.indexOf("function recipeStarterGroups"));
 const catalog=vm.runInNewContext(starters+";recipeStarters");
 assert.equal(catalog.filter(r=>P.kitchenGuide(r.name)).length,118);
 assert.equal(catalog.length,255);
 assert.equal(new Set(catalog.map(r=>r.name)).size,catalog.length);
 for(const r of catalog){const guide=P.kitchenGuide(r.name);if(guide){assert.ok(Number.isInteger(guide.minutes)&&guide.minutes>0);assert.ok(guide.steps.length>=3&&guide.steps.every(step=>typeof step==='string'&&step.length>10));}}
});
test("time filter excludes unknown durations and combines with nutrition and ingredients",()=>{
 const guided=rows.map((r,i)=>({...r,guide:i===2?null:{minutes:[20,10,0,5][i]}}));
 assert.deepEqual(names(P.kitchenMatches(guided,"",{maxMinutes:10})),["Омлет","Рис с овощами"]);
 assert.deepEqual(names(P.kitchenMatches(guided,"рис",{maxMinutes:15,maxEnergy:300})),["Рис с овощами"]);
 assert.deepEqual(names(P.kitchenMatches(guided,"рис",{maxMinutes:5})),[]);
});

test("starter browser combines category, name, and preparation-guide filters",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
 const begin=source.indexOf("const recipeStarters="),end=source.indexOf("function recipeStarterCards(",begin);
 const isolated=vm.createContext({C:{normalize:v=>String(v).toLowerCase().replace(/ё/g,"е")},Plan:P,esc:v=>String(v),num:String});
 const api=vm.runInContext(source.slice(begin,end)+";({catalog:recipeStarters,groups:recipeStarterGroups})",isolated);
 const results=(query,category,guided)=>Array.from(api.groups(query,category,guided).matchAll(/data-index="(\d+)"/g),m=>api.catalog[Number(m[1])]);
 const soups=results("","Супы",true);
 assert.ok(soups.length>=8);
 assert.ok(soups.every(r=>r.group==="Супы"&&P.kitchenGuide(r.name)));
 const filtered=results("треск","Супы",true);
 assert.ok(filtered.length>0&&filtered.every(r=>r.name.toLowerCase().includes("треск")));
 assert.equal(results("несуществующее блюдо","",false).length,0);
 assert.equal(results("","",false).length,api.catalog.length);
});

test("ingredient alternatives preserve reference identity, preparation state and amount",()=>{
 const data=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/src/catalog-data.js"),"utf8"),data);
 const catalog=new Map(data.SytoCatalogRows.map(([sourceId,name,category23,diet,portion,k,p,f,c])=>["sr28-"+sourceId,{id:"sr28-"+sourceId,source:"USDA SR28",sourceId,name,category23,diet,portion,k,p,f,c,unit:"g"}]));
 const get=id=>catalog.get(id);
 const source={product:get("sr28-20010"),grams:150};
 const alternatives=P.kitchenAlternatives(source,get);
 assert.ok(alternatives.length>=5);
 assert.ok(alternatives.every(x=>x.product.id!==source.product.id&&/отвар|готов/.test(x.product.name)));
 const rice=alternatives.find(x=>x.product.id==="sr28-20445");
 assert.ok(rice);
 assert.equal(rice.comparison.amount,150);
 assert.equal(rice.comparison.delta.k,57);
 assert.equal(rice.comparison.before.k,138);
 assert.equal(rice.comparison.after.k,195);
 assert.equal(P.kitchenAlternatives({product:{...source.product,source:"Мой продукт"},grams:150},get).length,0);
 assert.equal(P.kitchenAlternatives(source,()=>null).length,0);
 assert.equal(P.kitchenAlternatives(source,id=>({...get(id),source:"Мой продукт"})).length,0);
 assert.equal(P.kitchenAlternatives(source,id=>({...get(id),unit:"ml"})).length,0);
 assert.equal(source.grams,150);
});
test("comparison does not assume nutrition or convert grams to millilitres",()=>{
 const source={product:{unit:"g",k:100,p:null,f:0,c:10},grams:200};
 const next={unit:"g",k:80,p:8,f:1,c:5};
 const r=P.kitchenSwapCompare(source,next);
 assert.equal(r.delta.k,-40);
 assert.equal(r.delta.p,null);
 assert.equal(r.delta.f,2);
 assert.equal(r.delta.c,-10);
 assert.equal(P.kitchenSwapCompare(source,{...next,unit:"ml"}),null);
 assert.equal(P.kitchenSwapCompare({...source,grams:0},next),null);
 assert.equal(P.kitchenSwapCompare({...source,grams:NaN},next),null);
});

test("family shopping scales snapshots without changing personal diary amounts",()=>{
 const rice={id:"rice",name:"Рис",unit:"g"},milk={id:"milk",name:"Молоко",unit:"ml"};
 const base={date:"2026-12-15",meal:"Обед",id:"2026-12-15|Обед",logged:false,items:[{product:{id:"recipe",name:"Каша",unit:"g"},grams:200,ingredients:[{product:rice,grams:50},{product:milk,grams:100}]}]};
 const second={...base,date:"2026-12-16",id:"2026-12-16|Обед",items:[{product:rice,grams:80}]};
 const slots=[base,second],snapshot=JSON.stringify(slots);
 const result=P.setHouseholdServings(slots,[base],3);
 assert.equal(result.code,"ok");
 assert.equal(P.householdServings(result.slots[0]),3);
 assert.equal(P.householdServings(result.slots[1]),1);
 assert.equal(result.slots[0].items[0].grams,200);
 assert.equal(JSON.stringify(slots),snapshot);
 const shopping=P.shoppingList(result.slots);
 assert.equal(shopping.find(x=>x.key==="rice|g").amount,230);
 assert.equal(shopping.find(x=>x.key==="milk|ml").amount,300);
 const original=P.shoppingChecklist(slots,"period");
 const oldKey=original.entries.find(x=>x.key==="rice|g").checkKey;
 assert.equal(P.shoppingChecklist(result.slots,"period",[oldKey]).done,0);
 const copied=P.transfer(result.slots,result.slots[0],{date:"2026-12-17",meal:"Обед"},"copy");
 assert.equal(copied.code,"ok");
 assert.equal(P.householdServings(copied.slots.at(-1)),3);
 assert.equal(copied.slots.at(-1).items[0].grams,200);
 const reset=P.setHouseholdServings(result.slots,[result.slots[0]],1);
 assert.equal(Object.hasOwn(reset.slots[0],"householdServings"),false);
 assert.equal(P.setHouseholdServings(result.slots,[base],2).code,"stale");
 assert.equal(P.setHouseholdServings(slots,[base],13).code,"invalid");
 assert.equal(P.setHouseholdServings(slots,[base],2.5).code,"invalid");
 const check=plan=>P.validPlan(plan,()=>true,["Обед"],()=>true);
 assert.equal(check({version:1,slots:result.slots,checked:[]}),true);
 assert.equal(check({version:1,slots:[{...base,householdServings:0}],checked:[]}),false);
 assert.equal(check({version:1,slots:[base],checked:[]}),true);
});

test("shopping availability is scoped to exact period and planned quantity",()=>{
 const rice={id:"rice",name:"Рис",unit:"g"},milk={id:"milk",name:"Молоко",unit:"ml"};
 const slot={date:"2026-12-15",meal:"Обед",id:"2026-12-15|Обед",logged:false,householdServings:2,items:[{product:rice,grams:250},{product:milk,grams:100}]};
 const plan={version:1,slots:[slot],checked:[]};
 const before=JSON.stringify(plan.slots);
 const list=(period="2026-12-15")=>P.shoppingChecklist(plan.slots,period,plan.checked,plan.shoppingHome||[]);
 const entry=id=>list().entries.find(x=>x.key===id);
 assert.equal(entry("rice|g").required,500);
 assert.equal(P.markShopping(plan,entry("rice|g"),true),true);
 assert.equal(P.setShoppingHome(plan,entry("rice|g"),200),true);
 assert.equal(entry("rice|g").amount,300);
 assert.equal(entry("rice|g").checked,false);
 assert.equal(plan.checked.length,0);
 assert.equal(P.markShopping(plan,entry("rice|g"),true),true);
 assert.equal(list().purchased.length,1);
 assert.equal(P.setShoppingHome(plan,entry("milk|ml"),250),true);
 assert.equal(entry("milk|ml").atHome,200);
 assert.equal(entry("milk|ml").covered,true);
 assert.equal(list().done,2);
 assert.equal(list().pending.length,0);
 assert.equal(P.markShopping(plan,entry("milk|ml"),true),false);
 assert.equal(list("next-period").pending.length,2);
 const changed=P.shoppingChecklist([{...slot,householdServings:3}],"2026-12-15",plan.checked,plan.shoppingHome);
 assert.equal(changed.pending.length,2);
 assert.equal(changed.entries.find(x=>x.key==="rice|g").amount,750);
 assert.equal(P.setShoppingHome(plan,entry("rice|g"),100),true);
 assert.equal(entry("rice|g").checked,false);
 assert.equal(entry("rice|g").amount,400);
 assert.equal(P.setShoppingHome(plan,entry("rice|g"),-1),false);
 assert.equal(P.setShoppingHome(plan,entry("rice|g"),0),true);
 assert.equal(entry("rice|g").amount,500);
 assert.equal(JSON.stringify(plan.slots),before);
 assert.equal(P.validPlan(plan,()=>true,["Обед"],()=>true),true);
 assert.equal(P.validPlan({...plan,shoppingHome:[{key:"x",amount:-1,purchased:false}]},()=>true,["Обед"],()=>true),false);
});
