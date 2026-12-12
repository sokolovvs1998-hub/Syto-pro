const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
const a=s.indexOf("function familyBackDestination("),b=s.indexOf("function familyHandleBack(",a);
assert.ok(a>=0&&b>a);
const back=new Function(s.slice(a,b)+";return familyBackDestination;")();
test("back routing protects writes, sheets, settings and recovery before leaving root",()=>{
 const root={sheet:false,writing:false,section:false,view:"fuel",screen:"home"};
 assert.equal(back({...root,writing:true,sheet:true}),"stay");
 assert.equal(back({...root,sheet:true}),"sheet");
 assert.equal(back({...root,screen:"settings",section:true}),"settings");
 assert.equal(back({...root,screen:"settings"}),"home");
 assert.equal(back({...root,view:"recover"}),"home");
 assert.equal(back({...root,screen:"planner"}),"food");
 for(const screen of ["food","sport","progress"])assert.equal(back({...root,screen}),"home");
 assert.equal(back(root),"background");
});
