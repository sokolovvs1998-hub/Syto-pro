const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/orbit.js"),"utf8");
const start=s.indexOf("function orbitHRVWeek("),end=s.indexOf("function orbitHRVPanel(",start);
assert.ok(start>=0&&end>start);
const week=new Function(s.slice(start,end)+";return orbitHRVWeek;")();
const row=(value,method="rmssd",label="Health Connect · Samsung Health",conflict=false)=>({value,method,label,conflict});
test("HRV weekly mean uses only a single chosen measurement method and source",()=>{
 assert.deepEqual(week([row(30),row(null),row(50),row(90,"rmssd","Other",true)]),{count:2,mean:40,method:"rmssd",points:[30,null,50,null],mixed:false});
 assert.equal(week([row(30),row(50,"sdnn")]).mean,null);
 assert.equal(week([row(30),row(50,"rmssd","Other")]).mixed,true);
 assert.equal(week([row(null),row(10,"unknown")]).count,0);
 assert.equal(week([row(0),row(20)]).mean,10);
});
