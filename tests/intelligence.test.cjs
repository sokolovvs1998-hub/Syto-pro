const test = require("node:test");
const assert = require("node:assert/strict");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/intelligence.js");
const E=globalThis.SytoEngine, P=globalThis.SytoPersonal, I=globalThis.SytoIntelligence;
const profile={...E.emptyProfile(),sex:"m",age:35,height:184,weight:115,pal:"light",goal:"lose",trainFreq:3};
const targets=P.macros(profile);
const days=Array.from({length:28},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),complete:true,k:targets.k,kg:115,goal:targets.k,actual:{k:targets.k,p:120},target:targets,sessions:[{type:"run",minutes:20}],minutes:20,planned:0,unmatched:0,sleep:7}));
const ctx={profile,days,targets,entry:{source:"estimated",basis:I.basis(profile)}};
test("adaptation uses real calculation only with eligible source and four stable weeks",()=>{
  assert.equal(I.assess(ctx).code,"proposal");
  assert.ok(I.assess(ctx).proposal.targets.k<targets.k);
  for(const entry of [{source:"manual",basis:I.basis(profile)}, {}, null])assert.equal(I.assess({...ctx,entry}).code,"manual");
  assert.equal(I.assess({...ctx,profile:{...profile,pal:"low"}}).code,"manual");
  assert.equal(I.assess({...ctx,recentAdjustment:true}).code,"recent");
  assert.equal(I.assess({...ctx,supplementsChanged:true}).code,"supplements");
});
test("incomplete diary, variable targets, unmatched plans and changed sports prevent adjustment",()=>{
  for(const [code,mutate] of [
    ["history",(d,i)=>i===1?{...d,date:days[0].date}:d],
    ["coverage",(d,i)=>({...d,complete:i%7>2})],
    ["variable",(d,i)=>i===0?{...d,goal:targets.k+100}:d],
    ["planned",(d,i)=>i===0?{...d,unmatched:1}:d],
    ["load",(d,i)=>i<7?{...d,sessions:[{type:"hockey",minutes:20}]}:d]
  ])assert.equal(I.assess({...ctx,days:days.map(mutate)}).code,code);
  assert.equal(I.assess({...ctx,profile:{...profile,restricted:true}}).code,"profile");
  assert.equal(I.assess({...ctx,profile:{...profile,age:17}}).code,"profile");
});
test("weekly report pairs actual with historical goals and preserves unknown data",()=>{
  const w=I.weekly(days.slice(0,7).map((d,i)=>i===0?{...d,complete:false,actual:{k:500}}:d));
  assert.equal(w.complete,6);
  assert.equal(w.nutrients.k.mean,targets.k);
  assert.equal(w.nutrients.k.paired,6);
  assert.equal(w.nutrients.f.mean,null);
  assert.equal(w.weight.count,7);
});
test("profile sport alone cannot prefill a daily training addition",()=>{
  assert.equal(P.workoutCarbs({...profile,sports:"хоккей",sessionMinutes:90},[],targets),null);
  const session={energy:{type:"hockey",minutes:60}};
  assert.ok(P.workoutCarbs(profile,[session],targets)>0);
});
