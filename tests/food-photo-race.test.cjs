const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"../preview/src/food-photo.js"),"utf8");
function setup(){
 const listeners={},requests=new Map(),submit={disabled:true},status={textContent:""},preview={hidden:true,src:""};
 const form={id:"foodPhotoForm",isConnected:true,querySelector(s){return s==="img"?preview:s==="#foodPhotoStatus"?status:submit;}};
 const ctx=vm.createContext({document:{addEventListener(type,fn){listeners[type]=fn;}},SytoImages:{canvasFrom(file){return new Promise((resolve,reject)=>requests.set(file,{resolve,reject}));}}});
 vm.runInContext(code,ctx);
 const choose=file=>listeners.change({target:{form,type:"file",files:[file]}});
 const finish=(file,image)=>requests.get(file).resolve({toDataURL:()=>image});
 return {choose,finish,requests,submit,status,preview,form,pending:()=>vm.runInContext("pendingFoodImage",ctx)};
}
test("slow previous image cannot replace newest meal photo",async()=>{
 const s=setup(),first=s.choose("first"),second=s.choose("second");
 s.finish("second","data:image/jpeg;base64,BBBB");await second;
 s.finish("first","data:image/jpeg;base64,AAAA");await first;
 assert.equal(s.pending(),"data:image/jpeg;base64,BBBB");assert.equal(s.preview.src,s.pending());assert.equal(s.submit.disabled,false);
});
test("stale failure cannot overwrite latest status and disconnected editor cannot be updated",async()=>{
 const s=setup(),first=s.choose("first"),second=s.choose("second");
 s.finish("second","data:image/jpeg;base64,BBBB");await second;
 s.requests.get("first").reject(Error("old failed"));await first;
 assert.equal(s.status.textContent,"");assert.equal(s.pending(),"data:image/jpeg;base64,BBBB");
 const third=s.choose("third");s.form.isConnected=false;s.finish("third","data:image/jpeg;base64,CCCC");await third;
 assert.equal(s.pending(),null);assert.equal(s.preview.src,"data:image/jpeg;base64,BBBB");
});
