const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const http=require("node:http");
const fs=require("node:fs/promises");
const path=require("node:path");
test("meal review survives reload and requires confirmation", {timeout:90000}, async()=>{
 const root=path.resolve("dist"), types={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=http.createServer(async(req,res)=>{
  try {
   const pathname=new URL(req.url,"http://localhost").pathname;
   const file=path.resolve(root,"."+pathname+(pathname.endsWith("/")?"index.html":""));
   if(!file.startsWith(root+path.sep))throw Error("path");
   const bytes=await fs.readFile(file);
   res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 let browser;
 try {
  browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:360,height:800},locale:"ru-RU",timezoneId:"Europe/Moscow",serviceWorkers:"block"});
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.goto("http://127.0.0.1:"+server.address().port+"/preview/");
  await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
  assert.equal(await page.locator('[data-action="open-planner"]:visible').count(),1);
  for(const width of [320,360,430]){
   await page.setViewportSize({width,height:800});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,"dashboard overflow at "+width);
  }
  await page.locator('.adaptive-water [data-delta="250"]').click();
  await page.waitForFunction(()=>S.water[day]===250);
  assert.match(await page.locator(".water-reading strong").innerText(),/250/);
  await page.locator('.adaptive-water [data-delta="-250"]').click();
  await page.waitForFunction(()=>S.water[day]===0);
  assert.equal(await page.locator('.adaptive-water [data-delta="-250"]').isDisabled(),true);

  await page.getByRole("button",{name:"Записать еду",exact:true}).click();
  await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
  await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
  const selected=page.locator('[data-action="cartadd"][data-id="sr28-20445"] [data-selected-portion]');
  assert.match(await selected.innerText(),/Выбрано:/);
  await page.locator("#uxReviewSave").click();
  await page.locator('[data-action="cart-portion"][data-amount="150"]').click();
  assert.equal(await page.locator("#cartRows input[type=number]").first().inputValue(),"150");
  assert.equal(await page.evaluate(()=>cart[0].grams),150);
  await page.locator('[data-action="cart-search"]').click();
  assert.match(await selected.innerText(),/150/);
  await page.locator("#uxReviewSave").click();
  await page.locator("#cartRows input[type=number]").first().fill("185");
  await page.locator("#uxCartPane details summary").click();
  await page.locator('#batchForm [name="template"]').fill("Тестовый обед");
  await page.locator('#sheet [data-action="close"]').click();
  await page.reload();
  await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
  await page.locator('.home-draft-resume [data-action="resume-food-draft"]').click();
  assert.equal(await page.locator("#uxCartPane").isVisible(),true);
  assert.equal(await page.locator("#cartRows input[type=number]").first().inputValue(),"185");
  assert.equal(await page.locator('#batchForm [name="template"]').inputValue(),"Тестовый обед");
  assert.equal(await page.evaluate(()=>S.food.length),0);
  await page.locator("#uxCommitSave").click();
  await page.locator("dialog").waitFor({state:"hidden"});
  assert.equal(await page.evaluate(()=>S.food.length),1);
  assert.equal(await page.evaluate(()=>S.food[0].grams),185);
  assert.equal(await page.evaluate(()=>loadScanDraft()),null);
  assert.match(await page.locator('.premium-meal-row').filter({hasText:/Рис/}).innerText(),/ккал/);
  assert.equal(await page.locator(".home-draft-resume").count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await page.getByRole("button",{name:"Записать еду",exact:true}).click();
  await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
  await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
  await page.locator("#uxReviewSave").click();
  const past=page.locator('[data-action="cart-portion"][data-amount="185"]');
  assert.match(await past.innerText(),/Прошлая:/);
  await past.click();
  assert.equal(await page.evaluate(()=>cart[0].grams),185);
  assert.equal(await page.evaluate(()=>S.food.length),1);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
