const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");

function searchEngine(){
 const sandbox=vm.createContext({SytoCatalog:{normalize:s=>String(s??"").toLowerCase().replaceAll("ё","е").trim()}});
 for(const name of ["scan.js","catalog-search.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../preview/src",name),"utf8"),sandbox,{filename:name});
 }
 return sandbox.SytoSearch;
}
const exact="460701000001";
const code=exact+[...Array(10).keys()].find(i=>{
 const digits=(exact+i).split("").map(Number),check=digits.pop();
 return (10-digits.reverse().reduce((s,v,j)=>s+v*(j%2?1:3),0)%10)%10===check;
});
const product=(id,name,barcode,source="Российская карточка товара")=>({id,name,barcode,source,k:100,p:4,f:4,c:12,unit:"g"});
test("valid GTIN only matches identity, not descriptive digits",()=>{
 const S=searchEngine();
 const rows=[product("loose","Набор "+code,undefined),product("alias","Другая позиция",undefined),product("exact","Молоко",code)];
 rows[1].syn=code;
 const index=S.index(rows,()=>"dairy");
 assert.equal(S.search(index,code,{sourceFilter:"local-default"}).map(x=>x.id).join(","),"exact");
 assert.equal(S.search(S.index(rows.slice(0,2),()=>"dairy"),code,{}).length,0);
 assert.equal(S.search(index,code.padStart(14,"0"),{}).map(x=>x.id).join(","),"exact");
});
test("normal text searches and explicit FNDDS identifiers remain available",()=>{
 const S=searchEngine();
 const row={...product("fndds-12345678","Каша",undefined,"USDA FNDDS"),sourceId:"12345678"};
 const index=S.index([row],()=>"groats");
 assert.equal(S.search(index,"каша",{}).length,1);
 assert.equal(S.search(index,"fndds 12345678",{}).length,1);
});
