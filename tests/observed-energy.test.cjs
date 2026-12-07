const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/observed-energy.js");
const O=SytoObservedEnergy;
const profile={...SytoEngine.emptyProfile(),sex:"m",age:35,height:180,weight:90,pal:"light",goal:"maintain",trainFreq:3};
const days=Array.from({length:42},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),complete:true,k:2500,kg:90,creatine:false,sessions:[],unmatched:0}));
const run=(d,p=profile)=>O.assess({profile:p,days:d});
test("stable six-week diary produces rounded intake proxy and no goal recommendation",()=>{
  const r=run(days.map((d,i)=>({...d,k:i%2?2505:2495,kg:90+(i%3-1)*.1})));
  assert.equal(r.code,"observed");assert.equal(r.estimate,2500);
  assert.equal(r.intakeDays,42);assert.equal(r.weightDays,42);
  assert.equal(r.targets,undefined);assert.equal(r.method,"stable-intake-v1");
});
test("insufficient coverage or invalid consecutive dates block estimates",()=>{
  assert.equal(run(days.slice(1)).code,"history");
  assert.equal(run(days.map((d,i)=>i===1?{...d,date:days[0].date}:d)).code,"history");
  assert.equal(run(days.map((d,i)=>i===1?{...d,complete:false}:d)).code,"coverage");
  assert.equal(run(days.map((d,i)=>i%7<3?{...d,kg:null}:d)).code,"coverage");
  assert.equal(run(days.map((d,i)=>i===1?{...d,k:null}:d)).code,"coverage");
});
test("changing weight, heterogeneous intake or sports and creatine are not turned into TDEE",()=>{
  for(const sign of [-1,1]){
    const r=run(days.map((d,i)=>({...d,kg:90+sign*i*.04})));
    assert.equal(r.code,"changing");assert.equal(r.estimate,undefined);
    assert.equal(Math.sign(r.weeklyWeightChange),sign);
  }
  assert.equal(run(days.map((d,i)=>({...d,k:i<7?3000:2500}))).code,"intake");
  assert.equal(run(days.map((d,i)=>i<7?{...d,sessions:[{type:"run",minutes:60,net:400}]}:d)).code,"load");
  assert.equal(run(days.map((d,i)=>i===0?{...d,sessions:[{type:"run",minutes:60,net:null}]}:d)).code,"load");
  assert.equal(run(days.map((d,i)=>i===0?{...d,trainingMarked:true}:d)).code,"load");
  assert.equal(run(days.map((d,i)=>({...d,creatine:i>20}))).code,"supplements");
});
test("stable sports are already included in the observed total and protected profiles excluded",()=>{
  const active=days.map((d,i)=>({...d,sessions:i%7===1?[{type:"run",minutes:60,net:450}]:[]}));
  assert.equal(run(active).estimate,2500);
  for(const p of [{age:17},{age:79},{restricted:true},{goal:"recovery"},{goal:"free"},{weight:45}])assert.equal(run(days,{...profile,...p}).code,"profile");
});
