const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/ocr-ui.js"),"utf8");
const current=new Function(s.slice(s.indexOf("function ocrWorkCurrent("),s.indexOf("function ocrFormOpen("))+";return ocrWorkCurrent;")();
test("OCR callbacks only belong to the active visible request",()=>{
 const a=new AbortController(),b=new AbortController();
 assert.equal(current(a,a,true),true);assert.equal(current(a,b,true),false);
 assert.equal(current(a,a,false),false);a.abort();assert.equal(current(a,a,true),false);
});
