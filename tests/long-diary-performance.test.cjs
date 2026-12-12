const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/catalog-search.js");
const Search=globalThis.SytoSearch,C=globalThis.SytoCatalog;
function reference(entries,asOf,limit=100){
 const rows=entries.map((entry,i)=>({entry,i})).filter(({entry})=>entry.date<=asOf).sort((a,b)=>a.entry.date.localeCompare(b.entry.date)||a.i-b.i);
 const recent=new Map();rows.slice(-limit).forEach(({entry:{product}},i)=>recent.set(product.id||C.normalize(product.name),i+1));return recent;
}
test("bounded recent product history matches original ranking across 200,000 diary rows",()=>{
 const rows=Array.from({length:200000},(_,i)=>({date:new Date(Date.UTC(2020,0,1+(i*7919)%2600)).toISOString().slice(0,10),product:i%31?{id:"p"+(i%137)}:{name:"Молоко 2,5%"}}));
 for(const cutoff of ["2024-12-31","2026-12-12","2027-12-31"])for(const n of [1,10,100,500]){
  assert.deepEqual([...Search.recentEntries(rows,cutoff,n)],[...reference(rows,cutoff,n)]);
 }
});
test("same-day insertion order, future exclusion and empty history are preserved",()=>{
 const rows=[{date:"2026-12-12",product:{id:"a"}},{date:"2026-12-13",product:{id:"future"}},{date:"2026-12-11",product:{id:"old"}},{date:"2026-12-12",product:{id:"b"}},{date:"2026-12-12",product:{id:"a"}}];
 assert.deepEqual([...Search.recentEntries(rows,"2026-12-12",2)],[["b",1],["a",2]]);
 assert.deepEqual([...Search.recentEntries(rows,"2026-12-10")],[]);
 assert.deepEqual([...Search.recentEntries(rows,"2026-12-12",0)],[...reference(rows,"2026-12-12",0)]);
});
const src=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
const group=new Function(src.slice(src.indexOf("function nutritionByDate("),src.indexOf("let dateIndex;"))+";return nutritionByDate;")();
test("completion verification groups only requested dates without changing comparison semantics",()=>{
 const state={food:[{date:"2026-12-10",id:"a",grams:100},{date:"2026-12-11",id:"b",grams:200},{date:"2026-12-10",id:"c",grams:300}],supps:[{date:"2026-12-10",id:"s",amount:1}]};
 const dates=new Set(["2026-12-10","2026-12-12"]);
 const full=group(state),scoped=group(state,dates);
 assert.equal(scoped.size,1);assert.deepEqual(scoped.get("2026-12-10"),full.get("2026-12-10"));
 assert.equal(scoped.get("2026-12-12"),undefined);
 const next=JSON.parse(JSON.stringify(state));next.food[1].grams=250;
 assert.equal(JSON.stringify(group(next,dates).get("2026-12-10")),JSON.stringify(scoped.get("2026-12-10")));
 next.supps[0].amount=2;
 assert.notEqual(JSON.stringify(group(next,dates).get("2026-12-10")),JSON.stringify(scoped.get("2026-12-10")));
 assert.deepEqual([...group(state,new Set())],[]);
});
