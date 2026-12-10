const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),path=require("node:path"),http=require("node:http");
const {chromium,webkit}=require("playwright");
const root=path.resolve("dist"),screens=path.resolve("test-results/orbit");
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
test("Orbit real build: navigation, themes, responsive width", {timeout:240000},async t=>{
 const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,"http://localhost"),file=path.resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));if(!file.startsWith(root+path.sep))throw Error("path");res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});res.end(await fs.readFile(file));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));t.after(()=>server.close());
 const engine=process.env.SYTO_BROWSER==="webkit"?webkit:chromium,browser=await engine.launch();t.after(()=>browser.close());
 await fs.mkdir(screens,{recursive:true});
 for(const width of [320,390,430]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,locale:"ru-RU",timezoneId:"Europe/Moscow"});
  try{
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>{errors.push(String(e));console.error("Orbit pageerror:",e.stack||String(e));});
   const url="http://127.0.0.1:"+server.address().port+"/preview/";
   await page.goto(url);await page.locator(".orbit-home").waitFor({timeout:60000});
   const check=async(name)=>{await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" overflows "+width);await page.screenshot({path:path.join(screens,engine.name()+"-"+width+"-"+name+".png"),animations:"disabled"});};
   await check("home");
   await page.locator(".orbit-hero-ring").click();try{await page.locator(".orbit-sleep").waitFor({timeout:8000});}catch(e){console.error("Recovery diagnostics",JSON.stringify(await page.evaluate(()=>({view:document.documentElement.dataset.orbitPage,focus:adaptiveFocus,page,main:document.querySelector("#main")?.innerText.slice(0,400)}))),errors);await check("recovery-failure");throw e;}await check("sleep");
   await page.locator("[data-orbit-sleep-tab=recovery]").click();await page.locator(".atelier-recovery-overview").waitFor();
   await page.locator("[data-orbit-back]").click();await page.locator(".orbit-home").waitFor();
   for(const [key,selector] of [["food",".orbit-food-summary"],["sport",".orbit-training-hero"],["progress",".orbit-analytics-overview"],["settings",".orbit-settings-index"]]){
    await page.locator('#nav [data-page="'+key+'"]').click();await page.locator(selector).waitFor();await check(key);
   }
   await page.locator('[data-signature-target="settings-view"]').click();
   await page.locator(".orbit-appearance").waitFor();await check("appearance");
   await page.locator('[data-orbit-theme="light"]').click();assert.equal(await page.locator("html").getAttribute("data-orbit"),"light");await check("light");
   await page.locator('[data-orbit-theme="orbit"]').click();
   await page.locator("#orbitEffects").uncheck();assert.equal(await page.locator("html").getAttribute("data-orbit-effects"),"false");
   await page.locator("[data-orbit-settings-back]").click();await page.locator(".orbit-settings-index").waitFor();
   await page.locator('#nav [data-page="home"]').click();await page.reload();await page.locator(".orbit-home").waitFor();assert.equal(await page.locator("html").getAttribute("data-orbit-effects"),"false");
   assert.deepEqual(errors,[]);
  }finally{await context.close();}
 }
});
