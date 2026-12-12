const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
const cache=new Function(s.slice(s.indexOf("function familySnapshotCache("),s.indexOf("const dailyTotalsCache="))+";return familySnapshotCache;")();
test("bounded memoization reuses values, evicts oldest and invalidates by committed snapshot",()=>{
 const a={},b={},get=cache(2);let calls=0;
 const compute=()=>({number:++calls});
 const first=get(a,"x",compute);
 assert.equal(get(a,"x",compute),first);assert.equal(calls,1);
 get(a,"y",compute);get(a,"z",compute);
 assert.notEqual(get(a,"x",compute),first);assert.equal(calls,4);
 const latest=get(b,"x",compute);assert.equal(latest.number,5);
 assert.equal(get(b,"x",compute),latest);assert.equal(calls,5);
});
test("cache preserves null and zero; failed computations are not cached",()=>{
 const a={},get=cache(2);
 assert.equal(get(a,"zero",()=>0),0);assert.equal(get(a,"zero",()=>99),0);
 assert.equal(get(a,"missing",()=>null),null);assert.equal(get(a,"missing",()=>99),null);
 assert.throws(()=>get(a,"fail",()=>{throw Error("failure")}),/failure/);
 assert.equal(get(a,"fail",()=>42),42);
});
