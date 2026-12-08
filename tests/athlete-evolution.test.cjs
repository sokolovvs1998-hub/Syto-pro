const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/exercise-catalog.js");
require("../preview/src/athlete.js");
require("../preview/src/body-sport-analytics.js");
const C=SytoExercises,A=SytoAthlete;
test("expanded library has unique identifiers, supported units, muscle and equipment references",()=>{
 assert.equal(C.exercises.length,379);
 assert.equal(new Set(C.exercises.map(x=>x.id)).size,C.exercises.length);
 assert.equal(new Set(C.exercises.map(x=>x.name)).size,C.exercises.length);
 for(const e of C.exercises){
   assert.ok(C.equipment[e.gear]&&C.muscles[e.primary]&&e.technique.length>20,e.id);
   assert.ok(e.secondary.every(m=>C.muscles[m]),e.id);
   assert.ok(A.validRow(A.exerciseRow(e),true),e.id);
 }
 assert.equal(C.search("жим лежа",{gear:"barbell"})[0].id,"bench-press");
 assert.ok(C.search("гиперэкстензия").some(e=>e.id==="back-extension"));
 assert.equal(C.exercises.find(e=>e.id==="wall-sit").unit,"seconds");
});
test("related variants share movement, primary muscle and unit, not necessarily load mode",()=>{
 const e=C.exercises.find(x=>x.id==="bench-press"),hits=C.related(e);
 assert.ok(hits.some(x=>x.id==="db-floor-press"));
 assert.ok(hits.some(x=>x.id==="push-up"));
 assert.ok(!hits.some(x=>x.id==="close-grip-bench"));
 assert.ok(hits.every(x=>x.primary===e.primary&&x.movement===e.movement&&x.unit===e.unit&&x.id!==e.id));
 assert.ok(C.related(e,{gear:"dumbbell"}).every(x=>x.gear==="dumbbell"));
 assert.equal(C.related(C.exercises.find(x=>x.id==="plank")).some(x=>x.id==="wall-sit"),false);
});
test("replacement retains completed sets and initializes new ones independently",()=>{
 const e=C.exercises.find(x=>x.id==="bench-press"),next=C.exercises.find(x=>x.id==="db-floor-press");
 const original=A.exerciseRow(e);
 original.sets=[{...A.blankSet(),reps:8,load:60,done:true},{...A.blankSet(),reps:8,load:60},{...A.blankSet(),reps:8,load:60}];
 const d=A.makeDraft("one","2026-12-08","Зал",[original],1000);
 assert.equal(A.toggleSet(d,0,0,2000),true);
 const before=JSON.stringify(A.completed(d));
 assert.equal(A.replaceExercise(d,0,next),true);
 assert.equal(JSON.stringify(A.completed(d)),before);
 assert.equal(d.exercises.length,2);
 assert.equal(d.exercises[1].sets.length,2);
 assert.ok(d.exercises[1].sets.every(s=>!s.done&&s.load===A.blankSet().load));
 assert.ok(A.validDraft(d,()=>true));
 assert.equal(A.replaceExercise(d,1,next),false);
 const limit=A.makeDraft("two","2026-12-08","Зал",Array.from({length:50},()=>structuredClone(original)),1000);
 assert.equal(A.toggleSet(limit,0,0,2000),true);
 assert.equal(A.replaceExercise(limit,0,next),false);
});

test("specialized equipment, new muscle groups and load modes are distinct",()=>{
 assert.ok(C.search("кольца",{gear:"rings"}).length>=2);
 assert.ok(C.search("",{primary:"adductors"}).length>=4);
 assert.ok(C.search("",{primary:"forearms"}).length>=8);
 assert.equal(C.exercises.find(e=>e.id==="weighted-pullup").loadMode,"added");
 assert.equal(C.exercises.find(e=>e.id==="assisted-dips").loadMode,"assist");
 assert.equal(C.exercises.find(e=>e.id==="jump-rope").unit,"seconds");
 assert.equal(C.exercises.find(e=>e.id==="wall-slide").type,"functional");
 assert.equal(C.exercises.find(e=>e.id==="sled-push").loadMode,"implement");
});

test("all six starter programs instantiate independent editable templates and valid calendars",()=>{
 const presets=A.programPresets();
 assert.equal(presets.length,6);
 assert.equal(new Set(presets.map(p=>p.id)).size,6);
 const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d));
 const shiftDate=(d,n)=>{const date=new Date(d+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+n);return date.toISOString().slice(0,10)};
 let counter=0;const makeId=()=>"preset-test-"+(++counter);
 const state={};
 for(const preset of presets){
  const plan=A.instantiatePreset(preset.id,{start:"2026-12-14",weeks:preset.weeks,makeId,shiftDate});
  assert.equal(plan.schedule.length,preset.weeks*7);
  assert.equal(plan.schedule.filter(s=>s.template).length,preset.days.filter(x=>x!==null).length*preset.weeks);
  assert.equal(plan.schedule[0].date,"2026-12-14");
  assert.ok(plan.templates.every(t=>t.exercises.every(e=>A.validRow(e)&&e.sets.every(s=>s.load===0&&!s.done&&s.rir===null))));
  assert.ok(plan.program.days.every(id=>id===null||plan.templates.some(t=>t.id===id)));
  assert.equal(A.addPreset(state,plan,validDate),true);
  assert.ok(A.validState(state,validDate));
  const before=JSON.stringify(state);
  assert.equal(A.addPreset(state,plan,validDate),false);
  assert.equal(JSON.stringify(state),before);
 }
 assert.equal(state.athlete.programs.length,6);
 const copy=A.presetPreview(presets[0].id);
 copy.sessions[0].rows[0][1]=99;
 assert.notEqual(A.presetPreview(copy.id).sessions[0].rows[0][1],99);
 assert.equal(A.instantiatePreset("missing",{start:"2026-12-14",weeks:4,makeId,shiftDate}),null);
 assert.equal(A.instantiatePreset(presets[0].id,{start:"2026-12-14",weeks:53,makeId,shiftDate}),null);
});

test("progression requires comparable completed sets, effort and recent evidence",()=>{
 const session=(date,reps=12,load=60,effort={rir:3},count=3)=>({date,sets:Array.from({length:count},()=>({...A.blankSet(),reps,load,done:true,...effort}))});
 const opt={asOf:"2026-12-08",mode:"implement",unit:"reps"};
 const a=session("2026-12-06"),b=session("2026-12-03");
 const history=[a,b],before=JSON.stringify(history);
 assert.equal(A.progression(history,opt).status,"load");
 assert.equal(JSON.stringify(history),before);
 assert.equal(A.progression([a],opt).status,"insufficient");
 assert.equal(A.progression([a,session(a.date)],opt).status,"insufficient");
 assert.equal(A.progression([a,session("2026-12-09")],opt).status,"insufficient");
 assert.equal(A.progression([a,session("2026-12-03",12,65)],opt).status,"hold");
 assert.equal(A.progression([a,session("2026-12-03",12,60,{rir:3},2)],opt).status,"hold");
 assert.equal(A.progression([session("2026-12-06",12,60,{rir:0}),b],opt).status,"hold");
 assert.equal(A.progression([session("2026-12-06",12,60,{rir:3,rpe:9}),b],opt).status,"hold");
 assert.equal(A.progression([session("2026-12-06",12,60,{}),b],opt).status,"effort");
 assert.equal(A.progression([session("2026-12-06",10),session("2026-12-03",9)],opt).status,"reps");
 assert.equal(A.progression([session("2026-12-06",9),session("2026-12-03",10)],opt).status,"hold");
 assert.equal(A.progression([a,b],{...opt,recovery:[{date:"2026-12-08",fatigue:4}]}).status,"recovery");
 assert.equal(A.progression([a,b],{...opt,recovery:[{date:"2026-12-09",sleep:2}]}).status,"load");
 assert.equal(A.progression([a,b],{...opt,recovery:[{date:"2026-12-01",sleep:2}]}).status,"load");
 assert.equal(A.progression([a,b],{...opt,asOf:"2027-01-15"}).status,"stale");
 assert.equal(A.progression([a,b],{...opt,mode:"assist"}).status,"hold");
 assert.equal(A.progression([a,b],{...opt,unit:"seconds"}).status,"hold");
 assert.notEqual(A.progression([a,b],{...opt,mode:"body"}).status,"load");
 assert.notEqual(A.progression([session("2026-12-06",12,0),session("2026-12-03",12,0)],opt).status,"load");
 assert.equal(A.progression(["06","03","01"].map(d=>session("2026-12-"+d,10)).concat(session("2026-11-29",10)),opt).status,"review");
 const invalid={date:"2026-12-07",sets:[{...A.blankSet(),kind:"warmup",done:true},{...A.blankSet(),done:false},{...A.blankSet(),kind:"failure",done:true}]};
 assert.equal(A.progression([invalid],opt).status,"insufficient");
 assert.equal(A.progression([a,b,invalid],opt).status,"load");
});

test("personal targets and light weeks preserve original templates and history",()=>{
 const exercise=C.exercises.find(e=>e.id==="bench-press");
 const row=A.exerciseRow(exercise);
 assert.deepEqual(A.repRange(row),{min:8,max:12});
 row.repRange={min:4,max:6};
 assert.ok(A.validRow(row));
 assert.deepEqual(A.repRange(row),{min:4,max:6});
 assert.equal(A.validRow({...row,repRange:{min:8,max:4}}),false);
 assert.equal(A.validRow({...row,unit:"seconds"}),false);
 row.sets=[{...A.blankSet(),kind:"warmup",load:20},{...A.blankSet(),load:60},{...A.blankSet(),load:60},{...A.blankSet(),load:60},{...A.blankSet(),kind:"failure",load:60}];
 const program={start:"2026-12-14",weeks:6,cycle:{lightWeeks:[4],volume:60}};
 const before=JSON.stringify(row);
 const slot={date:"2027-01-04"};
 const light=A.plannedRows([row],slot,program);
 assert.equal(light.light,true);assert.equal(light.week,4);
 assert.equal(light.rows[0].sets.length,2);
 assert.deepEqual(light.rows[0].sets.map(s=>s.kind),["warmup","light"]);
 assert.equal(light.rows[0].sets[1].load,60);
 assert.deepEqual(A.repRange(light.rows[0]),{min:4,max:6});
 assert.equal(JSON.stringify(row),before);
 assert.equal(A.plannedRows([row],{date:"2027-01-11",cycleWeek:4},program).light,true);
 assert.equal(A.plannedRows([row],{date:"2027-01-11"},program).light,false);
 assert.equal(A.plannedRows([row],{date:"2026-12-01"},program).light,false);
 assert.equal(A.cycleWeek(program,"2027-01-25"),null);
 assert.equal(A.validCycle({lightWeeks:[4,4],volume:60}),false);
 assert.equal(A.validCycle({lightWeeks:[4],volume:90}),false);
 assert.ok(A.validRow(light.rows[0]));
 const history=["2026-12-06","2026-12-03"].map(date=>({date,sets:[{...A.blankSet(),reps:6,load:60,rir:3,done:true}]}));
 assert.equal(A.progression(history,{asOf:"2026-12-08",...A.repRange(row)}).status,"load");
 assert.equal(A.progression(history,{asOf:"2026-12-08"}).status,"hold");
});

test("muscle analytics separates direct sets, secondary involvement, timed work and comparable periods",()=>{
 const row=(key,sets)=>({...A.exerciseRow(C.exercises.find(e=>e.id===key)),sets});
 const set=(reps,load=0,kind="work",done=true,extra={})=>({...A.blankSet(),reps,load,kind,done,...extra});
 const sport=[
  {date:"2026-12-02",exercises:[row("bench-press",[set(10,60,"work",true,{rir:1}),set(8,60,"work",true,{rir:3}),set(5,20,"warmup"),set(10,60,"work",false)])]},
  {date:"2026-12-02",exercises:[row("plank",[set(30)])]},
  {date:"2026-12-05",exercises:[row("bench-press",[set(10,50,"light")]),row("push-up",[set(12)]),row("assisted-pull-up",[set(8,30)])]},
  {date:"2026-11-29",exercises:[row("bench-press",[set(10,55)])]},
  {date:"2026-12-09",exercises:[row("bench-press",[set(12,100)])]},
  {date:"2026-11-20",exercises:[row("bench-press",[set(10,100)])]}
 ];
 const before=JSON.stringify(sport);
 const report=A.muscleAnalytics(sport,{end:"2026-12-08",days:7,recovery:[{date:"2026-12-02",sleep:7,readiness:3},{date:"2026-12-09",sleep:4}]});
 assert.equal(report.start,"2026-12-02");assert.equal(report.priorStart,"2026-11-25");assert.equal(report.priorEnd,"2026-12-01");
 assert.equal(report.totals.sets,5);assert.equal(report.totals.light,1);assert.equal(report.totals.timedSets,1);assert.equal(report.totals.seconds,30);
 assert.equal(report.totals.tonnage,1580);assert.equal(report.totals.weightedSets,3);
 assert.equal(report.totals.frequency,2);assert.equal(report.sessions,3);assert.equal(report.skipped,1);
 assert.equal(report.totals.effortSets,2);assert.equal(report.totals.hardSets,1);
 assert.equal(report.previous.sets,1);assert.equal(report.previous.tonnage,550);
 const chest=report.groups.find(g=>g.name==="Грудь"),triceps=report.groups.find(g=>g.name==="Трицепс");
 assert.equal(chest.sets,4);assert.equal(chest.frequency,2);assert.equal(triceps.sets,0);assert.equal(triceps.secondary,4);assert.equal(triceps.secondaryFrequency,2);
 assert.equal(report.timeline.length,7);assert.equal(report.timeline[0].sleep,7);assert.equal(report.timeline[1].sleep,null);
 assert.equal(report.timeline.reduce((n,t)=>n+t.sets,0),report.totals.sets);
 assert.equal(JSON.stringify(sport),before);
 assert.equal(A.muscleAnalytics(sport,{end:"2026-02-30",days:7}),null);
 assert.equal(A.muscleAnalytics(sport,{end:"2026-12-08",days:3}),null);
 assert.equal(A.muscleAnalytics([],{end:"2026-12-08",days:28}).timeline.length,28);
 const legacy={date:"2026-12-05",exercises:[{...row("bench-press",[set(10,60)]),muscle:"Неизвестное название"}]};
 const old=A.muscleAnalytics([legacy],{end:"2026-12-08"});
 assert.equal(old.groups[0].name,"Не классифицировано");assert.equal(old.totals.unknown,1);assert.equal(old.groups.length,1);
});

test("recovery intelligence preserves missing values, dated nutrition goals and self-reported caution",()=>{
 const food=(total,complete=true)=>({total,complete});
 const rows=[
  {date:"2026-12-08",sleep:5.5,readiness:2,fatigue:4,sessions:1,sets:12,minutes:40,closed:true,nutrition:{k:food(2100),p:food(110),c:food(180)},goals:{k:2200,p:100,c:200}},
  {date:"2026-12-07",sleep:7,readiness:4,sessions:0,sets:0,closed:false,nutrition:{k:food(500)},goals:{k:2200}},
  {date:"2026-12-06",sleep:8,readiness:3,closed:true,nutrition:{k:food(1900),p:food(20,false)},goals:{k:2000}},
  {date:"2026-12-05",closed:true,nutrition:{k:food(2300),p:food(0)},goals:{k:2300,p:100}},
  {date:"2026-12-01",sleep:8},{date:"2026-11-30",sleep:8},{date:"2026-11-29",sleep:8},
  {date:"2026-12-09",sleep:1,readiness:1}
 ];
 const before=JSON.stringify(rows),r=A.recoveryAnalytics(rows,{end:"2026-12-08"});
 assert.equal(r.status,"caution");assert.equal(r.selfCount,3);
 assert.deepEqual(r.signals.map(s=>s.key),["readiness","fatigue","sleep"]);
 assert.equal(r.metrics.sleep.count,3);assert.equal(r.metrics.sleep.mean,20.5/3);
 assert.equal(r.metrics.sleep.previous.mean,8);assert.equal(r.metrics.sleep.delta,20.5/3-8);
 assert.equal(r.metrics.fatigue.mean,null);assert.equal(r.metrics.fatigue.delta,null);
 assert.equal(r.nutrition.k.count,3);assert.equal(r.nutrition.k.mean,6300/3);
 assert.equal(r.nutrition.k.belowGoal,2);assert.equal(r.nutrition.k.paired,3);
 assert.equal(r.nutrition.p.count,2);assert.equal(r.nutrition.p.mean,null);
 assert.equal(r.timeline.find(d=>d.date==="2026-12-05").nutrition.p.actual,0);
 assert.equal(r.timeline.find(d=>d.date==="2026-12-07").nutrition.k.actual,null);
 assert.equal(r.training.sessions.total,1);assert.equal(r.training.sessions.days,2);
 assert.equal(r.training.sets.total,12);assert.equal(r.timeline.length,7);
 assert.equal(JSON.stringify(rows),before);
 const empty=A.recoveryAnalytics([],{end:"2026-12-08",days:28});
 assert.equal(empty.status,"insufficient");assert.equal(empty.training.sets.total,null);
 assert.equal(empty.metrics.sleep.mean,null);assert.equal(empty.nutrition.k.mean,null);
 const good=A.recoveryAnalytics([{date:"2026-12-08",sleep:8,readiness:4,feeling:4}],{end:"2026-12-08"});
 assert.equal(good.status,"observed");assert.equal(good.signals.length,0);
 assert.equal(A.recoveryAnalytics([],{end:"2026-02-30"}),null);
 assert.equal(A.recoveryAnalytics([],{end:"2026-12-08",days:3}),null);
});

test("body trends use real measurements, robust weekly median and same-day composition",()=>{
 const B=SytoBodySport;
 const rows=[
  {date:"2026-12-02",values:{weight:80,fat:20,waist:90}},
  {date:"2026-12-04",values:{weight:79,fat:19,waist:89}},
  {date:"2026-12-06",values:{weight:95}},
  {date:"2026-12-08",values:{weight:78,fat:18,waist:88}},
  {date:"2026-12-07",values:{fat:21}},
  {date:"2026-11-26",values:{weight:82,fat:22,waist:92}},
  {date:"2026-11-28",values:{weight:81,fat:21,waist:91}},
  {date:"2026-12-01",values:{weight:83,fat:20,waist:90}},
  {date:"2026-12-09",values:{weight:1}},
  {date:"2026-12-03",values:{weight:0,fat:90,waist:0}}
 ];
 const before=JSON.stringify(rows);
 const r=B.bodyTrend(rows,{end:"2026-12-08",days:7,target:75});
 assert.equal(r.weekly.current.median,79.5);assert.equal(r.weekly.current.count,4);
 assert.equal(r.weekly.previous.median,82);assert.equal(r.weekly.delta,-2.5);
 assert.equal(r.target.gap,4.5);assert.equal(r.metrics.weight.delta,-2.5);
 assert.equal(r.metrics.fat.current.count,4);assert.equal(r.metrics.fatMass.current.count,3);
 assert.equal(r.metrics.leanMass.current.count,3);assert.equal(r.metrics.fatMass.current.last.value,14.04);
 assert.equal(r.metrics.waist.current.median,89);assert.equal(r.metrics.waist.delta,-2);
 assert.equal(r.timeline.find(t=>t.date==="2026-12-07").weight,null);
 assert.equal(r.timeline.find(t=>t.date==="2026-12-03").weight,null);
 assert.equal(JSON.stringify(rows),before);
 const short=B.bodyTrend(rows,{end:"2026-12-08",days:1});
 assert.equal(short.weekly.previous.median,82);assert.equal(short.weekly.current.median,79.5);
 assert.equal(short.metrics.weight.current.median,null);assert.equal(short.target.gap,null);
 const empty=B.bodyTrend([],{end:"2026-12-08",days:365});
 assert.equal(empty.timeline.length,365);assert.equal(empty.weekly.current.median,null);
 assert.equal(empty.metrics.leanMass.current.count,0);
 assert.equal(B.bodyTrend(rows,{end:"2026-02-30"}),null);
 assert.equal(B.bodyTrend(rows,{end:"2026-12-08",days:367}),null);
});

test("regional exercises use correct equipment, units and workout semantics",()=>{
 const ids=["kb-snatch","kb-jerk","double-kb-jerk","double-kb-long-cycle","kb-clean-press","double-kb-clean","kb-turkish-getup","kb-windmill","kb-rack-squat-one","kb-rack-hold","bar-muscle-up","ring-muscle-up","bar-support-hold","parallel-bar-walk","hockey-lateral-shuffle","hockey-crossover-step","skater-single-squat","ski-band-double-pole","ski-band-alternating-pole","rope-skip-alternating"];
 for(const key of ids){const e=C.exercises.find(x=>x.id===key);assert.ok(e,key);assert.ok(A.validRow(A.exerciseRow(e)),key);}
 assert.equal(C.exercises.find(e=>e.id==="kb-rack-hold").unit,"seconds");
 assert.equal(C.exercises.find(e=>e.id==="kb-jerk").loadMode,"implement");
 assert.equal(C.exercises.find(e=>e.id==="hockey-lateral-shuffle").loadMode,"body");
 assert.ok(C.search("длинный цикл").some(e=>e.id==="double-kb-long-cycle"));
 assert.ok(C.search("лыжная имитация").some(e=>e.id==="ski-band-alternating-pole"));
});
