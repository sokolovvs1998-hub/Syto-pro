const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
const p=read("preview/src/pwa.js");
const {block,drain}=new Function(p.slice(p.indexOf("function familyUpdateBlock("),p.indexOf("function familyUpdateReason("))+";return {block:familyUpdateBlock,drain:familyDrainWrites};")();
test("web update only allowed on idle home screen with accessible diary",()=>{
 const ready={screen:"home",focus:"fuel",dialog:false,writing:false,problem:"",ready:true,training:false};
 assert.equal(block(ready),"");
 for(const patch of [{screen:"settings"},{focus:"recover"},{dialog:true},{writing:true},{problem:"failure"},{ready:false},{training:true}])assert.ok(block({...ready,...patch}));
});
test("update waits for newly queued water writes",async()=>{
 let first,second,pending=new Promise(r=>first=r),done=false;
 const wait=drain(()=>pending).then(()=>{done=true;});
 pending=new Promise(r=>second=r);first();await Promise.resolve();await Promise.resolve();
 assert.equal(done,false);second();await wait;assert.equal(done,true);
});
test("failed cache installation waits for batch and removes only the new staging cache",async()=>{
 const handlers={},deleted=[],added=[];
 let finish;
 const slow=new Promise(r=>finish=r);
 const scope="https://example.test/preview/",name="syto-pro-v03-test";
 const caches={has:async()=>false,open:async()=>({add:async req=>{if(req.url.endsWith("bad"))throw Error("network");await slow;added.push(req.url);}}),delete:async key=>{deleted.push(key);return true;}};
 vm.runInNewContext(read("scripts/sw.template.js").replace("__HASH__","test").replace("__ASSETS__",JSON.stringify(["./bad","./good"])),{self:{registration:{scope},addEventListener:(n,fn)=>handlers[n]=fn},caches,URL,Request,Promise});
 let install;handlers.install({waitUntil:p=>install=p});
 const rejected=assert.rejects(install,/network/);
 await new Promise(r=>setImmediate(r));assert.deepEqual(deleted,[]);
 finish();await rejected;assert.deepEqual(added,[scope+"good"]);assert.deepEqual(deleted,[name]);
});
