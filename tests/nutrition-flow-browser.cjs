const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

async function serve() {
  // CI tests the actual built web app. SYTO_WEB_ROOT also permits testing extracted APK web assets.
  const root=path.resolve(process.env.SYTO_WEB_ROOT||"dist/preview");
  const mime={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".json":"application/json",".wasm":"application/wasm",".png":"image/png"};
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,"http://localhost");
      const name=path.resolve(root,"."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));
      if(!name.startsWith(root+path.sep))throw Error("outside root");
      const contents=await fs.readFile(name);
      res.writeHead(200,{"Content-Type":mime[path.extname(name)]||"application/octet-stream","Cache-Control":"no-store"});
      res.end(contents);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return {server,url:"http://127.0.0.1:"+server.address().port+"/"};
}
test("Nutrition Studio: real diary search, portions, persistence, correction and scan", {timeout:120000}, async t=>{
  const {server,url}=await serve();
  t.after(()=>server.close());
  const executablePath=process.env.SYTO_CHROMIUM;
  const browser=await chromium.launch(executablePath?{executablePath,args:["--no-sandbox","--no-proxy-server"]}:{});
  t.after(()=>browser.close());
  const screenshots=process.env.SYTO_SCREENSHOTS;
  for(const width of [320,390,720]){
    await t.test(width+"px: add two products, validate quantity, save, reload, correct",async()=>{
      const context=await browser.newContext({viewport:{width,height:800},locale:"ru-RU",timezoneId:"Europe/Moscow",colorScheme:width===320?"dark":"light",serviceWorkers:"block"});
      try{
        await context.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
        const page=await context.newPage(),errors=[];
        page.on("pageerror",e=>errors.push(String(e)));
        await page.goto(url);
        await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
        await page.getByRole("button",{name:"Записать еду",exact:true}).first().click();
        await page.locator('#batchForm select[name="meal"]').selectOption("Обед");
        assert.ok(await page.locator("#batchForm .food-filters").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await page.locator("#foodOtherMethods > summary").click();
        assert.ok(await page.locator("#foodOtherMethods [data-action=label-food]").isVisible());
        await page.locator("#foodOtherMethods > summary").click();
        await page.locator("#foodSearch").fill("рис длиннозёрный отварной");
        if(screenshots){await fs.mkdir(screenshots,{recursive:true});await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').waitFor();await page.screenshot({path:path.join(screenshots,"search-"+width+".png")});}
        await page.locator('[data-action="cartadd"][data-id="sr28-20445"]').click();
        const quick=page.locator("#quickMealPortion"),amount=quick.locator("input");
        assert.equal(await quick.isVisible(),true);
        await amount.fill("0");
        assert.equal(await page.locator("#cartQuickSave").isDisabled(),true);
        assert.equal(await page.evaluate(()=>S.food.length),0);
        await quick.locator("[data-quick-grams='150']").click();
        assert.equal(await page.locator("#cartRows input[data-cart='0']").inputValue(),"150");
        await amount.fill("135");
        assert.equal(await page.locator("#cartRows input[data-cart='0']").inputValue(),"135");
        assert.equal(await page.evaluate(()=>cart[0].grams),135);
        assert.match(await page.locator("#quickMealNutrients").innerText(),/ккал · Б/);
        // Pagination doesn't hide the active draft or let another asynchronous search overwrite its amount.
        assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector("#foodList")).maxHeight),"none");
        const fits=await quick.evaluate(node=>node.scrollWidth<=node.clientWidth+1);
        assert.equal(fits,true);
        const saveBox=await page.locator("#cartQuickSave").boundingBox();
        assert.ok(saveBox&&saveBox.y>=0&&saveBox.y+saveBox.height<=800,"Save is reachable without scrolling to the bottom of the results");
        assert.equal(await page.locator("#batchForm button[type=submit]").count(),1);
        if(screenshots){await fs.mkdir(screenshots,{recursive:true});await page.screenshot({path:path.join(screenshots,"portion-"+width+".png")});}
        await quick.locator("[data-quick-next]").click();
        assert.equal(await page.locator("#foodSearch").inputValue(),"");
        assert.equal(await quick.isVisible(),false);
        assert.equal(await page.evaluate(()=>cart[0].grams),135);
        await page.locator("#foodSearch").fill("молоко");
        await page.locator("#foodList [data-action='cartadd']").first().click();
        await quick.locator("input").fill("250");
        assert.equal(await page.evaluate(()=>Array.from(cart[1].product.name).some(letter=>/\p{L}/u.test(letter)&&!/[\p{Script=Cyrillic}\p{Script=Latin}]/u.test(letter))),false,"Russian common-food query should not prioritize an imported mixed-script name");
        // Reverse synchronization: corrections to the full list must update the focused editor as well.
        await page.locator("#cartReview").click();
        await page.locator("#cartRows input[data-cart='1']").fill("245");
        assert.equal(await quick.locator("input").inputValue(),"245");
        const expected=await page.evaluate(()=>cart.map(row=>({id:row.product.id,grams:row.grams,date:cartDay,meal:$("#batchForm").elements.meal.value})));
        assert.equal(expected.length,2);
        assert.equal(await page.evaluate(()=>S.food.length),0);
        await page.locator("#cartQuickSave").click();
        await page.locator("#sheet").waitFor({state:"hidden"});
        const diary=()=>page.evaluate(()=>S.food.map(row=>({id:row.product.id,grams:row.grams,date:row.date,meal:row.meal})));
        assert.deepEqual(await diary(),expected);
        await page.reload();
        await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
        assert.deepEqual(await diary(),expected);
        await page.locator('#nav [data-page="food"]').click();
        if(screenshots)await page.screenshot({path:path.join(screenshots,"diary-"+width+".png")});
        const id=await page.evaluate(()=>S.food[0].id);
        await page.locator('.orbit-meal-entries .atelier-food-face[data-id="'+id+'"]').click();
        await page.locator("#portionForm input[data-single]").fill("180");
        await page.locator("#portionForm button[type=submit],#portionForm button.btn.full").first().click();
        await page.locator("#sheet").waitFor({state:"hidden"});
        expected[0].grams=180;
        assert.deepEqual(await diary(),expected);
        assert.deepEqual(errors,[]);
      }finally{await context.close();}
    });
  }
  await t.test("Breakfast: search with units, use a staple, reopen a portion, save all three",async()=>{
    const page=await browser.newPage({viewport:{width:360,height:760},locale:"ru-RU",serviceWorkers:"block"});
    try{
      await page.goto(url);
      await page.getByRole("button",{name:"Записать еду",exact:true}).first().click();
      await page.locator('#batchForm select[name="meal"]').selectOption("Завтрак");
      const oats=page.locator('[data-action=cartadd][data-id="sr28-08121"]');
      await oats.waitFor();
      assert.ok((await oats.boundingBox()).y<600);
      await oats.click();
      await page.locator("#quickMealPortion input").fill("180");
      await page.locator("[data-quick-next]").click();
      await page.locator("#foodSearch").fill("банан 120 мл");
      await page.locator('[data-action=cartadd][data-id="sr28-09040"]').click();
      assert.equal(await page.locator("#cartQuickSave").isDisabled(),true);
      await page.locator("[data-quick-remove]").click();
      await page.locator("#cartReview").click();
      await page.locator("#foodSearch").fill("банан 0,12 кг");
      await page.locator('[data-action=cartadd][data-id="sr28-09040"]').click();
      assert.equal(await page.locator("#quickMealPortion input").inputValue(),"120");
      await page.locator("[data-quick-next]").click();
      await page.locator("#foodSearch").fill("яйцо варёное 100 г");
      await page.locator('[data-action=cartadd][data-id="sr28-01129"]').click();
      await page.locator("[data-quick-next]").click();
      await page.locator('[data-tray-index="0"]').click();
      await page.locator("#quickMealPortion input").fill("185");
      await page.locator("#cartQuickSave").click();
      await page.locator("#sheet").waitFor({state:"hidden"});
      assert.deepEqual(await page.evaluate(()=>S.food.map(x=>[x.meal,x.product.id,x.grams])),[["Завтрак","sr28-08121",185],["Завтрак","sr28-09040",120],["Завтрак","sr28-01129",100]]);
    }finally{await page.close();}
  });
  await t.test("barcode from dashboard enters meal; no entry before portion confirmation",async()=>{
    const context=await browser.newContext({viewport:{width:390,height:800},locale:"ru-RU",timezoneId:"Europe/Moscow",serviceWorkers:"block"});
    try{
      await context.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
      const page=await context.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(String(e)));
      await page.goto(url);
      await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
      await page.locator('[data-action="scan-direct"]').first().click();
      await page.locator("#scanForm").waitFor();
      const target=await page.evaluate(()=>({meal:returnToMeal.meal,date:returnToMeal.day}));
      await page.locator("#scanForm [name=code]").fill("4600338010984");
      await page.locator("#scanForm button[type=submit]").click();
      await page.locator('[data-action="scan-save"]').waitFor();
      assert.match(await page.locator('[data-action="scan-save"]').innerText(),/Добавить к приёму пищи/);
      await page.locator('[data-action="scan-save"]').click();
      await page.locator("#quickMealPortion input").fill("95");
      assert.equal(await page.evaluate(()=>S.food.length),0);
      await page.locator("#cartQuickSave").click();
      await page.locator("#sheet").waitFor({state:"hidden"});
      assert.deepEqual(await page.evaluate(()=>S.food.map(row=>({meal:row.meal,date:row.date,grams:row.grams,barcode:row.product.barcode}))),[{...target,grams:95,barcode:"4600338010984"}]);
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  });
});
