const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/body-sport-analytics.js");
const B=SytoBodySport;
const set=(kind,load,reps,done=true)=>({kind,load,reps,done});
const ex=(mode,unit,sets)=>({exerciseId:"press",name:"Жим",muscle:"Грудь",mode,unit,sets});
const w={date:"2026-01-01",minutes:60,athlete:{version:1,rpe:7},exercises:[ex("implement","reps",[set("warmup",40,10),set("work",70,8),set("work",80,6,false)]),ex("added","reps",[set("work",10,8)]),ex("assist","reps",[set("work",30,10)]),ex("implement","seconds",[set("work",20,30)])]};
test("composition is paired, never assumes missing or equates lean mass with muscle",()=>{
 assert.deepEqual(B.composition(90,20),{fatMass:18,leanMass:72});
 for(const args of [[null,20],[90,null],[90,0]])assert.deepEqual(B.composition(...args),{fatMass:null,leanMass:null});
 const change=B.change([{date:"2026-01-03",values:{x:3}},{date:"2026-01-02",values:{x:null}},{date:"2026-01-01",values:{x:1}}],"x");
 assert.equal(change.delta,2);assert.equal(change.count,2);assert.equal(change.first.date,"2026-01-01");
});
test("working sets and load modes are distinct; legacy excluded",()=>{
 const a=B.training([w,{date:"2026-01-02",minutes:20,sets:3,reps:10,load:50}]);
 assert.equal(a.implementVolume,560);assert.equal(a.addedVolume,80);assert.equal(a.workSets,4);assert.equal(a.timedSets,1);assert.equal(a.legacy,1);
 assert.equal(a.exercises.length,4);assert.equal(a.muscles[0].sets,4);
 assert.equal(a.exercises.find(e=>e.mode==="implement"&&e.unit==="reps").best.load,70);
 assert.equal(B.training([]).implementVolume,null);
});
test("discipline summaries use only matching recorded distance, ice time and RPE",()=>{
 const a=B.training([w,{date:"2026-01-03",minutes:90,details:{type:"hockey",ice:40,rpe:8}},{date:"2026-01-04",minutes:30,details:{type:"run",distance:5}},{date:"2026-01-05",minutes:40,details:{type:"run"}}]);
 assert.equal(a.rpeLoad,1140);assert.equal(a.rpeSessions,2);
 const run=a.disciplines.find(d=>d.type==="run");
 assert.equal(run.minutes,70);assert.equal(run.distanceCount,1);assert.equal(run.pace,6);
 assert.equal(a.disciplines.find(d=>d.type==="hockey").ice,40);
});
test("50,000 strength sessions use one pass and preserve independent exercise variants",()=>{
 const a=B.training(Array.from({length:50000},()=>w));
 assert.equal(a.workSets,200000);assert.equal(a.implementVolume,28000000);assert.equal(a.exercises.length,4);assert.equal(a.exercises[0].days,1);
});

test("body measurement journal compares only prior observations of same metric in period",()=>{
 const rows=[
 {date:"2026-12-05",values:{weight:92}},
 {date:"2026-12-10",values:{weight:90,fat:20,waist:91}},
 {date:"2026-12-11",values:{waist:90,fat:0}},
 {date:"2026-12-12",values:{weight:89,waist:89}},
 {date:"2026-12-13",values:{weight:88,fat:19}}
 ];
 const before=JSON.stringify(rows),r=B.bodyTrend(rows,{end:"2026-12-12",days:7});
 assert.equal(r.history.length,3);assert.equal(r.history[0].date,"2026-12-12");
 assert.deepEqual(r.history[0].changes.weight,{date:"2026-12-10",delta:-1});
 assert.deepEqual(r.history[0].changes.waist,{date:"2026-12-11",delta:-1});
 assert.equal(r.history[2].changes.weight,null);
 assert.equal(r.history[0].values.fatMass,undefined);assert.equal(r.history[1].values.fat,undefined);
 assert.equal(r.history[2].values.fatMass,18);assert.equal(r.history[2].values.leanMass,72);
 assert.equal(JSON.stringify(rows),before);
 assert.deepEqual(B.bodyTrend([],{end:"2026-12-12",days:7}).history,[]);
});
test("body history handles full annual period and same-day paired composition",()=>{
 const rows=Array.from({length:366},(_,i)=>({date:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),values:{weight:80,fat:25}}));
 const r=B.bodyTrend(rows,{end:"2024-12-31",days:366});
 assert.equal(r.history.length,366);assert.equal(r.history[0].changes.fatMass.delta,0);
 assert.equal(r.history.at(-1).changes.leanMass,null);
});
