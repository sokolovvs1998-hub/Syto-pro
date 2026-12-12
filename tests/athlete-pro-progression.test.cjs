const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/exercise-catalog.js");require("../preview/src/athlete.js");
const A=SytoAthlete;
test("new set preserves planned fields but never observed effort",()=>{
 const original={...A.blankSet(),reps:8,load:60,rir:2,rpe:8,done:true};
 const next=A.freshSet(original);
 assert.deepEqual(next,{...original,rir:null,rpe:null,done:false});assert.equal(original.rir,2);
 const row=A.exerciseRow(SytoExercises.exercises.find(e=>e.id==="bench-press"));
 row.sets=[original];const draft=A.makeDraft("test","2026-12-12","Зал",[row],1000);
 assert.equal(draft.exercises[0].sets[0].rir,null);assert.equal(row.sets[0].done,true);
 assert.equal(A.setRepRange(row,6,10),true);assert.deepEqual(A.repRange(row),{min:6,max:10});
 for(const range of [[12,8],[0,8],[1,101],[3.5,5]])assert.equal(A.setRepRange(row,...range),false);
 assert.equal(A.setRepRange({...row,unit:"seconds"},5,10),false);
 assert.equal(row.sets[0].load,60);assert.equal(row.sets[0].done,true);
});
test("progression evidence only includes recent distinct observed work dates",()=>{
 const set=(reps=10,load=60,extra={})=>({...A.blankSet(),reps,load,done:true,...extra});
 const rows=[{date:"2026-12-11",sets:[set(10,60,{rir:3}),set(12,60,{rpe:9}),set(8,20,{kind:"warmup"}),set(12,99,{done:false})]},{date:"2026-12-11",sets:[set(8,55)]},{date:"2026-12-08",sets:[set(10,60,{rir:2})]},{date:"2026-12-01",sets:[set()]},{date:"2026-12-13",sets:[set(100,100)]}];
 const before=JSON.stringify(rows),opt={asOf:"2026-12-12",min:8,max:10};
 const result=A.progressionEvidence(rows,opt);
 assert.deepEqual(result[0],{date:"2026-12-11",count:3,total:30,loadMin:55,loadMax:60,effort:2,hard:1,atTarget:2});
 assert.equal(result[1].date,"2026-12-08");assert.equal(result.length,2);
 assert.equal(A.progressionEvidence(rows,{...opt,mode:"body"})[0].loadMin,null);
 assert.equal(A.progressionEvidence(rows,{...opt,unit:"seconds"})[0].atTarget,null);
 assert.deepEqual(A.progressionEvidence(rows,{...opt,asOf:"bad"}),[]);
 assert.equal(JSON.stringify(rows),before);
});