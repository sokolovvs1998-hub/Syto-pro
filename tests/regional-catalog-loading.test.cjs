const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const start=source.indexOf("function primaryCatalogReady"),end=source.indexOf('document.addEventListener("click",event=>{\n  const button=event.target.closest(\'button[data-action="load-archive"]\');',start);
assert.ok(start>=0&&end>start);
function harness(){
 const code=source.slice(start,end);
 return new Function(`let states={},requests={},events=[],notices=[];
 const button={disabled:false,hidden:false,textContent:""},input={value:"кефир"};
 const form={isConnected:true,id:"batchForm",querySelector:s=>s==="#foodSearch"?input:button};
 const document={querySelector:()=>button},archiveAttempts=new WeakSet();
 const make=key=>{const load=()=>new Promise((resolve,reject)=>{requests[key]={resolve:()=>{states[key]=true;resolve([key]);},reject};});return {load,current:()=>states[key]?[key]:[],ready:()=>!!states[key]};};
 const SytoArchive=make("archive"),SytoFoodPacks=make("foods"),SytoBrands={...make("regional"),loadUsda:make("usda").load,usdaReady:()=>!!states.usda};
 const filterFood=q=>events.push({q,regional:!!states.regional,usda:!!states.usda});const recipeSearch=filterFood,notify=s=>notices.push(s);
 `+code+`;return {button,form,input,events,requests,notices,run:()=>loadArchiveForForm(form,false),retry:()=>loadArchiveForForm(form,true)};`)();
}
test("local labels publish before US pack and latest query is used",async()=>{
 const h=harness(),run=h.run();
 h.input.value="творог";h.requests.regional.resolve();await Promise.resolve();await Promise.resolve();
 assert.deepEqual(h.events[0],{q:"творог",regional:true,usda:false});
 assert.equal(h.requests.usda,undefined);
 h.requests.archive.resolve();h.requests.foods.resolve();
 for(let i=0;i<8;i++)await Promise.resolve();
 h.requests.usda.resolve();await run;
 assert.equal(h.button.hidden,true);
 assert.equal(h.events.at(-1).usda,true);
});
test("partial loading failure stays retryable and disconnect prevents stale UI update",async()=>{
 const h=harness(),run=h.run();h.requests.regional.reject(Error("missing"));h.requests.archive.resolve();h.requests.foods.resolve();
 for(let i=0;i<8;i++)await Promise.resolve();
 h.requests.usda.resolve();await run;
 assert.equal(h.button.hidden,false);assert.equal(h.button.disabled,false);
 assert.match(h.button.textContent,/Повторить/);
 const h2=harness(),run2=h2.run();h2.form.isConnected=false;
 h2.requests.regional.resolve();h2.requests.archive.resolve();h2.requests.foods.resolve();await run2;
 assert.equal(h2.events.length,0);
});
