const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../preview/src/"+name),"utf8");
const dash=read("dashboard.js"),well=read("athlete-wellbeing.js"),app=read("app.js");
test("water control uses the selected day, respects visibility and excludes future dates",()=>{
 const state={water:{"2026-12-11":500}},src=dash.slice(dash.indexOf("function everydayWater("),dash.indexOf("function adaptiveMetrics("));
 const build=enabled=>new Function("S","today","showWidget","num",src+";return everydayWater;")(state,()=>"2026-12-12",()=>enabled,String);
 const water=build(true);
 assert.match(water("2026-12-11"),/500 мл/);
 assert.match(water("2026-12-12"),/data-delta="-250"[^>]*disabled/);
 assert.equal(water("2026-12-13"),"");assert.equal(build(false)("2026-12-12"),"");
 assert.deepEqual(state.water,{"2026-12-11":500});
});
test("recovery form keeps optional stored observations and does not require all fields",()=>{
 const code=well.slice(well.indexOf("const atelierRecoveryScale="),well.indexOf("function sportsPlanPanel("));
 let html="";
 new Function("day","today","recoveryDay","dateLabel","esc","recoveryFields","openSheet",code+";recoveryForm();")("2026-12-12",()=>"2026-12-12",()=>({sleep:7.5,feeling:4,pulse:62,readiness:3}),String,String,{feeling:"Самочувствие",readiness:"Готовность"},(title,body)=>html=body);
 assert.match(html,/name="sleep"[^>]*value="7.5"/);
 assert.match(html,/name="feeling" value="4" checked/);
 assert.match(html,/<details id="recoveryExtra" class="food-details">/);
 assert.match(html,/name="pulse"[^>]*value="62"/);
 assert.match(html,/name="readiness" value="3" checked/);
 assert.equal(html.includes("required"),false);
});
test("prior weight is displayed as reference, not an automatically saved measurement",()=>{
 const code=app.slice(app.indexOf("function weightForm()"),app.indexOf("function downloadFile("));
 let html="";const state={weights:[{date:"2026-12-11",kg:90},{date:"2026-12-13",kg:88}]};
 new Function("day","today","byDate","S","num","dateLabel","openSheet",code+";weightForm();")("2026-12-12",()=>"2026-12-12",()=>[],state,String,String,(title,body)=>html=body);
 assert.match(html,/name="kg"[^>]*value=""/);assert.match(html,/Предыдущий замер: 90 кг/);assert.equal(html.includes("88 кг"),false);
 assert.ok(html.indexOf('name="kg"')<html.indexOf('name="date"'));
});
