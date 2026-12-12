const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/athlete-ui.js"),"utf8");
const loader=new Function(s.slice(s.indexOf("function familyAnatomyLoader("),s.indexOf("const familyLoadAnatomy="))+";return familyAnatomyLoader;")();
test("optional artwork deduplicates concurrent requests, loads only requested model and retries failures",async()=>{
 const ready=new Set(),calls=[];let fail=true;
 const load=loader(async m=>{calls.push(m);if(m==="female"&&fail)throw Error("network");ready.add(m);},m=>ready.has(m));
 const a=load("male"),b=load("male");assert.equal(a,b);await a;await load("male");
 assert.deepEqual(calls,["male"]);assert.equal(ready.has("female"),false);
 await assert.rejects(load("female"),/network/);fail=false;await load("female");assert.equal(ready.has("female"),true);
 assert.deepEqual(calls,["male","female","female"]);await assert.rejects(load("other"),/Unknown/);
});
