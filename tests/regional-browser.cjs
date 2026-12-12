// Real browser integration; fixtures never enter a published catalog.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
async function serve(){
 const base=path.resolve('dist');
 const server=http.createServer(async(req,res)=>{
  try{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.resolve(base,'.'+pathname+(pathname.endsWith('/')?'index.html':''));if(!file.startsWith(base+'/'))throw Error('path');
   const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':file.endsWith('.js')?'application/javascript':file.endsWith('.html')?'text/html':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'application/octet-stream'});res.end(data);
  }catch{res.writeHead(404);res.end();}
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));return server;
}
test('regional products: search → diary / recipe / plan, barcode, offline reload and immutable history',{timeout:120000},async t=>{
 const server=await serve();t.after(()=>server.close());
 const browser=await chromium.launch({...(process.env.SYTO_CHROMIUM?{executablePath:process.env.SYTO_CHROMIUM}:{}),args:['--no-sandbox','--no-proxy-server']});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},locale:'ru-RU',timezoneId:'Europe/Moscow'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(`http://127.0.0.1:${server.address().port}/preview/`);
 await page.waitForFunction(()=>typeof S!=='undefined'&&Array.isArray(S.food)&&typeof foodPicker==='function');
 const sample=await page.evaluate(async()=>{await SytoRegional.load();return (await SytoRegional.search('творог',{limit:1})).items[0];});
 assert.ok(sample);
 const before=await page.evaluate(()=>({food:S.food,recipes:S.recipes,favorites:S.favorites}));
 await page.evaluate(()=>foodPicker('Завтрак'));
 await page.locator('#foodSearch').fill(sample.barcode);
 await page.locator(`[data-action=cartfav][data-id="${sample.id}"]`).click();
 await page.locator(`[data-action=cartadd][data-id="${sample.id}"]`).click();
 await page.locator('#batchForm input[data-cart]').fill('150');
 await page.locator('#batchForm button[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
 const entry=await page.evaluate(id=>S.food.find(x=>x.product.id===id),sample.id);assert.equal(entry.grams,150);assert.equal(entry.product.k,sample.k);
 assert.equal(await page.evaluate(id=>S.favorites.includes(id),sample.id),true);
 // Recipe composition uses the same picker path and preserves product identity.
 await page.evaluate(()=>recipeForm());
 await page.locator('#recipeForm [name=title]').fill('Региональный рецепт');
 await page.locator('#recipeSearch').fill(sample.barcode);
 await page.locator(`[data-action=recipe-add][data-id="${sample.id}"]`).click();
 await page.locator('#recipeForm [name=cooked]').fill('100');await page.locator('#recipeForm [name=servings]').fill('1');
 await page.locator('#recipeForm button[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
 assert.equal(await page.evaluate(()=>S.recipes.at(-1).items[0].product.id),sample.id);
 // Planning must not change diary totals before actually logging a planned meal.
 await page.evaluate(()=>foodPicker('Ужин',null,false,{date:shift(today(),1),meal:'Ужин'}));
 await page.locator('#foodSearch').fill(sample.barcode);await page.locator(`[data-action=cartadd][data-id="${sample.id}"]`).click();
 await page.locator('#batchForm button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
 assert.equal(await page.evaluate(()=>S.nutritionPlan.slots.at(-1).items[0].product.id),sample.id);
 assert.equal(await page.evaluate(()=>S.food.length),before.food.length+1);
 await page.evaluate(code=>openScanner(code),sample.barcode);
 await page.locator('#scanForm button[type=submit]').click();await page.locator('#scanResult [data-action=scan-save]').waitFor();
 assert.equal(await page.evaluate(()=>scannedProduct.id),sample.id);await page.locator('[data-action=close]').first().click();
 // Backup roundtrip validates regional snapshots without a schema migration.
 const backup=await page.evaluate(async()=>{const db=await SytoStorage.open(indexedDB);try{return (await SytoStorage.read(db)).data;}finally{db.close();}});
 assert.equal(backup.food.at(-1).product.id,sample.id);
 assert.equal(await page.evaluate(async()=>valid(await SytoStorage.decode(await SytoStorage.encode(S),valid,migrate))),true);
 assert.equal(backup.food.at(-1).product.license,sample.license);
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();await page.waitForFunction(()=>typeof S!=='undefined'&&Array.isArray(S.food));
 assert.equal(await page.evaluate(async code=>(await SytoRegional.lookup(code)).id,sample.barcode),sample.id);
 await page.evaluate(()=>foodPicker('Обед'));await page.locator('#foodSearch').fill(sample.barcode);await page.locator(`[data-action=cartadd][data-id="${sample.id}"]`).waitFor();
 assert.deepEqual(await page.evaluate(id=>S.food.find(x=>x.id===id),entry.id),entry);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({browser:await browser.version(),newProduct:sample.id,diary:true,recipe:true,plan:true,barcode:true,offline:true,historyUnchanged:true}));
});
