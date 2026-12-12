const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../preview/src/draft-ui.js"),"utf8");
const code=src.slice(src.indexOf("const draftForms"),src.indexOf("function loadScanDraft("));
const MEALS=["Завтрак","Обед","Ужин","Перекус"],validDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const Food={validQuantity:x=>x.quantity===undefined||x.quantity.value===x.grams};
const Plan={slotId:(d,m)=>d+"|"+m,validPlan:p=>p.slots.every(s=>Array.isArray(s.items)&&s.items.length>0)};
const api=new Function("MEALS","validDate","Food","Plan","nutrient",code+";return {select:selectScanDraft,valid:validScanDraftContent};")(MEALS,validDate,Food,Plan,p=>!!p.name);
const now=1800000000000;
const draft=()=>({version:1,saved:now-100,mode:"batchForm",fields:{meal:"Обед"},meal:{meal:"Обед",day:"2026-12-12",ids:[],editing:null,items:[{product:{name:"Рис"},grams:123}],plan:null}});
const pick=(...copies)=>api.select(copies.map(x=>JSON.stringify(x)),now,api.valid);
test("newest structurally broken copy cannot shadow a valid older draft",()=>{
 const good=draft(),bad=draft();bad.saved=now;bad.meal.items=[null];
 assert.deepEqual(pick(bad,good),good);
 bad.meal.items=good.meal.items;bad.meal.day="invalid";
 assert.deepEqual(pick(bad,good),good);
 bad.meal.day=good.meal.day;bad.meal.ids=null;
 assert.deepEqual(pick(bad,good),good);
});
test("unfinished portion remains recoverable; malformed quantity and fields do not",()=>{
 const d=draft();d.meal.items[0].grams=0;
 assert.deepEqual(pick(d),d);
 d.meal.items[0].grams=-1;assert.equal(pick(d),null);
 d.meal.items[0].grams=100;d.meal.items[0].quantity={value:80};assert.equal(pick(d),null);
 delete d.meal.items[0].quantity;d.fields.meal={};assert.equal(pick(d),null);
});
test("scan and recipe drafts validate nested return state and recipe rows",()=>{
 const d=draft();d.mode="scanForm";d.fields={code:"123"};assert.deepEqual(pick(d),d);
 d.meal.plan={date:"2026-12-13",meal:"Обед"};assert.equal(pick(d),null);
 const recipe={version:1,saved:now,mode:"recipeForm",fields:{title:"Суп"},recipe:{id:null,items:[{product:{name:"Морковь"},grams:0}]}};
 assert.deepEqual(pick(recipe),recipe);
 recipe.recipe.items=[{product:null,grams:100}];assert.equal(pick(recipe),null);
});
