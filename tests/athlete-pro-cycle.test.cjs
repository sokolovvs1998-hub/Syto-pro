const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/exercise-catalog.js");require("../preview/src/athlete.js");
const A=SytoAthlete;
test("cycle progress preserves original week and actual completion; absent sessions are not completed",()=>{
 const p={id:"p",start:"2026-12-07",weeks:3,cycle:{lightWeeks:[2],volume:60}};
 const slot=(id,date,week,template="t",program="p")=>({id,date,cycleWeek:week,template,program,time:""});
 const slots=[slot("done","2026-12-08",1),slot("late","2026-12-09",1),slot("moved","2026-12-20",1),slot("now","2026-12-12",2),slot("active","2026-12-12",2),slot("lost","2026-12-14",2,"missing"),slot("rest","2026-12-12",1,null),slot("other","2026-12-12",1,"t","other"),slot("legacy","2026-12-21",undefined),slot("outside","2027-01-02",undefined)];
 const sport=[{date:"2026-12-08",athlete:{slot:"done"}},{date:"2026-12-20",athlete:{slot:"moved"}}];
 const before=JSON.stringify({p,slots,sport});
 const r=A.programProgress(p,slots,sport,[{id:"t"}],"2026-12-12",{slot:"active"});
 assert.equal(r.currentWeek,1);assert.equal(r.weeks.length,3);assert.equal(r.weeks[0].planned,3);assert.equal(r.weeks[0].completed,1);assert.equal(r.weeks[0].future,1);assert.equal(r.weeks[0].overdue,1);assert.equal(r.weeks[1].light,true);assert.equal(r.weeks[1].active,1);assert.equal(r.weeks[1].today,1);assert.equal(r.weeks[1].unavailable,1);assert.equal(r.weeks[2].future,1);assert.equal(r.outside.future,1);assert.equal(r.total.planned,8);assert.equal(r.total.completed,1);assert.equal(r.next.id,"late");assert.equal(JSON.stringify({p,slots,sport}),before);
 assert.equal(A.programProgress({...p,weeks:0},slots,sport,[],"2026-12-12"),null);
});