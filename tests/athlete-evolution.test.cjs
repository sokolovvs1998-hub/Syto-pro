const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/exercise-catalog.js");
require("../preview/src/athlete.js");
const C=SytoExercises,A=SytoAthlete;
test("expanded library has unique identifiers, supported units, muscle and equipment references",()=>{
 assert.equal(C.exercises.length,320);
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
