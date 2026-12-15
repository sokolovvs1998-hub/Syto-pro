const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/orbit.js"),"utf8");
const scope=vm.createContext({document:{addEventListener(){}},localStorage:{getItem(){return null;}}});
vm.runInContext(source,scope);
const reading=(t,g)=>scope.organicEnergyReading(t,g);
test("Organic energy distinguishes absent, incomplete, zero and above-goal entries",()=>{
 assert.equal(reading(null,{k:2500}).value,null);
 assert.equal(reading({k:null},{k:2500}).value,null);
 assert.equal(reading({k:0},{k:2500}).value,2500);
 assert.equal(reading({k:1846},{k:2500}).value,654);
 assert.equal(reading({k:2600},{k:2500}).value,100);
 assert.equal(reading({k:2600},{k:2500}).note,"Сверх дневной цели");
 assert.equal(reading({k:100},{k:0}).ratio,null);
 assert.equal(reading({k:100},{}).value,100);
});
test("Organic is the new default and all prior Orbit themes remain recognized",()=>{
 assert.equal(vm.runInContext("orbitTheme",scope),"organic");
 assert.equal(scope.orbitOrganic(),true);
 assert.equal(scope.orbitEnabled(),true);
 for(const theme of ["organic-dark","orbit","light","amber"]){
  vm.runInContext("orbitTheme="+JSON.stringify(theme),scope);
  assert.equal(scope.orbitEnabled(),true);
 }
});

test("Meal distribution never represents missing energy as zero",()=>{
 scope.MEALS=["Завтрак","Обед","Ужин"];
 scope.E={sum:items=>({k:items.some(i=>i.k===null)?null:items.reduce((s,i)=>s+i.k,0)})};
 let entries=[];
 scope.dayFood=()=>entries;
 assert.equal(scope.organicMealEnergy("2026-12-15"),null);
 entries=[{meal:"Завтрак",k:0}];assert.equal(scope.organicMealEnergy("2026-12-15"),null);
 entries=[{meal:"Завтрак",k:250},{meal:"Завтрак",k:100},{meal:"Обед",k:500}];
 assert.deepEqual(JSON.parse(JSON.stringify(scope.organicMealEnergy("2026-12-15"))),[{name:"Завтрак",k:350},{name:"Обед",k:500}]);
 entries.push({meal:"Ужин",k:null});assert.equal(scope.organicMealEnergy("2026-12-15"),null);
 entries=[{meal:"Другое",k:200}];assert.equal(scope.organicMealEnergy("2026-12-15"),null);
});
