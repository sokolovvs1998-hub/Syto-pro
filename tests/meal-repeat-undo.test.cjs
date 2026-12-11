const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const a=code.indexOf("let repeatMealState,mealReplacementUndo"),b=code.indexOf("function recentMealDates",a);
assert.ok(a>=0&&b>a);
function setup(){
 return new Function(`let cart=[],form={elements:{meal:{value:"Обед"}}},saved=0,renders=0;
 const $=()=>form,renderCart=()=>renders++,rememberScanDraft=()=>saved++;
 const storedFoodItem=({product,grams,quantity})=>({product,grams,...(quantity?{quantity}:{})});
 `+code.slice(a,b)+`;return {replace:replaceMealCart,undo:undoMealReplacement,current:currentMealUndo,get:()=>({cart,meal:form.elements.meal.value,saved,renders}),seed:items=>cart=items,edit:n=>cart[0].grams=n,newForm:()=>form={elements:{meal:{value:"Обед"}}}};`)();
}
test("repeat or template replaces only draft, preserves product snapshots and restores original record IDs and meal",()=>{
 const h=setup(),old={recordId:"existing",grams:190,product:{id:"rice",k:130}},source={id:"past",grams:175,product:{id:"rice",k:120}};
 h.seed([old]);h.replace([source],"Завтрак");
 assert.equal(h.get().cart[0].recordId,undefined);
 assert.equal(h.get().cart[0].grams,175);
 assert.equal(h.get().meal,"Завтрак");
 assert.notEqual(h.get().cart[0].product,source.product);
 assert.equal(h.get().saved,1);
 h.undo();
 assert.deepEqual(h.get().cart,[old]);assert.equal(h.get().meal,"Обед");assert.equal(h.get().saved,2);assert.equal(h.current(),null);
 assert.equal(source.grams,175);
});
test("undo cannot overwrite later edits or a newly opened form",()=>{
 const h=setup(),row={grams:175,product:{id:"rice"}};
 h.seed([{...row,grams:190}]);h.replace([row],"Обед");h.edit(200);
 assert.equal(h.current(),null);h.undo();assert.equal(h.get().cart[0].grams,200);
 h.replace([row],"Обед");h.newForm();assert.equal(h.current(),null);h.undo();assert.equal(h.get().cart[0].grams,175);
});
