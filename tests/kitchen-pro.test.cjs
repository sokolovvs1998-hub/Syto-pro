const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const scope=vm.createContext({SytoFoodDetail:{},SytoCatalog:{normalize:v=>String(v).toLowerCase().replace(/ё/g,"е")}});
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
