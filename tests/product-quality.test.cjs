const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/meal-plan.js");
const P=SytoMealPlan;
test("plan edit snapshot must match exactly, including an originally empty slot",()=>{
 const a={id:"2026-03-01|Обед",date:"2026-03-01",meal:"Обед",logged:false,items:[{grams:100,product:{name:"Рис"}}]};
 assert.equal(P.sameSlot(undefined,undefined),true);
 assert.equal(P.sameSlot(null,undefined),true);
 assert.equal(P.sameSlot(undefined,a),false);
 assert.equal(P.sameSlot(a,undefined),false);
 assert.equal(P.sameSlot(a,structuredClone(a)),true);
 assert.equal(P.sameSlot(a,{...a,logged:true}),false);
 assert.equal(P.sameSlot(a,{...a,items:[{...a.items[0],grams:200}]}),false);
});
