const test=require("node:test"),assert=require("node:assert/strict");
for(const name of ["catalog-data","catalog","scan","catalog-search"])require("../preview/src/"+name+".js");
const Search=SytoSearch;
const imported={id:"foreign",name:"Молоко · תנובה",barcode:"4600338010984",source:"Open Food Facts · ODbL",market:["en:israel"]};
const everyday={id:"milk",name:"Молоко 2,5%",source:"USDA SR28"};
const local={id:"local",name:"Молоко Простоквашино 2,5%",brand:"Простоквашино",source:"Open Food Facts · ODbL",market:["en:russia"]};
const catalog=Search.index([imported,everyday,local],()=>"dairy");
const find=(q,extra={})=>Search.search(catalog,q,{regionalPriority:true,...extra}).map(x=>x.id);
test("Russian common-food search is not hijacked by names whose other alphabet was stripped by normalization",()=>{
  assert.notEqual(find("молоко")[0],"foreign");
  assert.ok(find("молоко").includes("foreign"),"do not silently remove real imported products");
  assert.equal(find("молоко простоквашино")[0],"local");
});
test("exact barcode and user favorites remain accessible regardless of name script",()=>{
  assert.deepEqual(find(imported.barcode),["foreign"]);
  assert.deepEqual(find("молоко",{mode:"fav",favorite:new Set(["foreign"])}),["foreign"]);
});
