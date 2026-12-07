const test = require("node:test");
const assert = require("node:assert/strict");
require("../preview/src/exercise-catalog.js");
require("../preview/src/athlete.js");
const A = globalThis.SytoAthlete;
const C = globalThis.SytoExercises;

test("exercise identifiers are unique and Russian aliases find distinct equipment", () => {
  assert.equal(new Set(C.exercises.map(x=>x.id)).size,C.exercises.length);
  assert.equal(C.search("жим лежа",{gear:"barbell"})[0].id,"bench-press");
  assert.ok(C.related(C.exercises[0]).some(e=>e.id==="push-up"));
  assert.equal(C.search("планка").find(e=>e.id==="plank").unit,"seconds");
});

test("resumed rest uses the deadline, tracks pause and snapshots only completed sets", () => {
  const d=A.makeDraft("one","2026-12-07","Зал",[A.exerciseRow(C.exercises[0]),A.exerciseRow(C.exercises[1])],1000);
  assert.equal(A.toggleSet(d,0,0,2000),true);
  assert.equal(JSON.parse(JSON.stringify(d)).restUntil,92000);
  A.togglePause(d,10000);
  assert.equal(A.elapsed(d,70000),9000);
  A.togglePause(d,70000);
  assert.equal(A.elapsed(d,75000),14000);
  assert.equal(A.completed(d).length,1);
  assert.ok(A.validDraft(d,()=>true));
  assert.ok(A.validSession({athlete:{version:1,rpe:null,slot:null},exercises:A.completed(d)}));
  assert.ok(A.validSession({exercises:[{name:"Старое упражнение"}]}));
});

test("strength history separates exercise and load modes and omits warmup from records", () => {
  const e=A.exerciseRow(C.exercises[0]);
  e.sets=[{...A.blankSet(),reps:5,load:60,done:true},{...A.blankSet(),load:80,kind:"warmup",done:true}];
  const sport=[{date:"2026-12-07",exercises:[e,{...e,mode:"assist"}]}];
  const series=A.history(sport,e.exerciseId,"implement","reps");
  assert.equal(series.length,1);
  assert.deepEqual(A.stats(series,"implement","reps"),{sessions:1,sets:1,volume:300,load:60,reps:5,estimate:70});
  assert.equal(A.stats(A.history(sport,e.exerciseId,"assist","reps"),"assist","reps").estimate,null);
});
