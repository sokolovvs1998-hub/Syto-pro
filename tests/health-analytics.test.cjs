const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/food-detail.js");
require("../preview/src/body-sport-analytics.js");
require("../preview/src/health-analytics.js");
const A=SytoHealthAnalytics,dates=["2026-01-01","2026-01-02","2026-01-03","2026-01-04"];
const source={food:d=>d===dates[3]?[]:[{product:{k:200,p:10,f:7,c:20,fib:0,extras:{sodium:d===dates[0]?0:null}},grams:d===dates[0]?1000:1250}],supp:()=>[],closed:d=>d!==dates[2],goal:d=>({k:d===dates[0]?2100:2300}),workouts:d=>d===dates[0]?[{minutes:30,energy:{net:200}}]:d===dates[1]?[{minutes:40,energy:null}]:[],recovery:()=>({sleep:0}),measure:()=>({}),weight:()=>90};
test("nutrient coverage, actual zero, partial days and date-matched historical goals",()=>{
 const r=A.rows(dates,source),s=A.summarize(r,"k"),n=A.summarize(r,"sodium");
 assert.deepEqual(s,{days:4,count:2,partial:1,value:2250,paired:2,actual:2250,target:2200});
 assert.equal(n.value,0);assert.equal(n.count,1);assert.equal(n.partial,2);
 assert.equal(A.summarize(r,"vitD").value,null);
 assert.equal(A.summarize(r,"sleep").value,0);
});
test("sports totals never impute unrecorded rest or unknown energy",()=>{
 const r=A.rows(dates,source);
 assert.equal(A.summarize(r,"minutes").value,70);
 assert.equal(A.summarize(r,"minutes").count,2);
 assert.equal(A.summarize(r,"activeEnergy").value,200);
 assert.equal(A.summarize(r,"activeEnergy").partial,1);
 assert.equal(A.compare(r,r,"minutes").delta,null);
 assert.equal(A.compare(r,r,"k").delta,null);
 assert.equal(A.compare(r,r,"weight").delta,0);
});
test("annual grouping preserves end and partial buckets; 50,000 food entries are aggregated once",()=>{
 const ds=Array.from({length:366},(_,i)=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10));
 const map=new Map(ds.map(d=>[d,[]]));
 for(let i=0;i<50000;i++)map.get(ds[i%366]).push({product:{k:100,p:1,f:1,c:1,fib:1},grams:100});
 let calls=0;
 const r=A.rows(ds,{...source,food:d=>{calls++;return map.get(d)},closed:()=>true});
 const b=A.buckets(r,7);
 assert.equal(calls,366);assert.equal(b.length,53);assert.equal(b.at(-1).days,2);assert.equal(b.at(-1).to,ds.at(-1));
 assert.equal(A.summarize(r,"k").value*366,5000000);
 assert.equal(A.buckets(r,30).at(-1).days,6);
});

test("paired observations require both valid values on the same date and preserve true zero",()=>{
 const rows=[
  {date:"2026-12-01",values:{sleep:0,p:100},partial:{}},
  {date:"2026-12-02",values:{sleep:8,p:null},partial:{}},
  {date:"2026-12-03",values:{sleep:7,p:80},partial:{p:true}},
  {date:"2026-12-04",values:{sleep:6,p:120},partial:{}}
 ];
 const before=JSON.stringify(rows),x=A.pairedObservations(rows,"sleep","p");
 assert.equal(x.count,2);assert.equal(x.aCount,4);assert.equal(x.bCount,2);assert.equal(x.meanA,3);assert.equal(x.meanB,110);
 assert.deepEqual(x.pairs.map(p=>p.date),["2026-12-01","2026-12-04"]);
 assert.equal(A.pairedObservations(rows,"sleep","sleep"),null);
 assert.equal(A.pairedObservations(rows,"unknown","p"),null);
 assert.equal(JSON.stringify(rows),before);
});
test("training context compares recorded workout dates against dates without recorded sessions",()=>{
 const rows=Array.from({length:8},(_,i)=>({date:"2026-12-0"+(i+1),values:{sessions:i<4?1:null,sleep:[6,7,8,24,8,9,10,null][i]},partial:i===3?{sleep:true}:{}}));
 const x=A.trainingContext(rows,"sleep");
 assert.deepEqual(x.training,{days:4,count:3,mean:7});
 assert.deepEqual(x.other,{days:4,count:3,mean:9});
 assert.equal(x.difference,-2);
 assert.equal(A.trainingContext(rows.slice(0,6),"sleep").difference,null);
 assert.equal(A.trainingContext(rows,"sessions"),null);
 assert.equal(A.trainingContext([],"sleep").difference,null);
});
