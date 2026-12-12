const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/food-detail.js");
const source=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8");
const a=source.indexOf("function cartSelectionText("),b=source.indexOf("function updateCartSearchMarkers(",a);
assert.ok(a>=0&&b>a);
const selection=new Function("Food","finite","num",source.slice(a,b)+";return cartSelectionText;")(SytoFoodDetail,(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max,v=>String(v));
const row=(id,unit,grams)=>({product:{id,unit},grams});
test("selection only marks the exact product, preserves base units and adds amounts",()=>{
  assert.equal(selection([row("milk","ml",150),row("milk","ml",100),row("other","ml",500)],"milk"),"В черновике: 250 мл");
  assert.equal(selection([row("milk","ml",150),row("milk","g",100)],"milk"),"В черновике: 150 мл + 100 г");
  assert.equal(selection([row("other","g",100)],"milk"),"");
});
test("invalid portion is never presented as a valid selected amount",()=>{
  assert.equal(selection([row("milk","ml",0)],"milk"),"В черновике · уточните количество");
  assert.equal(selection([row("milk","ml",NaN)],"milk"),"В черновике · уточните количество");
  assert.equal(selection([row("milk","ml",5001)],"milk"),"В черновике · уточните количество");
});
