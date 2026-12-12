const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const code=src.slice(src.indexOf("function habitualMealFoods("),src.indexOf("let habitualMealCache"));
const shift=(date,n)=>{const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const habits=new Function("shift","Food","finite",code+";return habitualMealFoods;")(shift,{baseUnit:p=>p.unit||"g"},(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b);
const row=(id,date,grams,meal="Завтрак",unit="g")=>({date,meal,grams,product:{id,name:id,unit}});
test("habit shortcuts count distinct days, use latest saved portion and filter by meal",()=>{
 const rows=[row("рис","2026-12-10",100),row("рис","2026-12-10",120),row("рис","2026-12-11",175),row("яйца","2026-12-09",50),row("яйца","2026-12-11",100),row("сыр","2026-12-11",30),row("рис","2026-12-11",500,"Ужин")];
 const before=JSON.stringify(rows),out=habits(rows,"Завтрак","2026-12-12","2026-12-12");
 assert.equal(out.length,2);assert.equal(out[0].days,2);assert.equal(out.find(x=>x.entry.product.id==="рис").entry.grams,175);
 assert.deepEqual(habits(rows,"Ужин","2026-12-12","2026-12-12"),[]);
 assert.equal(JSON.stringify(rows),before);
});
test("history cutoff excludes current, future, old, invalid and incompatible-unit rows",()=>{
 const rows=[row("milk","2026-12-09",200,"Завтрак","ml"),row("milk","2026-12-10",200),row("milk","2026-12-11",0,"Завтрак","ml"),row("milk","2026-12-12",200,"Завтрак","ml"),row("milk","2026-12-13",200,"Завтрак","ml"),row("milk","2026-11-13",200,"Завтрак","ml")];
 assert.deepEqual(habits(rows,"Завтрак","2026-12-12","2026-12-12"),[]);
});
test("maximum three results and minimum two distinct days",()=>{
 const rows=Array.from({length:5},(_,i)=>Array.from({length:i+1},(_,j)=>row("food"+i,shift("2026-12-11",-j),100+i))).flat();
 assert.deepEqual(habits(rows,"Завтрак","2026-12-12","2026-12-12").map(x=>x.days),[5,4,3]);
});
