const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/athlete.js");
const A=SytoAthlete;
test("rest adjustments are bounded and do not modify exercise time or pause",()=>{
 const d={restUntil:10000,paused:5000,started:1000,pausedMs:0};
 assert.equal(A.adjustRest(d,30,8000),true);assert.equal(d.restUntil,40000);
 assert.equal(A.adjustRest(d,30,50000),true);assert.equal(d.restUntil,80000);
 assert.equal(A.adjustRest(d,3600,50000),true);assert.equal(d.restUntil,3650000);
 assert.equal(A.adjustRest(d,0,50000),true);assert.equal(d.restUntil,null);
 assert.equal(A.adjustRest(d,30,50000),false);
 assert.equal(d.paused,5000);assert.equal(A.elapsed(d,50000),4000);
});
test("next incomplete set and counts are independent of set type and exercise order",()=>{
 const d={exercises:[{sets:[{done:true},{done:false}]},{sets:[{done:true}]}]};
 assert.deepEqual(A.progress(d),{total:3,done:2,exercises:2,next:{i:0,j:1}});
 d.exercises[0].sets[1].done=true;
 assert.equal(A.progress(d).next,null);
 assert.deepEqual(A.progress({exercises:[]}),{total:0,done:0,exercises:0,next:null});
});
