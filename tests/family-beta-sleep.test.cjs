const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/orbit.js"),"utf8");
const start=s.indexOf("function orbitSleepObservation("),end=s.indexOf("function orbitSleepText(",start);
assert.ok(start>=0&&end>start);
const {observe,week}=new Function(s.slice(start,end)+";return {observe:orbitSleepObservation,week:orbitSleepWeek};")();
test("manual sleep takes priority, including explicit zero; conflicts never invent a reading",()=>{
 assert.deepEqual(observe(0,{value:8,label:"Часы"}),{value:0,source:"Ручная запись",kind:"manual",conflict:false});
 assert.equal(observe(null,{value:8,label:"Часы"}).kind,"device");
 assert.equal(observe(null,{value:8,conflict:true}).value,null);
 assert.equal(observe(null,{value:25}).value,null);
 assert.equal(observe(null,null).kind,"missing");
});
test("weekly mean uses only known observations and counts sources",()=>{
 assert.deepEqual(week([{sleep:0,sleepKind:"manual"},{sleep:8,sleepKind:"device"},{sleep:null,sleepKind:"missing"}]),{average:4,count:2,manual:1,device:1});
 assert.deepEqual(week([{sleep:null}]),{average:null,count:0,manual:0,device:0});
});
