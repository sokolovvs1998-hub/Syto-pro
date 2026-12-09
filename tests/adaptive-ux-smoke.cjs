const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs/promises"),http=require("node:http"),path=require("node:path");
const {chromium}=require("playwright");
test("Russia-first: optional profile, food source, portion review and navigation", {timeout:90000},async()=>{
 const root=path.resolve("dist/preview");
 const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,"http://localhost"),p=path.resolve(root,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
  if(!p.startsWith(root+path.sep))throw Error("path");
  const type={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"}[path.extname(p)]||"application/octet-stream";
  res.writeHead(200,{"Content-Type":type});res.end(await fs.readFile(p));
 }catch{res.end();}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 let browser;
 try{
  browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
  await page.goto("http://127.0.0.1:"+server.address().port+"/");
  await page.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
  assert.equal(await page.locator("#sheet").evaluate(e=>e.open),false);
  await page.locator('[data-action="profile-dismiss"]').click();
  await page.locator('[data-action="addfood"]:visible').first().click();
  await page.locator("#foodSearch").fill("гречка макфа");
  const product=page.locator('[data-action="cartadd"][data-id="ru-fact-makfa-buckwheat-bags"]');
  await product.waitFor();
  await product.click();
  await page.locator("#uxReviewSave").click();
  assert.equal(await page.locator("#uxCartPane").isVisible(),true);
  assert.equal(await page.locator("#uxSearchPane").isVisible(),false);
  await page.locator("#uxCommitSave").click();
  await page.locator("#sheet").waitFor({state:"hidden"});
  const saved=await page.evaluate(()=>S.food.find(x=>x.product.id==="ru-fact-makfa-buckwheat-bags"));
  assert.ok(saved);assert.match(saved.product.sourceUrl,/metro/);
  await page.locator('#nav [data-page="food"]').click();
  await page.locator('[data-signature-target="food-recipes"]').click();
  assert.equal(await page.locator("#food-recipes").isVisible(),true);
  assert.equal(await page.locator("#food-journal").isVisible(),false);
  await page.locator('[data-action="reference-recipes"]').click();
  await page.locator("#referenceRecipeQuery").fill("борщ");
  await page.locator('[data-action="reference-recipe-detail"]').first().waitFor();
  await page.locator('[data-action="reference-recipe-detail"]').first().click();
  assert.ok(await page.locator("#sheetbody").getByText("Ингредиенты",{exact:true}).isVisible());
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});
