const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

function setup(){
  const timers=new Map();
  let prefs, id=0;
  const ctx=vm.createContext({
    S:{healthData:{version:1,sources:{android:{enabled:true}},records:[],choices:{}}},
    db:{},busy:false,storageProblem:"",revision:1,render(){},
    document:{hidden:false,querySelector:()=>null,addEventListener(){}},
    addEventListener(){},today:()=>new Date().toISOString().slice(0,10),
    shift:()=>new Date(Date.now()-6*86400000).toISOString().slice(0,10),
    localStorage:{getItem:()=>prefs,setItem:(_,s)=>{prefs=s;}},
    setTimeout(fn){timers.set(++id,fn);return id;},clearTimeout(k){timers.delete(k);},
    async change(fn){fn(ctx.S);ctx.revision++;return true;},
    SytoPlatform:{
      healthProvider:()=>"android",
      healthStatus:async()=>({available:true,types:["sleep","steps"],granted:["sleep","steps"]}),
      healthRead:async({from})=>({records:[{type:"steps",sourceId:"one",origin:"watch",method:"sample",
        start:from+3600000,end:from+7200000,offset:180,value:123}]})
    }
  });
  ctx.window=ctx;ctx.$=()=>ctx.document;
  const run=s=>vm.runInContext(s,ctx);
  for(const name of ["health-data","health-data-ui"])
    run(fs.readFileSync(path.join(__dirname,"../preview/src",name+".js"),"utf8"));
  ctx.atelierSyncSet("android",true,["sleep","steps"]);
  return {ctx,timers,run,async tick(){
    const pending=[...timers.values()];timers.clear();
    for(const fn of pending)await fn();
  }};
}

test("foreground reports missing sleep even when steps were received",async()=>{
  const {ctx,run}=setup();
  await ctx.atelierForegroundHealthSync();
  assert.equal(ctx.S.healthData.records.length,1);
  assert.match(run("atelierSyncMessage"),/Время сна — нет записей/);
});
test("a diary edit discards the stale batch and triggers a fresh read",async()=>{
  const {ctx,timers,tick}=setup();
  const read=ctx.SytoPlatform.healthRead;
  let calls=0;
  ctx.SytoPlatform.healthRead=async range=>{
    if(++calls===1)ctx.revision++;
    return read(range);
  };
  await ctx.atelierForegroundHealthSync();
  assert.equal(ctx.S.healthData.records.length,0);
  assert.equal(timers.size,1);
  await tick();
  assert.equal(calls,2);
  assert.equal(ctx.S.healthData.records.length,1);
  assert.equal(timers.size,0);
});
test("busy retries coalesce and respect opt-out",async()=>{
  const {ctx,timers,tick}=setup();
  ctx.busy=true;
  await ctx.atelierForegroundHealthSync();
  await ctx.atelierForegroundHealthSync();
  assert.equal(timers.size,1);
  ctx.atelierSyncSet("android",false);
  ctx.busy=false;
  await tick();
  assert.equal(ctx.S.healthData.records.length,0);
  assert.equal(timers.size,0);
});
test("a long-running form cannot trigger unbounded retries",async()=>{
  const {ctx,timers,tick}=setup();
  ctx.document.querySelector=()=>({});
  await ctx.atelierForegroundHealthSync();
  for(let i=0;i<5;i++)await tick();
  assert.equal(timers.size,0);
  assert.equal(ctx.S.healthData.records.length,0);
});
test("permission revoked during read prevents saving",async()=>{
  const {ctx,run,timers}=setup();
  const read=ctx.SytoPlatform.healthRead;
  ctx.SytoPlatform.healthRead=async range=>{
    ctx.SytoPlatform.healthStatus=async()=>({available:true,granted:["sleep"]});
    return read(range);
  };
  await ctx.atelierForegroundHealthSync();
  assert.equal(ctx.S.healthData.records.length,0);
  assert.match(run("atelierSyncMessage"),/Нет доступа/);
  assert.equal(timers.size,0);
});
test("partial permissions allow steps and explain missing access to sleep",async()=>{
  const {ctx,run}=setup();
  ctx.SytoPlatform.healthStatus=async()=>({available:true,types:["sleep","steps"],granted:["steps"]});
  await ctx.atelierForegroundHealthSync();
  assert.equal(ctx.S.healthData.records.length,1);
  assert.match(run("atelierSyncMessage"),/Время сна — нет доступа/);
});
test("overnight sleep and last daily weight use local dates and survive repeated imports",async()=>{
  const {ctx,run}=setup();
  ctx.atelierSyncSet("android",true,["sleep","weight"]);
  ctx.SytoPlatform.healthStatus=async()=>({available:true,types:["sleep","weight"],granted:["sleep","weight"]});
  const local=new Date(Date.now()+180*60000-86400000).toISOString().slice(0,10);
  const end=Date.parse(local+"T07:00:00+03:00");
  const row={origin:"watch",offset:180,offsetEnd:180};
  ctx.SytoPlatform.healthRead=async()=>({records:[
    {...row,type:"sleep",sourceId:"night",start:end-8*3600000,end,method:"asleep",value:8},
    {...row,type:"weight",sourceId:"second",start:end,end,method:"sample",value:80},
    {...row,type:"weight",sourceId:"first",start:end-6*3600000,end:end-6*3600000,method:"sample",value:81}
  ]});
  await ctx.atelierForegroundHealthSync(true);
  await ctx.atelierForegroundHealthSync(true);
  assert.equal(ctx.S.healthData.records.length,3);
  assert.equal(run('Health.daily(S.healthData,"sleep").observations').get(local),8);
  assert.equal(run('Health.daily(S.healthData,"weight").observations').get(local),80);
});
