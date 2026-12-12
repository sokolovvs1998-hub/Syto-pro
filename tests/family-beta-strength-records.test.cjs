const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/athlete.js");
const set=(reps,load,done=true,kind="work")=>({reps,load,done,kind,rest:90,rpe:null,rir:null});
test("dated records exclude warmups, unchecked, invalid and future sets",()=>{
 const rows=[{date:"2026-12-10",sets:[set(8,60),set(20,100,true,"warmup"),set(20,200,false),set(null,300)]},{date:"2026-12-11",sets:[set(6,65),set(8,60)]},{date:"2026-12-12",sets:[set(30,300)]}];
 const r=SytoAthlete.strengthRecords(rows,"implement","reps","2026-12-11");
 assert.equal(r.sets,3);assert.deepEqual(r.bestLoad,{value:65,date:"2026-12-11"});assert.deepEqual(r.bestReps,{value:8,date:"2026-12-11"});assert.deepEqual(r.daily,[{date:"2026-12-10",value:60},{date:"2026-12-11",value:65}]);
});
test("assistance, bodyweight, timed sets and empty data retain distinct semantics",()=>{
 const rows=[{date:"2026-12-10",sets:[set(30,20),set(45,30)]}];
 for(const mode of ["assist","body"]){const r=SytoAthlete.strengthRecords(rows,mode,"seconds","2026-12-11");assert.equal(r.bestLoad,null);assert.equal(r.metric,"seconds");assert.equal(r.daily[0].value,45);}
 const r=SytoAthlete.strengthRecords([],"implement","reps","2026-12-11");assert.equal(r.bestReps,null);assert.equal(r.bestLoad,null);assert.deepEqual(r.daily,[]);
});
