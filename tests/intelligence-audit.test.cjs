const test=require("node:test");
const assert=require("node:assert/strict");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/intelligence.js");
require("../preview/src/observed-energy.js");
require("../preview/src/goal-forecast.js");
require("../preview/src/recommendation-history.js");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/menu-intelligence.js");
const E=SytoEngine,P=SytoPersonal,I=SytoIntelligence,O=SytoObservedEnergy,F=SytoForecast,M=SytoRecommendation;
const base={...E.emptyProfile(),sex:"m",age:35,height:180,weight:90,pal:"light",goal:"lose",trainFreq:0,targetWeight:85};
const profiles=[
 ["снижение",{goal:"lose"},true],
 ["набор",{goal:"gain",targetWeight:95},true],
 ["поддержание",{goal:"maintain"},true],
 ["выносливость",{goal:"endurance",trainFreq:4},true],
 ["пищевые привычки",{goal:"habits"},false],
 ["несовершеннолетний",{age:17},false],
 ["восстановление",{restricted:true,goal:"recovery"},false]
];
for(const [name,patch,eligible] of profiles)test("profile matrix: "+name,()=>{
 const profile={...base,...patch},t=P.macros(profile);
 assert.equal(!!t,eligible);
 const target={k:2200,p:110,f:73,c:275,fib:31};
 const menu=SytoMenu.generate({profile,target,catalog:SytoCatalog.products});
 assert.equal(menu.code,eligible?"ok":"restricted");
 assert.equal(I.assess({profile,days:[],targets:target,entry:null}).code,eligible?(["lose","gain"].includes(profile.goal)?"manual":"goal"):"profile");
 assert.equal(O.assess({profile,days:[]}).code,eligible?"history":"profile");
 assert.equal(F.assess({profile,days:[]}).code,eligible&&["lose","gain"].includes(profile.goal)?"history":"profile");
});
test("duplicate decision with a different id does not create another history entry",()=>{
 const before={k:2600,p:120,f:87,c:334,fib:36,water:2000},after={...before,k:2500,c:309};
 const record=M.create({id:"r1",date:"2026-03-01",from:"2026-03-01",basis:"test",before,after,proposal:{observedDays:28,weeklyChange:0,meanActual:2600,meanGoal:2600},days:Array.from({length:28},()=>({kg:100})),decision:"declined"});
 assert.ok(record);
 assert.equal(M.append([record],{...record,id:"r2"}),null);
 assert.equal(M.append([record],{...record,id:"r2",date:"2026-03-15",from:"2026-03-15"}).length,2);
});
test("stale training plan cannot count as comparable evidence",()=>{
 const days=Array.from({length:28},()=>({baseGoal:2500,goal:2500,complete:true,k:2500,sessions:[]}));
 assert.equal(I.comparableDayGoals(days,2500),true);
 assert.equal(I.comparableDayGoals(days.map((d,i)=>i===1?{...d,planValid:false}:d),2500),false);
});
