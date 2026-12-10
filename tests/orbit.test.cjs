const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const code=fs.readFileSync(require("node:path").join(__dirname,"../preview/src/orbit.js"),"utf8");
function orbit(){
 const ctx=vm.createContext({document:{addEventListener(){}},localStorage:{getItem:()=>null}});
 vm.runInContext(code,ctx);
 return vm.runInContext("({point:orbitNightPoint,fraction:orbitNightFraction,clock:orbitNightClock})",ctx);
}
test("Orbit dial does not infer stages in gaps and handles interval endpoints",()=>{
 const {point}=orbit(),t={start:0,end:1000,segments:[{start:0,end:300,kind:"deep"},{start:700,end:1000,kind:"rem"}]};
 assert.equal(point(t,0).segment.kind,"deep");
 assert.equal(point(t,.3).segment,null);
 assert.equal(point(t,.5).segment,null);
 assert.equal(point(t,.7).segment.kind,"rem");
 assert.equal(point(t,1).segment.kind,"rem");
 assert.equal(point(t,-5).at,0);
 assert.equal(point(t,2).at,999);
 assert.equal(point(t,NaN),null);
 assert.equal(point({start:0,end:0},0),null);
});
test("Orbit dial uses clockwise positions and recorded timezone",()=>{
 const {fraction,clock}=orbit();
 assert.equal(fraction(0,-1),0);
 assert.equal(fraction(1,0),.25);
 assert.equal(fraction(0,1),.5);
 assert.equal(fraction(-1,0),.75);
 assert.equal(fraction(0,0),null);
 assert.equal(clock(0,180),"03:00");
 assert.equal(clock(0,null),"00:00");
});
