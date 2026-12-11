const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
require("../preview/src/nutrition.js");
const app=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
const recovery=fs.readFileSync(path.join(__dirname,"../preview/src/athlete-wellbeing.js"),"utf8");
const between=(code,start,end)=>{const a=code.indexOf(start),b=code.indexOf(end,a);assert.ok(a>=0&&b>a);return code.slice(a,b);};
const goalLookup=new Function(between(app,"let goalIndexSnapshot","const baseGoalsAt")+";return indexedTargetAt;")();
const date=i=>new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10);
test("indexed goal lookup agrees with original across unsorted multi-year history and snapshot replacement",()=>{
 const history=Array.from({length:2000},(_,i)=>({from:date(i*2),targets:{k:1700+i%800,p:100+i%50}})).reverse();
 for(const i of [-2,0,1,17,366,730,1461,3999,4001])assert.deepEqual(goalLookup(history,date(i)),SytoEngine.targetAt(history,date(i)));
 const replacement=history.map(x=>({...x,targets:{k:x.targets.k+50,p:x.targets.p}}));
 assert.deepEqual(goalLookup(replacement,date(100)),SytoEngine.targetAt(replacement,date(100)));
 assert.equal(goalLookup([],date(100)),null);
});
test("recovery index preserves absent values, manual zero and historical first match, resets on new snapshot",()=>{
 const lookup=new Function("let S;const Athlete={state:s=>s.athlete};const byDate=(kind,date)=>S[kind].filter(x=>x.date===date);"+between(recovery,"let recoveryIndexSnapshot","let recoveryPeriod")+";return {set:s=>S=s,get:recoveryDay};")();
 const d=date(3),rows=[{date:d,sleep:8,feeling:4,readiness:3},{date:d,sleep:9,readiness:5}];
 lookup.set({athlete:{recovery:rows},wellbeing:[{date:d,sleep:0,mood:1}]});
 assert.deepEqual(lookup.get(d),{date:d,sleep:0,feeling:1,readiness:3});
 assert.deepEqual(lookup.get(date(4)),{date:date(4),sleep:null,feeling:null});
 lookup.set({athlete:{recovery:[{date:d,sleep:7,readiness:4}]},wellbeing:[]});
 assert.deepEqual(lookup.get(d),{date:d,sleep:7,feeling:null,readiness:4});
});
