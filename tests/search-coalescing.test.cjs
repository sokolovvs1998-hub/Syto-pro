const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/catalog-search.js");
const {latestRequest}=globalThis.SytoSearch;
function clock(){
 let id=0;const tasks=new Map();
 return {schedule(fn){tasks.set(++id,fn);return id;},cancel(id){tasks.delete(id);},flush(){const batch=[...tasks.values()];tasks.clear();for(const fn of batch)fn();},count:()=>tasks.size};
}
test("rapid typing coalesces queued regional work while all superseded promises settle",async()=>{
 const c=clock(),run=latestRequest(c),calls=[];
 const requests=Array.from({length:12},(_,i)=>run(()=>{calls.push(i);return i;},100));
 assert.equal(c.count(),1);c.flush();
 assert.deepEqual(await Promise.all(requests),[...Array(11).fill(null),11]);
 assert.deepEqual(calls,[11]);
});
test("already running request cannot publish a stale result or error",async()=>{
 const c=clock(),run=latestRequest(c);let finish,active;
 const first=run(current=>{active=current;return new Promise(resolve=>finish=resolve);},0);
 await Promise.resolve();assert.equal(active(),true);
 const next=run(()=>42,0);assert.equal(active(),false);finish("obsolete");
 assert.equal(await first,null);assert.equal(await next,42);
 let reject;
 const failed=run(()=>new Promise((_,r)=>reject=r),0);await Promise.resolve();
 const final=run(()=>43,0);reject(Error("obsolete"));
 assert.equal(await failed,null);assert.equal(await final,43);
});
test("diary and recipe queues are independent; immediate barcode supersedes queued typing",async()=>{
 const c=clock(),diary=latestRequest(c),recipe=latestRequest(c);
 const a=diary(()=>1,100),b=recipe(()=>2,100),code=diary(()=>3,0);
 c.flush();assert.deepEqual(await Promise.all([a,b,code]),[null,2,3]);
});
test("identical result markup does not replace live DOM nodes",()=>{
 const src=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
 const code=src.slice(src.indexOf("function updateSearchMarkup("),src.indexOf("function renderFoodSearch("));
 const update=new Function(code+";return updateSearchMarkup;")();
 let writes=0;const host={set innerHTML(value){writes++;this.html=value;}};
 assert.equal(update(host,"<p>Рис</p>"),true);
 assert.equal(update(host,"<p>Рис</p>"),false);
 assert.equal(writes,1);
 assert.equal(update(host,"<p>Молоко</p>"),true);
 assert.equal(writes,2);
});
