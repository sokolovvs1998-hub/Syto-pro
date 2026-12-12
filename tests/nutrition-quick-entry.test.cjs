const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const code=src.slice(src.indexOf("function mealDraftFoodItem("),src.indexOf("function storedFoodItem("));
const state={food:[]},catalog={snapshot:p=>({...p})};
const make=history=>new Function("S","historicalPortions","today","C","finite","amountLabel",code+";return {item:mealDraftFoodItem,overview:mealDraftOverview};")(state,history,()=>"2026-12-12",catalog,(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b,r=>r.grams+" "+(r.product.unit||"г"));
test("draft prefill reuses actual historical portion only when allowed",()=>{
 const p={id:"rice",name:"Рис",portion:100};
 let observed;
 const api=make((s,product,date,now)=>{observed={s,product,date,now};return [175];});
 assert.equal(api.item(p,"2026-12-12").grams,175);
 assert.equal(observed.date,"2026-12-12");assert.equal(observed.s,state);
 assert.equal(api.item(p,"2026-12-12",false).grams,100);
 assert.deepEqual(state.food,[]);assert.equal(p.portion,100);
});
test("missing or invalid history falls back to catalog portion",()=>{
 const p={id:"milk",name:"Молоко",portion:200};
 for(const prior of [[],[0],[Infinity],[5001]])assert.equal(make(()=>prior).item(p,"2026-12-12").grams,200);
});
test("quick confirmation shows names and quantities, invalid inputs and remaining items",()=>{
 const api=make(()=>[]);
 const rows=[{product:{name:"Рис"},grams:175},{product:{name:"Молоко",unit:"мл"},grams:200},{product:{name:"Яйцо"},grams:50}];
 assert.equal(api.overview(rows),"Рис · 175 г; Молоко · 200 мл · ещё 1");
 assert.equal(api.overview([{product:{name:"Рис"},grams:0}]),"Рис · уточните количество");
 assert.equal(api.overview([]),"");
});
test("secondary capture is collapsed by default and all previous entry methods are retained",()=>{
 const form=src.slice(src.indexOf("function foodPicker("),src.indexOf("let foodMode",src.indexOf("function foodPicker(")));
 assert.match(form,/<details class="food-details" id="foodOtherMethods">/);
 for(const action of ["scan-food","food-photo-cart","label-food","ocr-open"])assert.ok(form.includes('data-action="'+action+'"'));
 assert.ok(form.indexOf('id="everydayRepeat"')<form.indexOf('id="foodList"'));
 assert.ok(form.includes('id="cartAmountOverview"'));
});

test("meal picker uses a single native confirmation with portion preview at the end",()=>{
 const form=src.slice(src.indexOf("function foodPicker("),src.indexOf("let foodMode",src.indexOf("function foodPicker(")));
 assert.equal((form.match(/type="submit"/g)||[]).length,1);
 assert.match(form,/type="submit" class="btn family-cart-save" id="cartQuickSave" disabled/);
 assert.ok(form.indexOf('id="cartAmountOverview"')>form.indexOf('id="cartRows"'));
 assert.ok(form.includes('class="meal-save signature-cart-overview atelier-cart-overview" data-empty="true"'));
});
