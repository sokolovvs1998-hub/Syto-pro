const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/scan.js");
require("../preview/src/catalog-brands.js");
test("regional facts have source, full per-100 nutrition and unique stable IDs",()=>{
 const pack=JSON.parse(fs.readFileSync("preview/catalog/ru-product-facts.json","utf8"));
 const rows=SytoBrands.parseLocal(pack);assert.ok(rows.length>0);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 for(const row of rows){assert.ok(row.sourceUrl.startsWith("https://"));assert.ok(row.name.includes(row.brand));assert.equal(row.barcode,undefined);}
});

test("licensed GTIN is validated and provenance survives immutable diary snapshot",()=>{
 const pack=JSON.parse(fs.readFileSync("preview/catalog/ru-product-facts.json","utf8"));
 const code=Array.from({length:10},(_,i)=>"460701000001"+i).find(c=>SytoScan.canonical(c));
 assert.ok(code);
 const candidate={...pack.entries[0],gtin:code};
 const [row]=SytoBrands.parseLocal({version:1,entries:[candidate]});
 assert.ok(SytoScan.equivalent(row.barcode,code));
 const snap=SytoCatalog.snapshot(row);assert.equal(snap.sourceUrl,candidate.sourceUrl);assert.equal(snap.brand,candidate.brand);
 assert.throws(()=>SytoBrands.parseLocal({version:1,entries:[candidate,{...candidate,id:"ru-fact-test-conflict"}]}),/GTIN conflict/);
 assert.throws(()=>SytoBrands.parseLocal({version:1,entries:[{...candidate,gtin:"00000000"}]}),/GTIN conflict/);
});
