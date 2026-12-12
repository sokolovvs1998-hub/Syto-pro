const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/scan-ui.js"),"utf8");
const gate=new Function(s.slice(s.indexOf("function scanOperationGate("),s.indexOf("function scanOperation(form)"))+";return scanOperationGate;")();
test("only latest operation may update scanner, independent forms remain isolated",()=>{
 const a=gate(),b=gate(),first=a.begin(),other=b.begin(),second=a.begin();
 assert.equal(a.current(first),false);assert.equal(a.current(second),true);assert.equal(b.current(other),true);
 const manual=a.begin();assert.equal(a.current(second),false);assert.equal(a.current(manual),true);
});
