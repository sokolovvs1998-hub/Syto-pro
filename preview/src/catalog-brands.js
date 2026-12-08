(function(root){
 "use strict";
 const source="Open Food Facts · ODbL";
 let rows=[],byCode=new Map(),request,loaded=false;
 function parse(pack){
  if(pack?.version!==1||pack.source!==source||!Array.isArray(pack.foods)||pack.foods.length>100000)throw Error("OFF format");
  const seen=new Set(),out=[];
  for(const row of pack.foods){
   if(!Array.isArray(row)||row.length!==8)throw Error("OFF row");
   const [key,code,name,brand,unit,values,extras,market]=row;
   const canonical=root.SytoScan.canonical(code);
   if(!canonical||canonical.padStart(14,"0")!==key||seen.has(key)||typeof name!=="string"||!name.trim()||name.length>120||typeof brand!=="string"||!brand||!["g","ml"].includes(unit)||!Array.isArray(values)||values.length!==5||!Array.isArray(market))throw Error("OFF fields");
   const [k,p,f,c,fib]=values;
   if(![k,p,f,c].every(Number.isFinite)||!values.every((v,i)=>v===null||(Number.isFinite(v)&&v>=0&&v<=(i===0?1000:100)))||!root.SytoFoodDetail.validExtras(extras))throw Error("OFF nutrients");
   seen.add(key);
   out.push({id:"off-"+key,source,sourceId:code,barcode:code,name,brand,unit,category23:"custom",syn:brand+" "+code,k,p,f,c,fib,extras});
  }
  return out;
 }
 async function load(){
  if(loaded)return rows;
  request??=(async()=>{
   const r=await fetch("./catalog/off-ru.json");if(!r.ok)throw Error("OFF unavailable");
   rows=parse(await r.json());byCode=new Map(rows.map(p=>[root.SytoScan.canonical(p.barcode).padStart(14,"0"),p]));
   loaded=true;return rows;
  })().catch(e=>{request=null;throw e;});
  return request;
 }
 function lookup(code){const key=root.SytoScan.canonical(code)?.padStart(14,"0");return key?byCode.get(key):undefined;}
 root.SytoBrands={parse,load,lookup,current:()=>rows,ready:()=>loaded};
})(globalThis);
