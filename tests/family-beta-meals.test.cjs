const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const a=source.indexOf("function previousMealDates("),b=source.indexOf("function recentMealDates(",a);
assert.ok(a>=0&&b>a);
const previous=new Function(source.slice(a,b)+";return previousMealDates;")();
const row=(date,meal)=>({date,meal});
test("repeat source is the most recent earlier recorded meal, never selected date or future",()=>{
 const entries=[row("2026-12-10","Обед"),row("2026-12-03","Обед"),row("2026-12-11","Обед"),row("2026-12-12","Обед"),row("2026-12-09","Ужин"),row("2026-12-10","Неизвестно")];
 assert.deepEqual([...previous(entries,"2026-12-11","2026-12-11",["Обед","Ужин","Завтрак"])],[["Обед","2026-12-10"],["Ужин","2026-12-09"],["Завтрак",""]]);
 assert.equal(previous(entries,"2026-12-20","2026-12-11",["Обед"]).get("Обед"),"2026-12-11");
 assert.equal(previous(entries,"2026-12-10","2026-12-11",["Обед"]).get("Обед"),"2026-12-03");
});
