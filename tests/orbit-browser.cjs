const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),path=require("node:path"),http=require("node:http");
const {chromium,webkit}=require("playwright");
const root=path.resolve("dist"),screens=path.resolve("test-results/orbit");
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
test("Orbit real build: navigation, themes, responsive width", {timeout:240000},async t=>{
 const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,"http://localhost"),file=path.resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));if(!file.startsWith(root+path.sep))throw Error("path");res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});res.end(await fs.readFile(file));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));t.after(()=>server.close());
 const engine=process.env.SYTO_BROWSER==="webkit"?webkit:chromium,browser=await engine.launch();t.after(()=>browser.close());
 await fs.mkdir(screens,{recursive:true});
 for(const width of [320,360,390,412,430]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,locale:"ru-RU",timezoneId:"Europe/Moscow"});
  try{
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>{errors.push(String(e));console.error("Orbit pageerror:",e.stack||String(e));});
   const url="http://127.0.0.1:"+server.address().port+"/preview/";
   await page.goto(url);await page.locator(".orbit-home").waitFor({timeout:60000});
   const check=async(name)=>{await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().endTime<=700).map(a=>a.finished));});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" overflows "+width);await page.screenshot({path:path.join(screens,engine.name()+"-"+width+"-"+name+".png"),animations:"disabled"});};
   const circle=async(selector)=>{const box=await page.locator(selector).boundingBox();assert.ok(box&&box.width>0&&Math.abs(box.width-box.height)<=1.5,selector+" is not square at "+width+": "+JSON.stringify(box));};
   // Organic is the fresh-install default. Test it against the same real diary engine.
   assert.equal(await page.locator("html").getAttribute("data-orbit"),"organic");
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()),"#f5f7fb");
   await page.locator(".organic-energy").waitFor();
   assert.equal(await page.locator(".organic-energy .organic-empty").innerText(),"Пока нет записей");
   assert.equal(await page.locator(".organic-ticks, .organic-energy .family-macro").count(),0);
   const capture=await page.locator('.family-quick [data-action="addfood"]').boundingBox();
   const navBar=await page.locator("#nav").boundingBox();
   assert.ok(capture && navBar && capture.y>=0 && capture.y+capture.height<=navBar.y,"capture obscured at "+width);
   assert.equal(await page.locator(".organic-energy>.home-backdrop[data-preset=mountain]").count(),1);
   await check("organic-home");
   await page.locator(".organic-energy-open").click();
   await page.locator(".family-food-summary").waitFor();
   await check("organic-food");
   assert.equal(await page.locator('.atelier-section-tabs button[aria-pressed="true"]:visible').first().evaluate(el=>getComputedStyle(el).color),"rgb(255, 255, 255)");
   assert.equal(await page.locator('button.btn[data-action="addfood"]:visible').first().evaluate(el=>getComputedStyle(el).color),"rgb(255, 255, 255)");
   if(width===390){
     await page.locator('[data-atelier-group="food"] [data-signature-target="food-recipes"]').click();await page.locator('#food-recipes').waitFor({state:"visible"});await check("organic-kitchen");
     await page.locator('#nav [data-page="sport"]').click();await page.locator('.orbit-training-hero').waitFor();await check("organic-sport");
     await page.locator('#nav [data-page="progress"]').click();await page.locator('#familyProgressSection').waitFor();await check("organic-progress");
     assert.equal(await page.locator('.orbit-analytics-overview .orbit-analytics-bars').count(),0,"no empty sleep graph without readings");
     assert.equal(await page.locator('.orbit-analytics-overview .orbit-analysis-pair').count(),0,"sleep metric must not repeat in adjacent cards");
     await page.locator('#nav [data-page="home"]').click();await page.locator('.organic-home .orbit-recovery-link').click();await page.locator('.orbit-sleep').waitFor();await check("organic-sleep");
     await page.locator('[data-orbit-sleep-tab="recovery"]').click();await page.locator('.atelier-recovery-overview').waitFor();await check("organic-recovery");
     await page.locator('[data-orbit-back]').click();await page.locator('.organic-home').waitFor();
     await page.locator('#nav [data-page="settings"]').click();await page.locator('.orbit-settings-index').waitFor();
     assert.equal(await page.locator('.orbit-settings-index .signature-action').first().evaluate(el=>getComputedStyle(el).borderRadius),"0px");
     await check("organic-settings");
   }
   await page.locator('#nav [data-page="home"]').click();
   await page.locator('.orbit-home [data-home-style]').click();
   await page.locator('#homeStylePreview .organic-energy').waitFor();
   await page.locator('[data-home-preset="stone"]').click();
   assert.equal(await page.locator('#homeStylePreview .home-backdrop[data-preset="stone"]').count(),1);
   await page.locator('dialog [data-action="close"]').click();
   await page.locator('#nav [data-page="settings"]').click();
   await page.locator('[data-signature-target="settings-view"]').click();
   await page.locator('[data-orbit-theme="organic-dark"]').click();
   assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()),"#0c1323");
   await page.locator('#nav [data-page="home"]').click();
   await check("organic-dark");
   // Continue legacy Orbit regression tests explicitly in that theme.
   await page.locator('#nav [data-page="settings"]').click();
   await page.locator('[data-signature-target="settings-view"]').click();
   await page.locator('[data-orbit-theme="orbit"]').click();
   await page.locator('#nav [data-page="home"]').click();
   await page.locator('.orbit-home [data-home-style]').click();
   await page.locator('[data-home-preset="plain"]').click();
   await page.locator('#homeStyleForm button[type="submit"]').click();
   await page.locator("#sheet").waitFor({state:"hidden"});
   await check("home");await circle('.orbit-home button.orbit-hero-ring[aria-label="Открыть дневник питания"]');await circle('.orbit-home button.orbit-hero-ring .orbit-circle');
   assert.equal(await page.evaluate(async()=>{const img=new Image();img.src="./assets/orbit/planet.svg";try{await img.decode();return img.naturalWidth>0;}catch{return false;}}),true,"local planet artwork must decode");
   assert.equal(await page.locator(".family-quick button").count(),4);
   assert.equal(await page.locator("html").getAttribute("data-orbit-accent"),"green");
   await page.getByRole("button",{name:"Открыть дневник питания"}).click();await page.locator(".family-food-summary").waitFor();
   await page.locator('#nav [data-page="home"]').click();
   await page.locator('.family-quick [data-section="food-recipes"]').click();await page.locator("#food-recipes").waitFor({state:"visible"});await check("recipes");
   await page.locator('#nav [data-page="home"]').click();
   await page.locator('.family-quick [data-action="orbit-favorites"]').click();await page.locator("#batchForm").waitFor();assert.equal(await page.locator('#batchForm [data-action="favfilter"]').getAttribute("aria-pressed"),"true");await check("favorites");await page.locator('dialog [data-action="close"]').click();
   await page.locator('.family-quick [data-action="scan-direct"]').click();await page.locator("#scanForm").waitFor();assert.equal(await page.locator("#scanVideo").isVisible(),false);await check("scanner");await page.locator('dialog [data-action="close"]').click();
   await page.locator(".orbit-home .orbit-recovery-link").click();try{await page.locator(".orbit-sleep").waitFor({timeout:8000});}catch(e){console.error("Recovery diagnostics",JSON.stringify(await page.evaluate(()=>({view:document.documentElement.dataset.orbitPage,focus:adaptiveFocus,page,main:document.querySelector("#main")?.innerText.slice(0,400)}))),errors);await check("recovery-failure");throw e;}await check("sleep");await circle(".orbit-night-ring");await circle(".orbit-night-ring svg");
   await page.locator("[data-orbit-sleep-tab=recovery]").click();await page.locator(".atelier-recovery-overview").waitFor({timeout:8000});await check("recovery");assert.equal(await page.locator("[data-orbit-sleep-tab=recovery]").evaluate(el=>getComputedStyle(el).whiteSpace),"nowrap");
   await page.locator("[data-orbit-sleep-tab=hrv]").click();await page.locator("[data-orbit-sleep-tab=hrv][aria-pressed=true]").waitFor({timeout:8000});await check("hrv");assert.equal(await page.locator(".family-hrv-card").count(),2);assert.equal(await page.locator(".family-hrv-week button").count(),7);
   await page.locator("[data-orbit-back]").click();await page.locator(".orbit-home").waitFor();
   await page.locator('#nav [data-page="food"]').click();await page.locator('[data-signature-target="food-journal"]').click();
   for(const [key,selector] of [["food",".orbit-food-summary"],["sport",".orbit-training-hero"],["progress",".orbit-analytics-overview"],["settings",".orbit-settings-index"]]){
    await page.locator('#nav [data-page="'+key+'"]').click();await page.locator(selector).waitFor({timeout:10000});await check(key);
    if(key==="food")assert.equal(await page.locator(".family-food-summary .family-macro").count(),3);
    if(key==="sport"){assert.equal(await page.locator(".orbit-training-cover").evaluate(async img=>{await img.decode();const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;let opaque=0;for(let i=3;i<data.length;i+=4)if(data[i]>128)opaque++;return opaque>canvas.width*canvas.height*.12;}),true,"approved cover artwork must be visible");assert.equal(await page.locator(".atelier-program-card").count(),1);}
    if(key==="progress"){assert.equal(await page.locator("[data-action=orbit-analytics-day]").count(),0,"fresh diary has no invented sleep graph");assert.match(await page.locator(".orbit-analytics-empty").first().innerText(),/Нет записей сна/);await page.locator("#familyProgressSection").selectOption("progress-body");await page.locator(".orbit-body-overview").waitFor();assert.equal(await page.locator(".orbit-body-overview .orbit-body-readings>div").count(),3);assert.equal(await page.locator(".orbit-body-figure").count(),0);await check("body");await page.locator("#familyProgressSection").selectOption("progress-comparison");await page.locator(selector).waitFor();}
   }
   await page.locator('[data-signature-target="settings-view"]').click();
   await page.locator(".orbit-appearance").waitFor();await check("appearance");
   await page.locator('[data-orbit-theme="light"]').click();assert.equal(await page.locator("html").getAttribute("data-orbit"),"light");await check("light");
   await page.locator('[data-orbit-theme="orbit"]').click();
   await page.locator("#orbitEffects").uncheck();assert.equal(await page.locator("html").getAttribute("data-orbit-effects"),"false");
   await page.locator("[data-orbit-settings-back]").click();await page.locator(".orbit-settings-index").waitFor();
   await page.locator('#nav [data-page="home"]').click();await page.reload();await page.locator(".orbit-home").waitFor();assert.equal(await page.locator("html").getAttribute("data-orbit-effects"),"false");
   const openStyle=()=>page.locator(".orbit-home [data-home-style]").click();
   await openStyle();
   assert.equal(await page.locator("#homeStylePreview .family-energy-preview .family-macro").count(),3);
   await page.locator('[data-home-preset="mountain"]').click();
   assert.equal(await page.locator('#homeStylePreview .home-backdrop[data-preset="mountain"]').count(),1);
   assert.equal(await page.locator('.orbit-home .family-energy-card > .home-backdrop').count(),0);
   await page.locator('dialog [data-action="close"]').click();
   await openStyle();
   assert.equal(await page.locator('[data-home-preset="plain"]').getAttribute("aria-pressed"),"true");
   await page.locator('[data-home-preset="mountain"]').click();
   await page.locator('#homeStyleForm button[type="submit"]').click();
   await page.locator("#sheet").waitFor({state:"hidden"});
   await page.reload();await page.locator(".orbit-home").waitFor();
   assert.equal(await page.locator('.orbit-home .family-energy-card > .home-backdrop[data-preset="mountain"]').count(),1);
   await check("mountain");
   if(width===390){
     await openStyle();
     const png=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=80;c.height=60;const ctx=c.getContext("2d");ctx.fillStyle="#2f8d7b";ctx.fillRect(0,0,80,60);return c.toDataURL("image/png").split(",")[1];});
     await page.locator("#homeStylePhoto").setInputFiles({name:"test.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
     await page.locator('#homeStylePreview .home-backdrop[data-preset="photo"] img').waitFor();
     await page.locator('#homeStyleForm button[type="submit"]').click();await page.locator("#sheet").waitFor({state:"hidden"});
     await page.reload();await page.locator(".orbit-home").waitFor();
     assert.equal(await page.locator(".orbit-home .family-energy-card .home-backdrop img").evaluate(async im=>{await im.decode();return im.naturalWidth>0;}),true);
     await openStyle();await page.locator("[data-home-photo-remove]").click();await page.locator('#homeStyleForm button[type="submit"]').click();await page.locator("#sheet").waitFor({state:"hidden"});
     assert.equal(await page.locator(".orbit-home .family-energy-card .home-backdrop").count(),0);
     assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("syto-home-style-v1")).photo),"");
   }
   assert.deepEqual(errors,[]);
  }catch(error){const page=context.pages()[0];if(page){console.error("Failed width",width,await page.evaluate(()=>({view:document.documentElement.dataset.orbitPage,active:document.activeElement?.outerHTML.slice(0,300),main:document.querySelector("#main")?.innerText.slice(0,400)})).catch(()=>null));await page.screenshot({path:path.join(screens,engine.name()+"-"+width+"-failure.png")}).catch(()=>{});}throw error;}finally{await context.close();}
 }
 const wide=await browser.newContext({viewport:{width:1024,height:768},locale:"ru-RU"});
 try{const page=await wide.newPage();await page.goto("http://127.0.0.1:"+server.address().port+"/preview/");await page.locator(".organic-energy").waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"wide home overflows");await page.screenshot({path:path.join(screens,engine.name()+"-1024-organic-home.png"),animations:"disabled"});}finally{await wide.close();}
});
