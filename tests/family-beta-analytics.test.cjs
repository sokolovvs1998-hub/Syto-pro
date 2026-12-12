const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/analytics.js");
const A=SytoAnalytics;
test("measurement change uses first and last actual dated observations, not missing dates or goals",()=>{
 const points=[{date:"2026-12-10",value:83.4},{date:"2026-12-09",value:null,goal:80},{date:"2026-12-08",value:85}];
 const s=A.summarize(points,"weight");assert.equal(s.count,2);assert.equal(s.first.value,85);assert.equal(s.last.value,83.4);assert.ok(Math.abs(s.delta+1.6)<1e-9);
 assert.equal(A.summarize([points[0]],"weight").delta,null);
 assert.equal(A.summarize([points[1]],"weight").mean,null);
});
test("macros use confirmed days only for averages, retain observed zero and partial records",()=>{
 const dates=["2026-12-08","2026-12-09","2026-12-10"],totals=[{p:0},{p:100},{p:null}];
 const current={total:d=>totals[dates.indexOf(d)],goal:()=>({p:120}),closed:d=>d===dates[0]};
 const p=A.series("protein",dates,current);assert.deepEqual(p.map(x=>x.value),[0,100,null]);
 const s=A.summarize(p,"protein");assert.equal(s.count,2);assert.equal(s.sampleCount,1);assert.equal(s.mean,0);assert.equal(s.last.value,100);assert.equal(s.delta,null);
});
test("sleep graph can use selected device or manual data without filling missing days",()=>{
 const dates=["2026-12-08","2026-12-09"];
 const p=A.series("sleep",dates,{sleep:d=>d===dates[0]?{sleep:7.5,sleepSource:"Ручная запись"}:{sleep:null}});
 assert.deepEqual(p.map(x=>x.value),[7.5,null]);assert.equal(p[0].detail,"Ручная запись");
});
