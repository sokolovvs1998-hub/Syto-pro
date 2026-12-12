const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/athlete.js");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/athlete-ui.js"),"utf8");
const a=source.indexOf("function athleteRepeatValues("),b=source.indexOf("function athleteRepeatButton(",a);
assert.ok(a>=0&&b>a);
const repeat=new Function("Athlete",source.slice(a,b)+";return athleteRepeatValues;")(SytoAthlete);
const set=(reps,load,kind="work",done=true)=>({reps,load,kind,done,rest:90,rpe:null,rir:null});
test("repeat uses earlier completed same-kind set, not an incomplete set or another kind",()=>{
 const row={mode:"implement",sets:[set(8,60),set(15,20,"warmup"),set(6,70,"work",false),set(10,0,"work",false)]};
 assert.deepEqual(repeat(row,3,null),{reps:8,load:60,origin:"current",date:null});
 assert.equal(repeat(row,0,null),null);
 assert.equal(repeat({mode:"implement",sets:[set(12,20,"warmup"),set(8,50,"work",false)]},1,null),null);
});
test("history fallback preserves measured values and bodyweight mode, not previous effort",()=>{
 const history={date:"2026-12-10",sets:[set(7,40),set(3,100,"work",false)]};
 assert.deepEqual(repeat({mode:"implement",sets:[set(10,0,"work",false)]},0,history),{reps:7,load:40,origin:"history",date:"2026-12-10"});
 assert.deepEqual(repeat({mode:"body",sets:[set(10,0,"work",false)]},0,history),{reps:7,load:0,origin:"history",date:"2026-12-10"});
 assert.equal(repeat({mode:"implement",sets:[set(10,0,"light",false)]},0,history),null);
});
