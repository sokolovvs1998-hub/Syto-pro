const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/intelligence.js");
const I=globalThis.SytoIntelligence;
const days=Array.from({length:7},(_,i)=>({date:"2026-12-"+String(i+5).padStart(2,"0"),actual:null,complete:false,kg:null,sleep:null,sessions:[]}));
const all=["nutrition","kitchen","athlete","recovery","body"];
test("empty history does not invent zeros or summaries",()=>{
 assert.deepEqual(I.weekDigest(days,all).items,[]);
 assert.equal(I.weekDigest(days.slice(1),all),null);
 assert.equal(I.weekDigest(days.map((d,i)=>i===2?{...d,date:days[0].date}:d),all),null);
});
test("digest uses completed nutrition days and independent recorded measurements",()=>{
 const rows=days.map((d,i)=>({...d,actual:i<4?{k:i===3?300:2000}:null,complete:i<3,sleep:i<3?7+i:null,kg:i===0?90:i===6?89:null,sessions:i===2?[{},{}]:[]}));
 const before=JSON.stringify(rows),digest=I.weekDigest(rows,all);
 assert.equal(digest.start,"2026-12-05");assert.equal(digest.end,"2026-12-11");
 assert.deepEqual(digest.items.map(x=>[x.key,x.value,x.count]),[["logged",4,7],["calories",2000,3],["sessions",2,1],["sleep",8,3],["weightChange",-1,2]]);
 assert.equal(JSON.stringify(rows),before);
 assert.deepEqual(I.weekDigest(rows,["body"]).items,digest.items.slice(-1));
 assert.deepEqual(I.weekDigest(rows,["kitchen"]).items,[]);
});
test("sparse measurements retain evidence and genuine zero values",()=>{
 const rows=days.map((d,i)=>i===2?{...d,kg:90,sleep:0,actual:{k:100},complete:true}:d);
 assert.deepEqual(I.weekDigest(rows,all).items.map(x=>[x.key,x.value]),[["logged",1],["sleepCount",1],["weight",90]]);
 const zero=days.map((d,i)=>i<3?{...d,sleep:0,kg:90}:d);
 assert.deepEqual(I.weekDigest(zero,["recovery","body"]).items.map(x=>[x.key,x.value]),[["sleep",0],["weightChange",0]]);
});

const fortnight=Array.from({length:14},(_,i)=>({date:"2026-12-"+String(i+1).padStart(2,"0"),actual:null,complete:false,kg:null,sleep:null,sessions:[]}));
test("personal insight chooses at most one sufficiently covered observation and respects modules",()=>{
 const rows=fortnight.map((d,i)=>({...d,sleep:i<7?8:7,kg:i<7?90:89}));
 const before=JSON.stringify(rows);
 assert.deepEqual(I.personalWeekInsight(rows,all),{module:"recovery",key:"sleepChange",before:8,after:7,delta:-1,previousCount:7,currentCount:7});
 assert.equal(I.personalWeekInsight(rows,["body"]).delta,-1);
 assert.equal(I.personalWeekInsight(rows,["kitchen"]),null);
 assert.equal(JSON.stringify(rows),before);
});
test("personal insights reject incomplete or non-comparable weeks and small fluctuations",()=>{
 assert.equal(I.personalWeekInsight(fortnight.slice(1),all),null);
 assert.equal(I.personalWeekInsight(fortnight,all),null);
 const small=fortnight.map((d,i)=>({...d,sleep:i<7?8:7.5,kg:90}));
 assert.equal(I.personalWeekInsight(small,all),null);
 const sparse=fortnight.map((d,i)=>({...d,sleep:i<7?8:i<11?6:null}));
 assert.equal(I.personalWeekInsight(sparse,["recovery"]),null);
});
test("nutrition suggestion is optional coverage feedback and training counts are recorded only",()=>{
 const food=fortnight.map((d,i)=>({...d,actual:i>=7?{k:2100}:null,complete:i===7}));
 assert.deepEqual(I.personalWeekInsight(food,["nutrition"]),{module:"nutrition",key:"coverage",logged:7,complete:1});
 const sport=fortnight.map((d,i)=>({...d,sessions:i===1||i>=7&&i<=9?[{}]:[]}));
 assert.deepEqual(I.personalWeekInsight(sport,["athlete"]),{module:"athlete",key:"sessionChange",before:1,after:3,delta:2});
 assert.equal(I.personalWeekInsight(sport.map((d,i)=>i<7?{...d,sessions:[]}:d),["athlete"]),null);
});
