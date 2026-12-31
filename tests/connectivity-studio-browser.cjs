const {chromium}=require("playwright");
const fs=require("fs"),path=require("path"),assert=require("assert/strict");
(async()=>{
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
try{
 for(const width of [320,390,480]){
  const page=await browser.newPage({viewport:{width,height:850}});
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  const css=["base","design","signature","evolution","adaptive","atelier","orbit","organic"].map(f=>fs.readFileSync(path.resolve("preview/src/"+f+".css"),"utf8")).join("\n");
  await page.setContent('<!DOCTYPE html><html lang="ru" data-theme="light"><head><style>'+css+'</style></head><body><main id="main"></main><dialog id="sheet" class="sheet"><div class="sheetinner" id="sheetbody"></div></dialog></body></html>');
  await page.addScriptTag({content:`
  const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),fmt=(v,d=0)=>v==null?"—":Number(v).toLocaleString("ru",{maximumFractionDigits:d}),num=fmt;
  const today=()=>"2026-12-31",shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),dateLabel=d=>d.slice(8)+"."+d.slice(5,7);
  let S={custom:[]},returnToMeal=null,busy=false,db=null,storageProblem=false,revision=0;
  const SytoPlatform={healthProvider:()=>"android"};
  const SytoBrands={load:async()=>{},lookup:()=>null,lookupUsda:async()=>null,usdaSource:"USDA Branded"};
  const nutrient=p=>p&&Number.isFinite(p.k);
  const rememberScanDraft=()=>{},notify=()=>{};
  const openSheet=(title,markup)=>{$("#sheetbody").innerHTML='<div class="row between sheethead"><h2 id="sheetTitle">'+title+'</h2><button class="iconbtn">×</button></div>'+markup;if(!$("#sheet").open)$("#sheet").showModal();};
  const importedHealthSeries=k=>SytoHealthData.daily(SytoHealthData.state(S),k);
  `});
  for(const f of ["scan","scan-ui","label-parser","ocr-ui","health-data","health-data-ui"])await page.addScriptTag({path:path.resolve("preview/src/"+f+".js")});
  await page.evaluate(()=>{ S.custom.push({id:"sample",name:"Йогурт натуральный",barcode:"4600338010984",k:82,p:5,f:3,c:8,unit:"g"});openScanner("4600338010984");});
  await page.locator("#scanForm button[type=submit]").click();
  await page.locator(".scan-studio-result h3").waitFor();
  assert.match(await page.locator(".scan-studio-result").innerText(),/Йогурт натуральный/);
  const over=()=>page.evaluate(()=>Array.from(document.querySelectorAll("#sheetbody *")).filter(e=>e.getBoundingClientRect().width>0&& e.getBoundingClientRect().right>innerWidth+1).map(e=>e.className));
  assert.deepEqual(await over(),[],width+" scanner overflow");
  await page.evaluate(()=>openLabelOCR("4600338010984","Йогурт\nНа 100 г\nКалорийность 82 ккал\nБелки 5 г\nЖиры 3 г\nУглеводы 8 г"));
  assert.match(await page.locator("#ocrFields").innerText(),/82/);
  assert.equal(await page.locator(".scan-raw-details").getAttribute("open"),null);
  assert.deepEqual(await over(),[],width+" OCR overflow");
  await page.evaluate(()=>{const start=Date.parse("2026-12-31T12:00Z");S.healthData=SytoHealthData.state({});S.healthData.records=[SytoHealthData.normalize("android",{type:"steps",sourceId:"test",origin:"Samsung Health",method:"sample",value:5600,start,end:start+60000,offset:180},start)];$("#sheet").close();$("#main").innerHTML=healthCoverageCard("android");});
  await page.locator(".health-coverage").waitFor();
  assert.equal(await page.locator(".health-coverage-row").count(),10);
  assert.equal(await page.locator(".health-coverage-days [data-status=present]").count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,width+" health overflow");
  assert.deepEqual(errors,[]);
  console.log(width+"px: scanner result, structured OCR, health coverage — passed");
  await page.close();
 }
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
