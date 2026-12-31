const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
require("../preview/src/scan.js");
require("../preview/src/health-data.js");
const Scan=globalThis.SytoScan, H=globalThis.SytoHealthData;
globalThis.SytoCatalog={keys:["k","p","f","c","fib"]};
test("GS1 Data Matrix yields only a checksum-verified retail GTIN",()=>{
  const gtin="04600338010984";
  for(const code of ["01"+gtin+"21SERIAL\x1d91CRYPTO","(01)"+gtin+"(21)SERIAL","]d201"+gtin+"21SERIAL"]){
    assert.equal(Scan.decodeProductCode(code,"DataMatrix"),"4600338010984");
  }
  assert.equal(Scan.decodeProductCode("01"+gtin.slice(0,-1)+"5"+"21SERIAL","DataMatrix"),null);
  assert.equal(Scan.decodeProductCode("https://example.com/01"+gtin,"DataMatrix"),null);
  assert.equal(Scan.decodeProductCode("3017620422003","qr_code"),null);
  assert.equal(Scan.decodeProductCode("3017620422003","EAN13"),"3017620422003");
});
test("real local ZXing reader decodes GS1 Data Matrix generated in-memory",async()=>{
  const bwip=require("bwip-js");
  const zxing=require("zxing-wasm/reader");
  const bytes=fs.readFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm"));
  zxing.prepareZXingModule({overrides:{wasmBinary:bytes}});
  const image=await bwip.toBuffer({bcid:"gs1datamatrix",text:"(01)04600338010984(21)TEST123",scale:6,padding:10,backgroundcolor:"FFFFFF"});
  const found=await zxing.readBarcodes(image,{formats:["DataMatrix"],tryHarder:true});
  assert.equal(found.length,1);
  assert.equal(Scan.decodeProductCode(found[0].text,found[0].format),"4600338010984");
});
test("bad catalogue name and mismatched identity are not silently saved",()=>{
  assert.equal(Scan.readableName("РџСЂРѕРґСѓРєС‚"),null);
  assert.equal(Scan.readableName("���"),null);
  assert.equal(Scan.readableName("Йогурт натуральный"),"Йогурт натуральный");
  const product={code:"3017620422003",product_name_ru:"���",product_name:"Natural yogurt",nutriments:{"energy-kcal_100g":90}};
  assert.equal(Scan.fromOpenFoodFacts(product.code,product).name,"Natural yogurt");
  assert.throws(()=>Scan.fromOpenFoodFacts("4600338010984",product),/identity/);
});
const stamp=Date.parse("2026-12-20T12:00:00Z");
const raw=(sourceId,value=500,extras={})=>H.normalize("android",{type:"steps",sourceId,origin:"Samsung Health",start:stamp,end:stamp+60000,offset:180,method:"sample",value,...extras},stamp);
test("identical duplicate intervals are counted once; conflicts stay unresolved",()=>{
  const data=H.state({});
  data.records=[raw("a"),raw("b")];
  let result=H.daily(data,"steps");
  assert.equal(result.observations.get("2026-12-20"),500);
  assert.equal(result.duplicates,1);
  data.records.push(raw("c",600));
  result=H.daily(data,"steps");
  assert.equal(result.observations.size,0);
  assert.equal(result.overlapping,1);
  assert.deepEqual(H.coverage(result,["2026-12-19","2026-12-20"]),[
    {date:"2026-12-19",status:"missing",value:null},
    {date:"2026-12-20",status:"overlap",value:null}
  ]);
});
test("coverage keeps separate device sources and present zero values",()=>{
  const data=H.state({});
  data.records=[raw("a",0),raw("b",0,{origin:"Phone"})];
  let result=H.daily(data,"steps");
  assert.equal(H.coverage(result,["2026-12-20"])[0].status,"source-conflict");
  data.choices.steps=H.sourceKey(data.records[0]);
  result=H.daily(data,"steps");
  assert.deepEqual(H.coverage(result,["2026-12-20"])[0],{date:"2026-12-20",status:"present",value:0});
});
