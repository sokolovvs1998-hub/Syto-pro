const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../preview/src/workspace-modules.js"),"utf8");
const {normalize,page,section,chartKeys,healthKeys,pair}=new Function("localStorage",s.slice(0,s.indexOf("function familyModuleSettings("))+";return {normalize:familyNormalizeModules,page:familyModulePageAllowed,section:familyModuleSectionAllowed,chartKeys:familyChartKeys,healthKeys:familyHealthKeys,pair:familyMetricPair};")({getItem:()=>null});
test("module selection is backward compatible and independent",()=>{
 const all=["nutrition","kitchen","athlete","recovery","body"];
 assert.deepEqual(normalize(null),all);assert.deepEqual(normalize([]),all);
 assert.deepEqual(normalize(["body","body"]),["body"]);assert.deepEqual(normalize(["unknown"]),all);
 for(const id of all)assert.deepEqual(normalize([id]),[id]);
 assert.equal(page("food",["nutrition"]),true);assert.equal(page("food",["kitchen"]),true);assert.equal(page("food",["athlete"]),false);
 assert.equal(page("progress",["kitchen"]),false);assert.equal(page("progress",["body"]),true);
 assert.equal(page("sport",["athlete"]),true);assert.equal(page("sport",["nutrition"]),false);
 assert.equal(section("food-recipes",["kitchen"]),true);assert.equal(section("food-journal",["kitchen"]),false);
 assert.equal(section("progress-body",["body"]),true);assert.equal(section("progress-comparison",["body"]),true);assert.equal(section("progress-comparison",["kitchen"]),false);assert.equal(section("progress-report",["body"]),false);assert.equal(section("progress-comparison",all),true);
});

test("module order survives changes in enabled modules and ignores obsolete IDs",()=>{
 const saved={"syto-workspace-modules-v1":JSON.stringify(["nutrition","recovery"]),"syto-workspace-order-v1":JSON.stringify(["recovery","obsolete","nutrition","recovery"])};
 const x=new Function("localStorage",s.slice(0,s.indexOf("function familyModuleSettings("))+";return {order:familyModuleOrder,ordered:familyOrderedModules,normalize:familyNormalizeOrder};")({getItem:key=>saved[key]||null});
 assert.deepEqual(Array.from(x.ordered()),["recovery","nutrition"]);
 assert.deepEqual(Array.from(x.ordered(["body","nutrition","athlete"])),["nutrition","athlete","body"]);
 assert.deepEqual(Array.from(x.normalize(null)),["nutrition","kitchen","athlete","recovery","body"]);
});

test("all 31 workspace combinations expose only relevant metrics",()=>{
 const all=["nutrition","kitchen","athlete","recovery","body"];
 const groups={nutrition:"k",athlete:"minutes",recovery:"sleep",body:"weight"};
 const health={k:{nutrition:true},minutes:{},sleep:{},weight:{},imported_hrv:{},imported_weight:{},unknown:{}};
 const charts={food:[],workout:[],sleep:[],weight:[]},chartMap={nutrition:"food",athlete:"workout",recovery:"sleep",body:"weight"};
 for(let bits=1;bits<32;bits++){
   const enabled=all.filter((_,i)=>bits&(1<<i)),keys=healthKeys(health,enabled),simple=chartKeys(charts,enabled);
   for(const [id,k] of Object.entries(groups))assert.equal(keys.includes(k),enabled.includes(id));
   for(const [id,k] of Object.entries(chartMap))assert.equal(simple.includes(k),enabled.includes(id));
   assert.equal(keys.includes("imported_hrv"),enabled.includes("recovery"));assert.equal(keys.includes("imported_weight"),enabled.includes("body"));assert.equal(keys.includes("unknown"),false);
   assert.equal(section("progress-comparison",enabled),keys.length>0);
   if(keys.length){const [a,b]=pair(keys,"weight","k");assert.ok(keys.includes(a));assert.ok(b===null||keys.includes(b)&&a!==b);}
 }
 assert.deepEqual(pair(["k","p"],"weight","k"),["k","p"]);
 assert.deepEqual(pair(["sleep"],"weight","k"),["sleep",null]);
});

test("workspace presets are editable, reversible and never write diary data",()=>{
 const {preset,apply,ids}=new Function("localStorage",s.slice(0,s.indexOf("function familyModuleSettings("))+";return {preset:familyPresetModules,apply:familyApplyPreset,ids:familyModuleIds};")({getItem:()=>null,setItem:()=>{throw Error("preset must not save before confirmation");}});
 const form={elements:Object.fromEntries(ids.map(k=>[k,{checked:false}]))};
 const selected=()=>ids.filter(k=>form.elements[k].checked);
 for(const id of ids){assert.equal(apply(form,id),true);assert.deepEqual(selected(),[id]);}
 assert.equal(apply(form,"performance"),true);assert.deepEqual(selected(),["athlete","recovery","body"]);
 form.elements.nutrition.checked=true;assert.deepEqual(selected(),["nutrition","athlete","recovery","body"]);
 assert.equal(apply(form,"unknown"),false);assert.deepEqual(selected(),["nutrition","athlete","recovery","body"]);
 assert.equal(apply(form,"full"),true);assert.deepEqual(selected(),ids);
 const copy=preset("full");copy.pop();assert.deepEqual(preset("full"),ids);
 assert.equal(preset("constructor"),null);
});

test("single-purpose workspaces land on their own analytics while combinations keep comparison",()=>{
 const {landing}=new Function("localStorage",s.slice(0,s.indexOf("function familyModuleSettings("))+";return {landing:familyDefaultProgress};")({getItem:()=>null});
 const all=["nutrition","kitchen","athlete","recovery","body"];
 const routes={nutrition:"progress-nutrition",athlete:"progress-sport",recovery:"progress-recovery",body:"progress-body"};
 for(let bits=1;bits<32;bits++){
   const enabled=all.filter((_,i)=>bits&(1<<i)),relevant=enabled.filter(x=>x!=="kitchen");
   const expected=relevant.length===1?routes[relevant[0]]:"progress-comparison";
   assert.equal(landing(enabled),expected);
   if(relevant.length)assert.equal(section(expected,enabled),true);
 }
});
