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
