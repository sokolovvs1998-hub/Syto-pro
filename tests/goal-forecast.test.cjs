const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/goal-forecast.js");
const F=SytoForecast;
const profile={...SytoEngine.emptyProfile(),sex:"m",age:35,height:180,weight:92,pal:"light",goal:"lose",targetWeight:88};
const days=Array.from({length:28},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),kg:92-i*.06,creatine:false}));
const run=(d=days,p=profile)=>F.assess({profile:p,days:d});
test("bounded trend is a read-only scenario with conservative range",()=>{
  const r=run();assert.equal(r.code,"scenario");
  assert.ok(r.earliest<r.latest&&r.latest<=12);
  assert.ok(Math.abs(r.rate+.42)<1e-8);
  assert.equal(r.targets,undefined);
  assert.equal(run(days,{...profile,targetWeight:70}).code,"horizon");
  assert.equal(run(days.map((d,i)=>({...d,kg:90+i*.035})),{...profile,goal:"gain",targetWeight:92}).code,"scenario");
});
test("insufficient, inconsistent or excessive trends do not yield a date",()=>{
  assert.equal(run(days.slice(1)).code,"history");
  assert.equal(run(days.map((d,i)=>i===1?{...d,date:days[0].date}:d)).code,"history");
  assert.equal(run(days.map((d,i)=>({...d,kg:i%7<4?null:d.kg}))).code,"coverage");
  assert.equal(run(days.map(d=>({...d,kg:92}))).code,"direction");
  assert.equal(run(days.map((d,i)=>({...d,kg:92+i*.06}))).code,"direction");
  assert.equal(run(days.map((d,i)=>({...d,kg:92-i*.18})),{...profile,targetWeight:85}).code,"rapid");
  assert.equal(run(days.map((d,i)=>({...d,kg:i>=14&&i<21?91.45:d.kg}))).code,"variable");
  assert.equal(run(days.map((d,i)=>({...d,creatine:i>14}))).code,"supplements");
});
test("protected profiles, unsuitable targets and already-near goals do not extrapolate",()=>{
  for(const p of [{age:17},{age:79},{restricted:true},{goal:"maintain"},{goal:"recovery"}])assert.equal(run(days,{...profile,...p}).code,"profile");
  assert.equal(run(days,{...profile,targetWeight:null}).code,"target");
  assert.equal(run(days,{...profile,targetWeight:50}).code,"targetRange");
  assert.equal(run(days,{...profile,targetWeight:90.6}).code,"near");
  assert.equal(run(days,{...profile,targetWeight:95}).code,"past");
});
