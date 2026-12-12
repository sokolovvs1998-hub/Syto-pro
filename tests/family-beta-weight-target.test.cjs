const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/personalization.js"),"utf8");
const a=s.indexOf("function weightTargetHistory("),b=s.indexOf("root.SytoPersonal =",a);
assert.ok(a>=0&&b>a);
const update=new Function(s.slice(a,b)+";return weightTargetHistory;")();
const keys=["k","p","f","c","fib","water"],targets={k:2200,p:120,f:70,c:250,fib:25,water:2000,weight:90};
test("weight target starts on effective date, preserving nutrient targets and existing future recommendation",()=>{
 const old={from:"2026-12-01",targets,source:"estimated",basis:"profile"};
 const future={from:"2026-12-15",targets:{...targets,k:2100},source:"adaptive",recommendationId:"r"};
 const result=update([old,future],"2026-12-12",85,keys);
 assert.deepEqual(result[0],old);assert.equal(result[1].targets.k,2100);assert.equal(result[1].recommendationId,"r");
 assert.equal(result[1].targets.weight,85);assert.deepEqual(result[2].targets,{...targets,weight:85});
 assert.equal(targets.weight,90);assert.equal(future.targets.weight,90);
});
test("clearing target removes it from effective and future entries but not older dates",()=>{
 const old={from:"2026-12-01",targets},today={from:"2026-12-12",targets:{...targets}};
 const r=update([old,today],"2026-12-12",null,keys);
 assert.equal(r[0].targets.weight,90);assert.equal(r[1].targets.weight,undefined);assert.equal(r[1].targets.k,2200);
 assert.equal(update([],"2026-12-12",80,keys)[0].targets.k,0);
 assert.deepEqual(update([],"2026-12-12",null,keys),[]);
});
