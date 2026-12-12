const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const code=src.slice(src.indexOf("function normalizeMealSearchContext("),src.indexOf("function cartSelectionText("));
const categories={all:"Все",dairy:"Молочные",meat:"Мясо"};
function setup(){
 const fields={foodSearch:{value:""},foodCategory23:{value:"all"}},queries=[];
 return {...new Function("$","catLabels23","filterFood","let foodMode='all',foodCategory23='all';"+code+";return {normalize:normalizeMealSearchContext,capture:mealSearchContext,restore:restoreMealSearchContext};")(selector=>fields[selector.slice(1)],categories,q=>queries.push(q)),fields,queries};
}
test("old draft and invalid search values safely fall back to defaults",()=>{
 const api=setup(),defaults={query:"",mode:"all",category:"all"};
 assert.deepEqual(api.normalize(undefined),defaults);
 assert.deepEqual(api.normalize({query:42,mode:"invalid",category:"constructor"}),defaults);
 assert.equal(api.normalize({query:"x".repeat(1000)}).query.length,500);
});
test("restore and recapture query, filter and category without any diary operations",()=>{
 const api=setup(),saved={query:"Молоко 2,5%",mode:"fav",category:"dairy"};
 api.restore(saved);
 assert.equal(api.fields.foodSearch.value,saved.query);assert.equal(api.fields.foodCategory23.value,"dairy");
 assert.deepEqual(api.queries,[saved.query]);assert.deepEqual(api.capture(),saved);
 api.restore(undefined);assert.deepEqual(api.capture(),{query:"",mode:"all",category:"all"});
});
