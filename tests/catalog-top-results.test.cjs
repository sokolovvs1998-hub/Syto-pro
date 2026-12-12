const test=require("node:test"),assert=require("node:assert/strict");
require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/catalog-search.js");
const Search=globalThis.SytoSearch;
const category=p=>p.category23;
test("bounded ranking matches the full sorted result on a 50,000-record catalog",()=>{
 const products=Array.from({length:50000},(_,i)=>({id:"p"+i,name:["Молоко","Гречка","Рис","Творог","Кефир"][i%5]+" "+(i%251)+" "+(i%2?"2,5%":"5%"),category23:i%3===0?"groats":"dairy",source:i%9===0?"Справочник 0.2.3":i%7===0?"USDA SR28":"test"}));
 const index=Search.index(products,category);
 const context={favorite:new Set(["p1","p90"]),recent:new Map([["p1",2],["p10",7]]),frequency:new Map([["p1",4],["p10",3]])};
 for(const query of ["","молоко","творог 2,5%","гречка","молко","nothing"]){
  for(const mode of ["all","recent","fav","frequent"]){
   const options={...context,mode};
   const full=Search.searchDetailed(index,query,{...options,limit:products.length+1});
   const bounded=Search.searchDetailed(index,query,{...options,limit:40});
   assert.deepEqual(bounded.items,full.items.slice(0,40),query+" "+mode);
   assert.equal(bounded.approximate,full.approximate);
  }
 }
});
test("legacy deduplication and favorite exceptions happen before the result limit",()=>{
 const products=[
  {id:"legacy",name:"Молоко",source:"Справочник 0.2.3"},
  {id:"verified",name:"Молоко",source:"USDA SR28"},
  ...Array.from({length:100},(_,i)=>({id:"item"+i,name:"Молоко "+i,source:"test"}))
 ];
 const index=Search.index(products,category);
 const plain=Search.search(index,"молоко",{limit:2});
 assert.equal(plain[0].id,"verified");
 assert.equal(plain.some(p=>p.id==="legacy"),false);
 const favorite=Search.search(index,"молоко",{limit:2,favorite:new Set(["legacy"])});
 const all=Search.search(index,"молоко",{limit:200,favorite:new Set(["legacy"])});
 assert.deepEqual(favorite,all.slice(0,2));
 assert.ok(all.some(p=>p.id==="legacy"));
});
