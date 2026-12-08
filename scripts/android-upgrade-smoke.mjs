// Run only on a fresh CI emulator, using two test-only, same-key APKs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const [oldApk,newApk]=process.argv.slice(2);
assert.ok(oldApk&&newApk,"Pass baseline and candidate APK paths");
const app="app.sytopro.mobile",activity=app+"/.MainActivity";
const adb=(...args)=>execFileSync("adb",args,{encoding:"utf8",timeout:120000}).trim();
assert.match(adb("get-serialno"),/^emulator-/,"Refuse to run on a physical device");
async function waitFor(fn,label,ms=120000){
  const deadline=Date.now()+ms;let last;
  while(Date.now()<deadline){
    try{const value=await fn();if(value)return value;}catch(error){last=error;}
    await sleep(1000);
  }
  throw new Error("Timeout: "+label,{cause:last});
}
function launch(){adb("shell","am","start","-W","-n",activity);}
async function connect(){
  const target=await waitFor(async()=>{
    const pid=adb("shell","pidof",app).split(/\s+/)[0];
    if(!pid)return null;
    adb("forward","tcp:9228","localabstract:webview_devtools_remote_"+pid);
    const response=await fetch("http://127.0.0.1:9228/json/list",{signal:AbortSignal.timeout(3000)});
    return (await response.json()).find(t=>t.type==="page"&&t.webSocketDebuggerUrl&&t.url.includes("localhost"));
  },"debug WebView");
  const url=new URL(target.webSocketDebuggerUrl);
  url.hostname="127.0.0.1";url.port="9228";
  const socket=new WebSocket(url);
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("WebSocket open timeout")),10000);
    socket.addEventListener("open",()=>{clearTimeout(timer);resolve();},{once:true});
    socket.addEventListener("error",()=>{clearTimeout(timer);reject(new Error("WebSocket open failed"));},{once:true});
  });
  let seq=0;const pending=new Map();
  socket.addEventListener("message",event=>{
    const message=JSON.parse(event.data),p=pending.get(message.id);
    if(!p)return;
    pending.delete(message.id);clearTimeout(p.timer);
    if(message.error)p.reject(new Error(JSON.stringify(message.error)));else p.resolve(message.result);
  });
  socket.addEventListener("close",()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error("WebView disconnected"));}pending.clear();});
  const call=(method,params)=>new Promise((resolve,reject)=>{
    const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+" timed out"));},30000);
    pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>{
    const result=await call("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  };
  await waitFor(()=>evaluate('typeof db!=="undefined" && !!db && revision>0 && !storageProblem && !!document.querySelector("#main h1")'),"loaded diary");
  return {evaluate,close:()=>socket.close()};
}
const snapshot=String.raw`(async()=>{
  const current=await Store.read(db);
  return {schema:current.schema,revision:current.revision,data:current.data,previous:current.previous,origin:location.origin,
    foodDraft:localStorage.getItem("syto-food-draft-v1"),workoutDraft:localStorage.getItem("syto-active-workout-v1")};
})()`;
const seed=String.raw`(async()=>{
  if(S.food.length||S.weights.length||S.sport.length)throw Error("Nonempty test diary");
  const date=today(),product=C.snapshot(C.products.find(p=>p.id==="sr28-20445"));
  if(!product)throw Error("Missing fixture product");
  const ok=await change(s=>{
    s.profile.name="CI — тест обновления";
    s.food.push({id:"ci-food",date,meal:"Завтрак",grams:185,product});
    s.weights.push({date,kg:91.2});s.water[date]=750;
    s.favorites.push(product.id);
    setTargets(s,{k:2300,p:150,f:75,c:250,fib:30,water:2000},"manual",date);
    s.view={theme:"dark",dense:true,hidden:[]};
    writablePlan(s).slots.push({id:Plan.slotId(date,"Обед"),date,meal:"Обед",logged:false,items:[{product,grams:250}]});
    const stamp=Date.now();
    const health=SytoHealthData.normalize("android",{type:"steps",sourceId:"ci-upgrade",origin:"Synthetic CI",method:"sample",start:stamp-3600000,end:stamp,offset:0,value:1234},stamp);
    if(!health)throw Error("Invalid health fixture");
    SytoHealthData.writable(s).records.push(health);
  });
  if(!ok)throw Error("Seed rejected");
  const next=structuredClone(S);next.water[date]=1000;
  if(!await replaceData(next,true))throw Error("Previous snapshot not saved");
  render();
  foodPicker("Ужин",product);
  rememberScanDraft();
  closeSheet();
  const exercise=Athlete.makeDraft("ci-workout",date,"CI — черновик тренировки",[],Date.now());
  if(!Athlete.validDraft(exercise,validDate)||!persistLive(exercise,null))throw Error("Workout draft rejected");
  return {date,grams:S.food[0].grams,water:S.water[date],hasDraft:!!loadScanDraft(),workout:readLive()?.id};
})()`;
let client;
try{
  const packages=adb("shell","pm","list","packages",app).split("\n");
  assert.ok(!packages.includes("package:"+app),"Emulator must start without SYTO");
  adb("install",oldApk);
  launch();client=await connect();
  const seeded=await client.evaluate(seed);
  assert.equal(seeded.grams,185);assert.equal(seeded.water,1000);assert.equal(seeded.hasDraft,true);assert.equal(seeded.workout,"ci-workout");
  const before=await client.evaluate(snapshot);
  assert.equal(before.previous.water[seeded.date],750);
  assert.ok(before.foodDraft&&before.workoutDraft);
  client.close();client=null;
  adb("shell","am","force-stop",app);
  adb("install","-r",newApk); // No uninstall or pm clear.
  launch();client=await connect();
  const after=await client.evaluate(snapshot);
  assert.deepEqual(after,before,"IndexedDB, previous snapshot, origin and both local drafts must survive unchanged");
  assert.equal(await client.evaluate('S.food[0].grams'),185);
  assert.equal(await client.evaluate('readLive()?.id'),"ci-workout");
  assert.equal(await client.evaluate('loadScanDraft()?.mode'),"batchForm");
  assert.equal(await client.evaluate('!!document.querySelector(".signature-quick")'),true,"New UI loaded");
  // A new user action must persist to the same database.
  assert.equal(await client.evaluate('change(s=>s.water[today()]+=250)'),true);
  client.close();client=null;
  adb("shell","am","force-stop",app);
  launch();client=await connect();
  assert.equal(await client.evaluate('S.water[today()]'),1250);
  const reopened=await client.evaluate(snapshot);
  assert.deepEqual(reopened.data.food,before.data.food);
  assert.deepEqual(reopened.previous,before.previous);
  console.log("PASS: actual emulator installation 0.8 -> 0.9, persisted IndexedDB + previous snapshot + 2 drafts + post-update write");
}finally{
  client?.close();
  try{adb("forward","--remove","tcp:9228");}catch{}
}
