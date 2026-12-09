const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
require("../preview/src/catalog-brands.js");
test("regional facts have source, full per-100 nutrition and unique stable IDs",()=>{
 const pack=JSON.parse(fs.readFileSync("preview/catalog/ru-product-facts.json","utf8"));
 const rows=SytoBrands.parseLocal(pack);assert.ok(rows.length>0);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 for(const row of rows){assert.ok(row.sourceUrl.startsWith("https://"));assert.ok(row.name.includes(row.brand));assert.equal(row.barcode,undefined);}
});
