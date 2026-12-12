const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root={SytoFoodDetail:{},SytoCatalog:{normalize:v=>String(v||"").toLowerCase().replaceAll("ё","е").replace(/[^а-яa-z0-9]+/g," ").trim()}};
new Function("globalThis",fs.readFileSync(path.join(__dirname,"../preview/src/meal-plan.js"),"utf8"))(root);
const P=root.SytoMealPlan;
const recipes=[{name:"Омлет",ingredients:["Яйцо куриное","Помидор","Молоко"]},{name:"Яичница",ingredients:["Яйцо куриное","Помидор"]},{name:"Рис",ingredients:["Рис варёный"]}];
test("one-off ingredient finder orders exact ingredient-name coverage before partial matches",()=>{
 const before=JSON.stringify(recipes),r=P.recipeMatches(recipes,"яйца, томаты");
 assert.equal(r.length,2);assert.equal(r[0].name,"Яичница");assert.deepEqual(r[0].missing,[]);
 assert.deepEqual(r[1].missing,["Молоко"]);assert.equal(JSON.stringify(recipes),before);
});
test("empty, duplicated and unrelated terms do not create false results",()=>{
 assert.deepEqual(P.ingredientTerms(" РИС, рис; "),["рис"]);
 assert.deepEqual(P.recipeMatches(recipes,""),[]);assert.deepEqual(P.recipeMatches(recipes,"сыр"),[]);
 assert.deepEqual(P.recipeMatches([{name:"Десерт",ingredients:["Сырник"]}],"сыр"),[]);
});
test("Russian aliases recognize common ingredient forms, not quantities or readiness",()=>{
 const r=P.recipeMatches([{name:"Обед",ingredients:["Куриное филе","Картофель отварной","Морковь"]}],"курица, картошка");
 assert.equal(r[0].found.length,2);assert.deepEqual(r[0].missing,["Морковь"]);
});
