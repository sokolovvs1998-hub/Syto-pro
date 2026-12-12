const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/exercise-catalog.js");require("../preview/src/athlete.js");
const A=SytoAthlete,C=SytoExercises;
test("template per-set edits preserve other sets and planned rows",()=>{
 const row=A.exerciseRow(C.exercises.find(e=>e.id==="bench-press"));
 assert.equal(A.templateResize(row,3),true);
 assert.equal(A.templateSetEdit(row,0,"kind","warmup"),true);
 assert.equal(A.templateSetEdit(row,0,"load",20),true);
 assert.equal(A.templateSetEdit(row,1,"load",60),true);
 assert.equal(A.templateSetEdit(row,1,"reps",8),true);
 assert.equal(A.templateSetEdit(row,1,"rest",120),true);
 assert.deepEqual(row.sets.map(s=>[s.kind,s.load,s.reps,s.rest]),[["warmup",20,10,90],["work",60,8,120],["work",0,10,90]]);
 const before=JSON.stringify(row);
 for(const [field,value] of [["reps",0],["load",-1],["rest",3601],["kind","unknown"],["done",true],["rir",4]])assert.equal(A.templateSetEdit(row,1,field,value),false);
 assert.equal(JSON.stringify(row),before);assert.equal(A.templateResize(row,101),false);
 assert.equal(A.templateResize(row,4),true);assert.notEqual(row.sets[2],row.sets[3]);assert.ok(A.validRow(row));
 const live=A.makeDraft("id","2026-12-12","Тренировка",[row],1000);
 live.exercises[0].sets[1].load=90;assert.equal(row.sets[1].load,60);
});
test("reordering, rest and bodyweight template semantics",()=>{
 const a=A.exerciseRow(C.exercises.find(e=>e.id==="bench-press")),b=A.exerciseRow(C.exercises.find(e=>e.id==="plank")),rows=[a,b];
 assert.equal(A.templateMove(rows,1,-1),true);assert.deepEqual(rows,[b,a]);
 assert.equal(A.templateMove(rows,0,-1),false);assert.equal(A.templateMove(rows,1,1),false);
 assert.equal(A.templateSetEdit(b,0,"rest",null),true);assert.equal(b.sets[0].rest,null);
 assert.equal(A.templateSetEdit(b,0,"load",80),true);assert.equal(b.sets[0].load,0);
 assert.equal(A.templateSetEdit(b,0,"reps",45),true);assert.equal(b.sets[0].reps,45);
});