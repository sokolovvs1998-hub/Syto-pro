const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/recovery-analytics.js");
const R=SytoRecoveryAnalytics,dates=Array.from({length:7},(_,i)=>new Date(Date.UTC(2026,0,i+2)).toISOString().slice(0,10));
const source={recovery:d=>({sleep:d==="2026-01-02"?0:d==="2026-01-08"?null:7,pulse:60}),workouts:d=>["2026-01-01","2026-01-03","2026-01-05"].includes(d)?[{minutes:50}]:[]};
test("next-calendar-day groups use previous day including outside period; true zero preserved",()=>{
 const r=R.rows(dates,source,"2026-01-01"),s=R.summary(r);
 assert.equal(r[0].prior,"2026-01-01");assert.equal(r[0].recordedTraining,true);
 assert.equal(r[0].values.sleep,0);assert.equal(r.at(-1).values.sleep,null);
 assert.equal(s.sleep.all.count,6);assert.equal(s.sleep.after.count,3);assert.equal(s.sleep.after.median,7);
 assert.equal(s.sleep.unrecorded.count,3);assert.equal(s.sleep.unrecorded.median,7);
 assert.equal(s.fatigue.all.median,null);
});
test("prior-period change is withheld with sparse data and invalid readings",()=>{
 const r=R.rows(dates,source,"2026-01-01");
 assert.equal(R.reference(r,r,"pulse").difference,0);
 const sparse=r.map((x,i)=>({...x,values:{...x.values,pulse:i<2?60:null}}));
 assert.equal(R.reference(r,sparse,"pulse").difference,null);
 assert.equal(R.summary(sparse).pulse.all.median,null);
 assert.equal(R.rows(dates,{...source,recovery:()=>({sleep:25,quality:0,pulse:0})},"2026-01-01")[0].values.sleep,null);
});
test("dates must be consecutive and previous day aligned; annual range supported",()=>{
 assert.throws(()=>R.rows(dates.slice(1),source,"2026-01-01"));
 assert.throws(()=>R.rows([dates[0],dates[2]],source,"2026-01-01"));
 const ds=Array.from({length:366},(_,i)=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10));
 let calls=0;const r=R.rows(ds,{...source,workouts:()=>{calls++;return []}},"2023-12-31");
 assert.equal(calls,366);assert.equal(r.length,366);assert.equal(R.summary(r).pulse.unrecorded.count,366);
});

test("recovery journal counts actual observations, preserves zero and excludes future dates",()=>{
 const data=R.rows(dates,{recovery:d=>d===dates[0]?{sleep:0}:d===dates[2]?{feeling:4}:d===dates[3]?{sleep:7,pulse:65}:d===dates[6]?{sleep:8}:{sleep:null,quality:9},workouts:()=>[]},"2026-01-01");
 const before=JSON.stringify(data),j=R.journal(data,dates[3]);
 assert.equal(j.days,4);assert.equal(j.recorded,3);assert.equal(j.missing,1);
 assert.equal(j.streak,2);assert.equal(j.last,dates[3]);assert.equal(j.counts.sleep,2);
 assert.equal(j.counts.quality,0);assert.equal(j.counts.pulse,1);assert.equal(j.recent.at(-1).values.sleep,0);
 assert.equal(j.recent[2].count,0);assert.equal(JSON.stringify(data),before);
 const missing=R.journal(data,dates[4]);assert.equal(missing.streak,0);assert.equal(missing.last,dates[3]);
 const future=R.journal(data,"2026-01-01");assert.equal(future.days,0);assert.equal(future.last,null);
 assert.throws(()=>R.journal(data,"2026-02-30"));
});
test("journal history is bounded without dropping counts for long periods",()=>{
 const ds=Array.from({length:30},(_,i)=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10));
 const data=R.rows(ds,{recovery:()=>({sleep:7}),workouts:()=>[]},"2025-12-31");
 const j=R.journal(data,ds.at(-1));assert.equal(j.recorded,30);assert.equal(j.streak,30);assert.equal(j.recent.length,14);
 assert.equal(j.recent[0].date,ds.at(-1));assert.equal(j.counts.sleep,30);
});
