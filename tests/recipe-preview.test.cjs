const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
require("../preview/src/nutrition.js");require("../preview/src/food-detail.js");
const ui=fs.readFileSync(path.join(__dirname,"../preview/src/food-ui.js"),"utf8"),app=fs.readFileSync(path.join(__dirname,"../preview/src/app.js"),"utf8");
function extract(code,start,end){const a=code.indexOf(start),b=code.indexOf(end,a);assert.ok(a>=0&&b>a);return code.slice(a,b);}
const preview=new Function("Food","E","const finite=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;"+extract(app,"function recipeCalc(r)","function validRecipe(r)")+extract(ui,"function recipePreviewStats(r)","function recipeTotals()")+";return recipePreviewStats;")(SytoFoodDetail,SytoEngine);
const fixture={name:"Каша",cooked:250,servings:2,items:[{grams:100,product:{unit:"g",k:350,p:10,f:2,c:72,fib:4}},{grams:200,product:{unit:"ml",k:50,p:3,f:2,c:5,fib:null}}]};
test("recipe energy preview before weighing, liquid amount stays separate from ingredient mass",()=>{
 const z=preview({...fixture,cooked:0});
 assert.deepEqual(z.amounts,{g:100,ml:200});assert.equal(z.total.k,450);assert.equal(z.perServing.k,225);assert.equal(z.calculated,null);assert.deepEqual(z.missing,["fib"]);assert.equal(z.total.fib,null);
});
test("yield changes energy per 100 g, not total energy or portion energy",()=>{
 const z=preview(fixture),v=preview({...fixture,cooked:300});
 assert.equal(z.calculated.product.k,180);assert.equal(v.calculated.product.k,150);
 assert.equal(z.calculated.portion,125);assert.equal(v.calculated.portion,150);
 assert.equal(z.perServing.k,v.perServing.k);assert.equal(z.perServing.p,8);assert.equal(z.calculated.product.fib,null);
});
test("invalid quantities cannot produce a recipe preview; invalid serving count does not erase known totals",()=>{
 assert.equal(preview({...fixture,items:[]}),null);
 assert.equal(preview({...fixture,items:[{...fixture.items[0],grams:0}]}),null);
 const z=preview({...fixture,servings:1.5});assert.equal(z.total.k,450);assert.equal(z.perServing,null);assert.equal(z.calculated,null);
});
