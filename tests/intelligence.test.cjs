const test = require("node:test");
const assert = require("node:assert/strict");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/intelligence.js");
const E=globalThis.SytoEngine, P=globalThis.SytoPersonal, I=globalThis.SytoIntelligence;
const profile={...E.emptyProfile(),sex:"m",age:35,height:184,weight:115,pal:"light",goal:"lose",trainFreq:3};
const targets=P.macros(profile);
const days=Array.from({length:28},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),complete:true,k:targets.k,kg:115,baseGoal:targets.k,goal:targets.k,actual:{k:targets.k,p:120},target:targets,sessions:[{type:"run",minutes:20}],minutes:20,planned:0,unmatched:0,sleep:7}));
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

test("confirmed modest varying training-day goals are paired; stale and excessive plans are blocked",()=>{
  const varying=days.map((d,i)=>i%7===1||i%7===4?{...d,goal:targets.k+160,k:targets.k+160,planValid:true}:d);
  const a=I.assess({...ctx,days:varying});
  assert.equal(a.code,"proposal");
  assert.equal(a.proposal.meanActual,a.proposal.meanGoal);
  assert.equal(I.assess({...ctx,days:varying.map((d,i)=>i===1?{...d,planValid:false}:d)}).code,"variable");
  assert.equal(I.assess({...ctx,days:varying.map((d,i)=>i===1?{...d,goal:targets.k+400}:d)}).code,"variable");
  assert.equal(I.assess({...ctx,days:varying.map((d,i)=>i===1?{...d,sessions:[]}:d)}).code,"variable");
  assert.equal(I.assess({...ctx,days:varying.map((d,i)=>i%7===1||i%7===4?{...d,complete:false}:d)}).code,"variable");
});
test("weekly dietary deviations cannot cancel each other to trigger an adjustment",()=>{
  const d=days.map((d,i)=>({...d,k:d.k+(i<7?400:i<14?-400:0)}));
  assert.equal(I.assess({...ctx,days:d}).code,"stable");
});
test("strength comparison uses independent dates, identical reps and mode, excludes warmups",()=>{
  const workout=(date,load,reps=8,mode="implement",id="bench")=>({date,athlete:{version:1},exercises:[{exerciseId:id,name:"Жим",unit:"reps",mode,sets:[{load,reps,kind:"work",done:true},{load:999,reps,kind:"warmup",done:true}]}]});
  const data=[workout("2026-01-03",60),workout("2026-01-05",70),workout("2026-01-17",70),workout("2026-01-20",80),workout("2026-01-20",70),workout("2026-01-21",100,5),workout("2026-01-21",100,8,"added"),workout("2026-01-22",100,8,"implement","other")];
  const result=I.strengthChanges(data,"2026-01-28");
  assert.equal(result.length,1);
  assert.deepEqual([result[0].previous,result[0].current,result[0].delta,result[0].previousDays,result[0].currentDays],[65,75,10,2,2]);
  assert.deepEqual(I.strengthChanges(data.filter(w=>w.date!=="2026-01-17"),"2026-01-28"),[]);
});

test("30-day report counts missing observations without imputing values", () => {
  const month = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
    complete: i < 12,
    actual: i < 13 ? { k: 1800 } : null,
    target: { k: i < 6 ? 1800 : 2100 },
    kg: i < 11 ? 115 : null,
    sleep: i < 12 ? 7 : null,
  }));
  const result = I.review(month, 30);
  assert.equal(result.minimum, 12);
  assert.equal(result.logged, 13);
  assert.equal(result.complete, 12);
  assert.equal(result.nutrients.k.actual, 1800);
  assert.equal(result.nutrients.k.target, 1950);
  assert.equal(result.weight.mean, null);
  assert.equal(result.sleep.mean, 7);
  assert.equal(I.review(month.slice(1), 30), null);
});

require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/food-detail.js");

test("food habits separate confirmed days, complete nutrients, recorded training and meal shares", () => {
  const meals = ["Завтрак", "Ужин"];
  const food = (id, meal, extras) => ({meal, grams: 100, product: {id, name: id, category23: "veg", k:100, p:10, fib:2, extras}});
  const rows = days.slice(0,7).map((d,i)=>({
    date: d.date, training: i<3, complete: i<6, supplements: [],
    food: [food("morning", meals[0], {sodium:120}), food("morning", meals[0], {sodium:120}),
           food(i<6 ? "dinner" : "unconfirmed", meals[1], i<3 ? {sodium:0} : {})],
  }));
  const report = I.foodHabits(rows, 7, meals);
  assert.equal(report.days, 6);
  assert.equal(report.distinct, 2);
  assert.equal(report.products.find(p=>p.name==="morning").days, 6);
  assert.deepEqual(report.categories, [{key:"veg",days:6}]);
  assert.equal(report.nutrients.sodium.days, 3);
  assert.equal(report.nutrients.sodium.known, 15);
  assert.equal(report.nutrients.sodium.entries, 18);
  assert.equal(report.nutrients.sodium.mean, 240);
  assert.equal(report.nutrients.vitD.mean, null);
  assert.equal(report.meals[0].k.mean, 2/3);
  assert.equal(report.groups.training.k.mean, 300);
  assert.equal(report.groups.other.days, 3);
  rows[3].food[0].product.p = null;
  assert.equal(I.foodHabits(rows, 7, meals).groups.other.p.mean, null);
});

test("training context joins only enabled modules, retains missing observations and matches scheduled workout IDs",()=>{
 const input={planned:[{id:"a"},{id:"b"}],sessions:[{athlete:{slot:"a"}},{athlete:{slot:"a"}},{athlete:{slot:"unrelated"}}],
 actual:{k:1400,p:null},target:{k:2200,p:140},dayPlan:true,stale:true,
 sleep:{value:7.25,kind:"device"},meals:[{items:[{}]},{items:[]}],closed:false};
 const before=JSON.stringify(input);
 const c=I.trainingContext(input,["athlete","nutrition","recovery","kitchen"]);
 assert.deepEqual(c.training,{scheduled:2,linked:1,sessions:3,active:false,marked:false});
 assert.equal(c.nutrition.k,1400);assert.equal(c.nutrition.p,null);assert.equal(c.nutrition.stale,true);
 assert.equal(c.recovery.sleep,7.25);assert.equal(c.recovery.source,"device");
 assert.equal(c.kitchen.plannedMeals,1);
 const independent=I.trainingContext(input,["athlete","recovery"]);
 assert.equal(independent.nutrition,undefined);assert.equal(independent.kitchen,undefined);
 assert.equal(I.trainingContext(input,["athlete"]),null);
 assert.equal(I.trainingContext(input,["nutrition","recovery"]),null);
 assert.equal(I.trainingContext({},["athlete","recovery"]),null);
 const future=I.trainingContext({...input,future:true},["athlete","nutrition","recovery"]);
 assert.equal(future.recovery.sleep,null);assert.equal(future.nutrition.k,null);assert.equal(future.nutrition.target,2200);
 const conflict=I.trainingContext({...input,sleep:{value:7,kind:"device",conflict:true}},["athlete","recovery"]);
 assert.equal(conflict.recovery.sleep,null);assert.equal(conflict.recovery.conflict,true);
 assert.equal(JSON.stringify(input),before);
});

test("assistant actions are limited, evidence based and restricted to selected modules",()=>{
 const input={today:true,active:true,dayPlanStale:true,sleepConflict:true,recorded:true,actual:{k:null},scheduled:2,linked:1};
 assert.deepEqual(I.assistantFocus(input,["athlete","nutrition","recovery"]).map(x=>x.key),["resumeWorkout","reviewDayGoal","chooseSleepSource"]);
 assert.deepEqual(I.assistantFocus(input,["recovery"]).map(x=>x.key),["chooseSleepSource"]);
 assert.deepEqual(I.assistantFocus(input,["nutrition"]).map(x=>x.key),["reviewDayGoal","reviewNutrition"]);
 assert.deepEqual(I.assistantFocus({today:true,scheduled:2,linked:1},["athlete"]).map(x=>x.key),["viewSchedule"]);
 assert.deepEqual(I.assistantFocus({past:true,recorded:true,actual:{k:0},closed:false},["nutrition"]).map(x=>x.key),["reviewDiary"]);
 assert.deepEqual(I.assistantFocus({future:true,recorded:true,sleepConflict:true,actual:{k:null}},["nutrition","recovery"]),[]);
 assert.deepEqual(I.assistantFocus({},["kitchen"]),[]);
});

test("wearable sleep contributes to weekly summaries but source changes are not interpreted as trends",()=>{
 const rows=Array.from({length:14},(_,i)=>({date:new Date(Date.UTC(2026,11,i+1)).toISOString().slice(0,10),sleep:i<7?6:7.5,sleepKind:"device",sleepSourceKey:"watch-a"}));
 const a=I.sleepEvidence(rows.slice(7));
 assert.equal(a.mean,7.5);assert.equal(a.device,7);assert.equal(a.manual,0);
 assert.equal(I.weekDigest(rows.slice(7),["recovery"]).items[0].value,7.5);
 assert.equal(I.review(rows.slice(7),7).sleep.device,7);
 assert.equal(I.personalWeekInsight(rows,["recovery"]).key,"sleepChange");
 const mixed=rows.map((r,i)=>i>=7?{...r,sleepKind:"manual",sleepSourceKey:null}:r);
 assert.equal(I.personalWeekInsight(mixed,["recovery"]),null);
 const changed=rows.map((r,i)=>i>=7?{...r,sleepSourceKey:"watch-b"}:r);
 assert.equal(I.personalWeekInsight(changed,["recovery"]),null);
 const partial=[{sleep:0,sleepKind:"manual"},{sleep:8,sleepKind:"device",sleepSourceKey:"watch-a"},{sleep:7,sleepConflict:true}];
 const e=I.sleepEvidence(partial,2);
 assert.equal(e.count,2);assert.equal(e.mean,4);assert.equal(e.mixed,true);
 assert.equal(e.comparable,false);
});
