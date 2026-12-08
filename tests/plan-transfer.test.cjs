const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/meal-plan.js");
const P=SytoMealPlan;
const date="2026-12-08",destination={date:"2026-12-09",meal:"Ужин"};
function source(logged=false){return {date,meal:"Обед",id:P.slotId(date,"Обед"),logged,items:[{grams:125,product:{name:"Рис",k:130,fib:null},quantity:{unit:"g",value:125},ingredients:[{grams:50,product:{name:"Рис сухой"}}]}]};}
test("copy and move preserve nested snapshots and never log the destination",()=>{
 const a=source(),before=JSON.stringify(a);
 const copy=P.transfer([a],a,destination,"copy");
 assert.equal(copy.code,"ok");assert.equal(copy.slots.length,2);
 assert.deepEqual(copy.slots[1].items,a.items);assert.notEqual(copy.slots[1].items,a.items);
 copy.slots[1].items[0].ingredients[0].grams=10;
 assert.equal(JSON.stringify(a),before);
 const move=P.transfer([a],a,destination,"move");
 assert.equal(move.slots.length,1);assert.equal(move.slots[0].id,P.slotId(destination.date,destination.meal));
 assert.equal(move.slots[0].logged,false);
});
test("reject occupied, changed and logged move; permit copying logged source",()=>{
 const a=source(),b=source(true);
 const c=P.transfer([a],a,destination,"copy").slots[1];
 assert.equal(P.transfer([a,c],a,destination,"move").code,"occupied");
 assert.equal(P.transfer([a],a,destination,"copy",true).code,"occupied");
 assert.equal(P.transfer([b],a,destination,"copy").code,"stale");
 assert.equal(P.transfer([b],b,destination,"move").code,"logged");
 assert.equal(P.transfer([b],b,destination,"copy").slots[1].logged,false);
 assert.equal(P.transfer([a],a,a,"copy").code,"same");
});

test("copy a full menu preserves snapshots and rejects occupied or changed days atomically",()=>{
 const source=[
   {date:"2026-03-01",id:"2026-03-01|Завтрак",meal:"Завтрак",logged:true,items:[{product:{name:"Рецепт",k:123},grams:175}]},
   {date:"2026-03-01",id:"2026-03-01|Ужин",meal:"Ужин",logged:false,items:[{product:{name:"Рис",k:105},grams:140}]},
 ];
 const copied=P.copyDay(source,source,"2026-03-02");
 assert.equal(copied.code,"ok");
 assert.deepEqual(copied.slots.slice(2).map(slot=>slot.items),source.map(slot=>slot.items));
 assert.ok(copied.slots.slice(2).every(slot=>!slot.logged));
 copied.slots[2].items[0].grams=999;
 assert.equal(source[0].items[0].grams,175);
 assert.equal(P.copyDay(copied.slots,source,"2026-03-02").code,"occupied");
 assert.equal(P.copyDay(source,source,"2026-03-02",true).code,"occupied");
 assert.equal(P.copyDay(source.slice(0,1),source,"2026-03-02").code,"stale");
 assert.equal(source.length,2);
});
