const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),zlib=require("node:zlib");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/catalog-archive.js");
require("../preview/src/catalog-search.js");
const data=JSON.parse(zlib.gunzipSync(fs.readFileSync(require.resolve("../preview/catalog/sr28.json.gz"))));
test("localized archive names match existing source descriptors and do not duplicate primary IDs",()=>{
 const byCode=new Map(data.foods.map(row=>[row[0],row[1]]));
 const primary=new Set(SytoCatalog.products.map(p=>p.sourceId));
 const entries=SytoArchive.localizedEntries();
 assert.equal(entries.length,73);
 assert.equal(new Set(entries.map(x=>x.code)).size,entries.length);
 for(const {code,source,name} of entries){
  assert.equal(byCode.get(code),source,code);
  assert.equal(primary.has(code),false,code);
  assert.equal(SytoArchive.displayName(code,source),name);
  assert.notEqual(SytoArchive.displayName(code,"CHANGED SOURCE"),name);
 }
});
test("archive code lookup and Russian translated names; no new nutrient values",async()=>{
 const original=global.fetch;
 try{
  global.fetch=async()=>new Response(JSON.stringify(data));
  const products=await SytoArchive.load();
  assert.equal(products.length,8620);
  const index=SytoSearch.index([...SytoCatalog.products,...products],p=>p.category23);
  assert.equal(SytoSearch.search(index,"sr28-09264")[0].id,"sr28-09264");
  assert.equal(SytoSearch.search(index,"хурма восточная сушеная")[0].id,"sr28-09264");
  assert.equal(SytoSearch.search(index,"пахта сухая")[0].id,"sr28-01094");
  const source=data.foods.find(row=>row[0]==="09264");
  const item=products.find(p=>p.id==="sr28-09264");
  assert.deepEqual([item.k,item.p,item.f,item.c,item.fib],source.slice(2,7));
  assert.deepEqual(item.extras,Object.fromEntries(data.columns.map((k,i)=>[k,source[7][i]]).filter(([,v])=>v!==null)));
 }finally{global.fetch=original;}
});
