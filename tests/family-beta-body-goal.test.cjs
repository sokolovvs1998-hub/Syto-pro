const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/body-sport-analytics.js");
const B=SytoBodySport;
test("paired body composition uses latest same-day record inside period, never merges separate dates",()=>{
 const rows=[{date:"2026-12-08",values:{weight:90,fat:20}},{date:"2026-12-09",values:{weight:89}},{date:"2026-12-10",values:{fat:19}},{date:"2026-12-11",values:{weight:88,fat:25}}];
 const r=B.bodyTrend(rows,{end:"2026-12-10",days:3,target:85});
 assert.deepEqual(r.pairedComposition,{date:"2026-12-08",weight:90,fat:20,fatMass:18,leanMass:72});
 assert.equal(r.target.lastGap,4);assert.equal(r.target.gap,null);
 assert.equal(B.bodyTrend(rows,{end:"2026-12-10",days:2}).pairedComposition,null);
});
test("target gap based on actual last measurement is separate from weekly median",()=>{
 const rows=[{date:"2026-12-08",values:{weight:90}},{date:"2026-12-09",values:{weight:89}},{date:"2026-12-10",values:{weight:88}}];
 const r=B.bodyTrend(rows,{end:"2026-12-10",days:7,target:85});
 assert.equal(r.target.lastGap,3);assert.equal(r.target.gap,4);
 assert.equal(B.bodyTrend(rows,{end:"2026-12-10",days:7}).target.lastGap,null);
 assert.equal(B.bodyTrend([],{end:"2026-12-10",days:7,target:85}).target.lastGap,null);
});
