const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/exercise-reference-data.js");require("../preview/src/exercise-catalog.js");require("../preview/src/athlete.js");
test("reference catalog is separate and only classified rows selectable",()=>{
 const E=SytoExercises;
 assert.equal(E.exercises.length,320);assert.equal(E.reference.length,880);
 assert.equal(new Set([...E.exercises,...E.reference].map(x=>x.id)).size,1200);
 assert.equal(E.search("",{source:"curated"}).length,320);
 assert.equal(E.search("",{source:"reference"}).length,880);
 assert.ok(E.search("жим",{source:"reference"}).length>0);
 for(const e of E.reference.filter(x=>x.eligible))assert.ok(SytoAthlete.validRow(SytoAthlete.exerciseRow(e),true),e.id);
 assert.equal(E.search("").length,320+E.reference.filter(e=>e.eligible).length);
});

test("reference title localization preserves original source and training semantics",()=>{
 const E=SytoExercises;
 assert.equal(E.reference.filter(e=>e.originalName).length,63);
 const original=new Map(SytoExerciseReferenceRows.map(e=>[e.id,e]));
 for(const e of E.reference.filter(e=>e.originalName)){
  const before=original.get(e.id);
  assert.equal(e.originalName,before.name);assert.equal(e.technique,before.technique);
  for(const field of ["gear","primary","unit","loadMode","eligible","movement"])assert.equal(e[field],before[field]);
  assert.ok(e.aliases.includes(before.name));
 }
 for(const query of ["жим гантелей лёжа","Dumbbell Bench Press"]){
  assert.ok(E.search(query,{source:"reference"}).some(e=>e.id==="fedb-Dumbbell_Bench_Press"));
 }
});
