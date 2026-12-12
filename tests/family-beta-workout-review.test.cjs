const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/athlete.js");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/athlete-ui.js"),"utf8");
const a=source.indexOf("function workoutReviewRows("),b=source.indexOf("function workoutReviewCards(",a);
assert.ok(a>=0&&b>a);
const rows=new Function("Athlete",source.slice(a,b)+";return workoutReviewRows;")(SytoAthlete);
const set=(reps,load,done)=>({reps,load,done,kind:"work",rest:90,rpe:null,rir:null});
test("review retains actual completed set numbers and separates load semantics",()=>{
 const result=rows({exercises:[{name:"Жим",mode:"implement",unit:"reps",sets:[set(8,60,true),set(8,60,false),set(6,65,true)]},{name:"Планка",mode:"body",unit:"seconds",sets:[set(30,0,true)]},{name:"Присед",mode:"implement",unit:"reps",sets:[set(10,30,false)]}]});
 assert.equal(result.length,2);assert.equal(result[0].total,3);
 assert.deepEqual(result[0].sets.map(s=>[s.index,s.reps,s.load]),[[1,8,60],[3,6,65]]);
 assert.equal(result[1].unit,"seconds");assert.equal(result[1].mode,"body");
});
test("review does not present invalid completed values as results",()=>{
 assert.deepEqual(rows({exercises:[{name:"Жим",mode:"implement",unit:"reps",sets:[set(null,60,true),set(8,null,true)]}]}),[]);
});
