const test=require("node:test");
const assert=require("node:assert/strict");
const {IDBFactory}=require("fake-indexeddb");
require("../preview/src/storage.js");
const Store=globalThis.SytoStorage;
const fixture=()=>({food:Array.from({length:10000},(_,i)=>({id:"food-"+i,date:new Date(Date.UTC(2023,0,1+Math.floor(i/12))).toISOString().slice(0,10),meal:"Обед",grams:100+i%200,product:{id:"p-"+i%100,name:"Продукт "+i%100,k:100,p:7,f:3,c:10}})),water:{},weights:[],sport:[]});
test("large synthetic diary: 100 sequential commits, reopen and exact backup round trip",{timeout:60000},async()=>{
 const factory=new IDBFactory();let db=await Store.open(factory);
 const initial=fixture();let snapshot=await Store.initialize(db,()=>initial);
 const start=performance.now();
 for(let i=0;i<100;i++){
   const data=structuredClone(snapshot.data);data.water["2026-12-11"]=(data.water["2026-12-11"]||0)+100;
   snapshot=await Store.put(db,snapshot.revision,data);
 }
 db.close();db=await Store.open(factory);
 try{
   const saved=await Store.read(db);assert.equal(saved.revision,101);assert.equal(saved.data.water["2026-12-11"],10000);assert.deepEqual(saved.data.food,initial.food);
   const backup=await Store.encode(saved.data);
   const restored=await Store.decode(backup,x=>Array.isArray(x.food)&&x.food.length===10000,()=>{throw Error("unexpected migration")});
   assert.deepEqual(restored,saved.data);
   const damaged=JSON.parse(backup);damaged.payload=damaged.payload.replace("Продукт 0","Продукт X");
   await assert.rejects(Store.decode(JSON.stringify(damaged),()=>true,x=>x),/checksum/);
   console.log("Synthetic storage exercise ms:",Math.round(performance.now()-start),"backup bytes:",Buffer.byteLength(backup));
 }finally{db.close();}
});
test("eight concurrent writers: single winner per revision, no silent overwrites and previous backup retained",async()=>{
 const factory=new IDBFactory(),dbs=await Promise.all(Array.from({length:8},()=>Store.open(factory)));
 try{
   const baseline={food:[{id:"original"}],water:{}};
   const first=await Store.initialize(dbs[0],()=>baseline);
   const attempts=await Promise.allSettled(dbs.map((db,i)=>Store.put(db,first.revision,{...baseline,water:{day:i}},true)));
   assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
   assert.equal(attempts.filter(x=>x.status==="rejected"&&x.reason.name==="RevisionConflict").length,7);
   const snapshot=await Store.read(dbs[0]);assert.equal(snapshot.revision,2);
   assert.deepEqual(await Store.read(dbs[0],"previous"),baseline);
   await assert.rejects(Store.put(dbs[1],1,{food:[]},true),{name:"RevisionConflict"});
   assert.deepEqual(await Store.read(dbs[1]),snapshot);
   const restored=await Store.put(dbs[0],snapshot.revision,await Store.read(dbs[0],"previous"),true);
   assert.deepEqual(restored.data,baseline);
   assert.deepEqual(await Store.read(dbs[1],"previous"),snapshot.data);
 }finally{dbs.forEach(db=>db.close());}
});

test("versioned backup rejects a bad schema or unknown format instead of silently migrating",async()=>{
 const valid=x=>Array.isArray(x?.food)&&x.version===3;
 let migrations=0;const migrate=x=>{migrations++;return {...x,version:3};};
 const good={version:3,food:[{id:"a"}]};
 assert.deepEqual(await Store.decode(await Store.encode(good),valid,migrate),good);
 await assert.rejects(Store.decode(await Store.encode({food:[]}),valid,migrate),/Invalid backup: version 3 schema/);
 const wrong=JSON.parse(await Store.encode(good));wrong.format="syto-pro-backup-v99";
 await assert.rejects(Store.decode(JSON.stringify(wrong),valid,migrate),/Unsupported backup format/);
 assert.equal(migrations,0);
 assert.deepEqual(await Store.decode(JSON.stringify({food:[]}),valid,migrate),{food:[],version:3});
 assert.equal(migrations,1);
});
