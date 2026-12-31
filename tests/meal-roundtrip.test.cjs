const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
for(const name of ["nutrition","food-detail","scan"])require("../preview/src/"+name+".js");
const src=name=>fs.readFileSync(path.join(__dirname,"../preview/src",name+".js"),"utf8");
const app=src("app"),ui=src("food-ui");
function block(s,a,b){
  const start=s.indexOf(a),end=s.indexOf(b,start+1);
  assert.ok(start>=0&&end>start);
  return s.slice(start,end);
}
const milk={id:"milk",name:"Молоко",unit:"ml",barcode:"0036000291452",k:60,p:3,f:3.2,c:4.8,fib:0};
function setup(){
  const fields={meal:{value:"Завтрак"},template:{value:"До работы"}};
  const form={elements:fields};
  const state={food:[{id:"other",date:"2026-12-20",product:milk,grams:50}],supps:[],templates:[]};
  const log={};
  const code=`
    let cart=[{product:milk,grams:175}],cartDay="2026-12-19",day="2026-12-20",
      cartPlan=null,editedMeal=null,editedProducts=[],returnToMeal=null,S=state;
    const $=()=>form,mealSearchContext=()=>({query:"мол"}),restoreMealSearchContext=q=>log.search=q;
    function foodPicker(){cart=[];cartDay=day;fields.template.value="";}
    const mealDraftFoodItem=product=>({product,grams:100}),renderCart=()=>{},notify=()=>{},
      showQuickMealPortion=i=>log.focus=i,rememberScanDraft=()=>log.draft=structuredClone(cart),
      finite=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b,change=async fn=>{fn(state);S=structuredClone(state);dateIndex=null;return true},
      done=()=>{},id=()=>"added",C={snapshot:structuredClone};
    ${block(ui,"function storedFoodItem(","function readMeasure(")}
    ${block(app,"let dateIndex;","// A committed diary snapshot")}
    ${block(app,"function saveMealDraft(","function productForm(")}
    return {
      roundtrip(product,corrected=false){saveMealDraft();restoreMealDraft(product,corrected);return cart;},
      totals,async save(){
        const d={meal:fields.meal.value,template:fields.template.value},f={id:"batchForm"};
        ${block(app,'if (f.id === "batchForm") {',' else if (f.id === "personForm")')}
      }
    };`;
  const api=new Function("fields","form","state","log","milk","Food","E",code)(fields,form,state,log,milk,SytoFoodDetail,SytoEngine);
  return {api,fields,state,log};
}
test("a second scan of the same product edits the existing portion",()=>{
  const {api,log}=setup();
  const rows=api.roundtrip({...milk});
  assert.equal(rows.length,1);
  assert.equal(rows[0].grams,175);
  assert.equal(log.focus,0);
});
test("equivalent EAN and UPC do not create duplicate servings",()=>{
  const {api}=setup();
  assert.equal(api.roundtrip({...milk,id:"other-id",barcode:"036000291452"}).length,1);
});
test("scanner return retains template, search and updated draft",()=>{
  const {api,log,fields}=setup();
  api.roundtrip({...milk,id:"new",barcode:undefined});
  assert.equal(fields.template.value,"До работы");
  assert.equal(log.search.query,"мол");
  assert.equal(log.draft.length,2);
  assert.equal(log.focus,1);
});
test("saving after a scan affects the selected day once and recalculates all macros",async()=>{
  const {api,state}=setup();
  assert.equal(api.totals("2026-12-19").k,0);
  api.roundtrip(milk);
  await api.save();
  assert.equal(api.totals("2026-12-20").k,30);
  assert.deepEqual(api.totals("2026-12-19"),{k:105,p:5.25,f:5.6,c:8.4,fib:0});
  assert.equal(state.templates[0].name,"До работы");
});
test("switching to a large pack and back never changes the weighed amount",()=>{
  const read=new Function("Food",block(ui,"function readMeasure(","function measureEvent(")+"return readMeasure;")(SytoFoodDetail);
  for(const factor of [60,250,1500,3000,5000]){
    for(const grams of [1,123.456,4999.999,5000]){
      const row={product:{...milk,portions:[{id:"pack",factor}]},grams};
      const input={setCustomValidity(){}},select={value:"pack"};
      const editor={querySelector:s=>s==="input"?input:select};
      read(row,editor,true);
      assert.equal(row.grams,grams);
      assert.ok(SytoFoodDetail.validQuantity(row));
      select.value="ml";read(row,editor,true);
      assert.equal(row.grams,grams);
    }
  }
});
test("editing a label retains millilitres and recalculates using the new label",async()=>{
  const {api}=setup();
  const rows=api.roundtrip({...milk,k:40,fib:null},true);
  assert.equal(rows.length,1);
  assert.equal(rows[0].grams,175);
  await api.save();
  assert.equal(api.totals("2026-12-19").k,70);
  assert.equal(api.totals("2026-12-19").fib,null);
  assert.equal(api.totals("2026-12-20").k,30);
});
test("correcting ml to g requires a new quantity before saving",async()=>{
  const {api,state}=setup();
  const rows=api.roundtrip({...milk,unit:"g"},true);
  assert.equal(rows.length,1);
  assert.equal(rows[0].grams,0);
  await api.save();
  assert.equal(state.food.length,1);
});
