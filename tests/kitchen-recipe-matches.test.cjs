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

test("quick selections toggle without retaining duplicates or requiring a pantry",()=>{
 assert.equal(P.toggleIngredient("рис, яйца","Рис"),"яйца");
 assert.equal(P.toggleIngredient("рис, яйца","Картофель"),"рис, яйца, картофель");
 assert.equal(P.toggleIngredient("","Молоко"),"молоко");
 assert.equal(P.toggleIngredient("молоко","Молоко"),"");
 assert.equal(P.ingredientTerms(P.toggleIngredient(Array.from({length:30},(_,i)=>"продукт "+i).join(","),"рис")).length,30);
});
test("full and near filters preserve ranking and never modify results",()=>{
 const rows=[{missing:[]},{missing:["молоко"]},{missing:["рис","лук"]},{missing:["рис","лук","сыр"]}];
 const before=JSON.stringify(rows);
 assert.deepEqual(P.filterRecipeMatches(rows,"complete"),rows.slice(0,1));
 assert.deepEqual(P.filterRecipeMatches(rows,"near"),rows.slice(0,3));
 assert.deepEqual(P.filterRecipeMatches(rows),rows);assert.equal(JSON.stringify(rows),before);
});
test("chicken meat is not a match for chicken eggs",()=>{
 assert.deepEqual(P.recipeMatches([{name:"Омлет",ingredients:["Яйцо куриное"]}],"курица"),[]);
 assert.equal(P.recipeMatches([{name:"Курица",ingredients:["Куриное филе"]}],"курица").length,1);
 assert.equal(P.recipeMatches([{name:"Омлет",ingredients:["Яйцо куриное"]}],"яйца").length,1);
});
