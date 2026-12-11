const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),path=require("node:path"),http=require("node:http");
const {chromium,webkit}=require("playwright");
const root=path.resolve("dist");
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".png":"image/png",".svg":"image/svg+xml",".webp":"image/webp",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
test("Orbit functional acceptance: durable daily records, active workout, backup", {timeout:240000}, async t=>{
 const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,"http://localhost"),file=path.resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));if(!file.startsWith(root+path.sep))throw Error("path");const data=await fs.readFile(file);res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});res.end(data);}catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));t.after(()=>server.close());
 const engine=process.env.SYTO_BROWSER==="webkit"?webkit:chromium,browser=await engine.launch();t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},locale:"ru-RU",timezoneId:"Europe/Moscow",acceptDownloads:true});t.after(()=>context.close());
 const p=await context.newPage(),errors=[];p.setDefaultTimeout(12000);p.on("pageerror",e=>{errors.push(String(e));console.error(e.stack||String(e));});p.on("dialog",d=>d.accept());
 const action=(a)=>p.locator('[data-action="'+a+'"]:visible').first().click();
 const nav=key=>p.locator('#nav [data-page="'+key+'"]').click();
 const submit=id=>p.locator('#'+id+' button[type=submit],#'+id+' button:not([type])').filter({hasText:/Сохранить|Добавить/}).last().click();
 const stable=()=>p.locator("#sheet").waitFor({state:"hidden"});
 const state=()=>p.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{return (await SytoStorage.read(db)).data;}finally{db.close();}});
 const date=()=>p.evaluate(()=>today());
 const waitForState=(fn,arg)=>p.waitForFunction(fn,arg);
 // A dependent scenario must not execute after an earlier failure.
 const scenario=async(name,fn)=>{let failure;await t.test(name,async()=>{try{await fn();}catch(error){failure=error;throw error;}});if(failure)throw failure;};
 try{
 await p.goto("http://127.0.0.1:"+server.address().port+"/preview/");
 await p.locator(".orbit-home").waitFor({timeout:60000});
 const current=await date(),yesterday=await p.evaluate(()=>shift(today(),-1));
 await scenario("calendar and water: correct day, repeated increments, retained open panel",async()=>{
   await p.locator("#dateInput").fill(yesterday);
   await p.waitForFunction(d=>day===d,yesterday);
   await p.locator('[data-orbit-remember="day-metrics"] > summary').click();
   await p.locator('[data-orbit-remember="day-metrics"] [data-action="water"][data-delta="250"]:visible').first().click();
   await waitForState(d=>S.water[d]===250,yesterday);
   assert.equal(await p.locator('[data-orbit-remember="day-metrics"]').getAttribute("open"),"");
   await p.locator('[data-action="water"][data-delta="250"]').click();
   await waitForState(d=>S.water[d]===500,yesterday);
   assert.equal((await state()).water[yesterday],500);
   await p.locator("#dateInput").fill(current);await p.waitForFunction(d=>day===d,current);
   assert.equal((await state()).water[current]||0,0);
 });
 await scenario("food: search, portion, confirm, edit and persisted totals",async()=>{
   await nav("food");
   await p.locator('.orbit-meal[data-meal="Завтрак"]').click();
   await p.locator("#foodSearch").fill("рис длиннозёрный отварной");
   await p.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
   await p.locator("#cartRows input[type=number]").first().fill("185");
   await p.locator('#batchForm button[type=submit]').click();await stable();
   let s=await state();assert.equal(s.food.length,1);assert.equal(s.food[0].grams,185);assert.equal(s.food[0].date,current);assert.equal(s.food[0].meal,"Завтрак");
   await action("complete22");await p.waitForFunction(()=>completeDay(day));
   await p.locator('.orbit-meal[data-meal="Завтрак"]').click();
   await p.locator("#cartRows input[type=number]").first().fill("200");
   await p.locator('#batchForm button[type=submit]').click();await stable();
   s=await state();assert.equal(s.food.length,1);assert.equal(s.food[0].grams,200);assert.equal(s.completedDays.some(x=>x.date===current),false);
   await p.reload();await p.locator(".orbit-home").waitFor();await nav("food");
   assert.equal((await state()).food[0].grams,200);
   assert.equal(await p.locator(".orbit-food-ring strong").innerText(),await p.evaluate(()=>num(totals(day).k)));
 });
 await scenario("meal photo: upload, save, reload and retain original diary",async()=>{
   await p.locator('[data-orbit-remember="meal-details"] > summary').click();
   await p.locator('[data-action="food-photo"][data-meal="Завтрак"]').click();
   const image=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=80;c.height=80;const ctx=c.getContext("2d");ctx.fillStyle="#7a4151";ctx.fillRect(0,0,80,80);return c.toDataURL("image/png").split(",")[1];});
   await p.locator('#foodPhotoForm input[name="gallery"]').setInputFiles({name:"meal.png",mimeType:"image/png",buffer:Buffer.from(image,"base64")});
   await p.locator('#foodPhotoForm button[type=submit]').click();
   await waitForState(d=>S.foodPhotos?.some(x=>x.date===d&&x.meal==="Завтрак"),current);
   await action("close");await stable();
   await p.locator('.orbit-meal[data-meal="Завтрак"] img').waitFor();
   await p.reload();await p.locator(".orbit-home").waitFor();await nav("food");
   await p.locator('.orbit-meal[data-meal="Завтрак"] img').waitFor();
   assert.equal((await state()).food[0].grams,200);
 });
 await scenario("recovery and weight: observations survive reload",async()=>{
   await nav("home");await p.locator(".orbit-hero-ring").click();
   await p.locator(".orbit-sleep").waitFor();await action("athlete-recovery");
   await p.locator('#athleteRecovery input[name="sleep"]').fill("7.5");
   await p.locator('#athleteRecovery input[name="pulse"]').fill("62");
   await p.locator('#athleteRecovery input[name="readiness"][value="4"]').check();
   await p.locator('#athleteRecovery button[type=submit]').click();await stable();
   assert.equal((await state()).wellbeing.find(x=>x.date===current).sleep,7.5);
   await action("orbit-back");assert.equal(await p.locator(".orbit-hero-ring strong").innerText(),"4/5");
   await nav("progress");await p.locator('[data-signature-target="progress-body"]').click();
   await p.locator('.orbit-body-overview [data-action="weight"]').click();
   await p.locator('#weightForm input[name="kg"]').fill("83.4");await submit("weightForm");await stable();
   assert.equal((await state()).weights.find(x=>x.date===current).kg,83.4);
   await p.reload();await p.locator(".orbit-home").waitFor();assert.equal(await p.locator(".orbit-hero-ring strong").innerText(),"4/5");
 });
 await scenario("active training: valid set, real countdown, saved draft and resume",async()=>{
   await nav("sport");await p.locator('.orbit-training-hero [data-action="athlete-start"]').click();await action("athlete-add");
   await p.locator("#athlete-search").fill("жим лёжа");await p.locator('[data-action="athlete-pick"][data-id="bench-press"]').click();
   const first=p.locator('[data-ex-index="0"] [data-set-index="0"]');
   await first.getByLabel("Повторы",{exact:true}).fill("8");await first.getByLabel("Кг",{exact:true}).fill("60");await first.locator('[data-action="athlete-check"]').click();
   assert.equal(await p.locator("#athlete-progress").innerText(),"Подходы: 1 / 1");
   const draft=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("syto-active-workout-v1")));
   const before=await draft();assert.ok(before.restUntil>before.restStartedAt);
   await action("athlete-rest-more");assert.equal((await draft()).restUntil,before.restUntil+30000);
   await p.reload();await p.locator(".orbit-home").waitFor();await nav("sport");await p.locator('.orbit-training-hero [data-action="athlete-start"]').click();
   assert.equal(await p.locator("#athlete-progress").innerText(),"Подходы: 1 / 1");assert.equal((await draft()).exercises[0].sets[0].reps,8);
   await action("athlete-rest-end");assert.equal((await draft()).restUntil,null);
   await action("close");await stable();
 });
 await scenario("backup: checksum envelope contains actual records and restore preserves them",async()=>{
   await nav("settings");await p.locator('[data-signature-target="settings-backup"]').click();
   const downloaded=p.waitForEvent("download");await action("export");const file=await fs.readFile(await (await downloaded).path());
   const envelope=JSON.parse(file);assert.equal(envelope.format,"syto-pro-backup-v3");assert.equal(envelope.sha256.length,64);
   const data=JSON.parse(envelope.payload);assert.equal(data.food[0].grams,200);assert.equal(data.water[yesterday],500);assert.equal(data.weights.find(x=>x.date===current).kg,83.4);assert.equal(data.foodPhotos.length,1);
   await p.locator("#importFile").setInputFiles({name:"orbit-backup.json",mimeType:"application/json",buffer:file});
   await p.getByText("Копия восстановлена",{exact:true}).waitFor();
   const restored=await state();assert.deepEqual(restored.food,data.food);assert.deepEqual(restored.foodPhotos,data.foodPhotos);assert.deepEqual(restored.water,data.water);
 });
 assert.deepEqual(errors,[]);
 }catch(e){console.error("Orbit acceptance failure",await p.evaluate(()=>({page,day,main:document.querySelector("#main")?.innerText.slice(0,300),sheet:document.querySelector("#sheetbody")?.innerText.slice(0,300)})).catch(()=>null));await fs.mkdir("test-results/orbit",{recursive:true});await p.screenshot({path:"test-results/orbit/"+engine.name()+"-functional-failure.png"}).catch(()=>{});throw e;}
});
