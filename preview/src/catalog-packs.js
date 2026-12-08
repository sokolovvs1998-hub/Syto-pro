(function(root){
 "use strict";
 const source="USDA FNDDS 2021–2023";
 const columns=["k","p","f","c","fib","sugar","sodium","saturated","calcium","iron","magnesium","potassium","vitC","vitD","vitB12","caffeine"];
 const localized=new Map([["11400000",["Yogurt, NFS","Йогурт (вид не уточнён)"]],["11400010",["Yogurt, Greek, NS as to type of milk or flavor","Греческий йогурт (жирность и вкус не уточнены)"]],["11410000",["Yogurt, NS as to type of milk or flavor","Йогурт (жирность и вкус не уточнены)"]],["11411010",["Yogurt, NS as to type of milk, plain","Йогурт без вкусовых добавок (жирность не уточнена)"]],["11411100",["Yogurt, whole milk, plain","Йогурт из цельного молока без добавок"]],["11411200",["Yogurt, low fat milk, plain","Йогурт из молока пониженной жирности без добавок"]],["11411300",["Yogurt, nonfat milk, plain","Йогурт из обезжиренного молока без добавок"]],["11411390",["Yogurt, Greek, NS as to type of milk, plain","Греческий йогурт без добавок (жирность не уточнена)"]],["11411400",["Yogurt, Greek, whole milk, plain","Греческий йогурт из цельного молока без добавок"]],["11411410",["Yogurt, Greek, low fat milk, plain","Греческий йогурт из молока пониженной жирности без добавок"]],["11411420",["Yogurt, Greek, nonfat milk, plain","Греческий йогурт из обезжиренного молока без добавок"]],["11430000",["Yogurt, NS as to type of milk, fruit","Фруктовый йогурт (жирность не уточнена)"]],["11431000",["Yogurt, whole milk, fruit","Фруктовый йогурт из цельного молока"]],["11432000",["Yogurt, low fat milk, fruit","Фруктовый йогурт из молока пониженной жирности"]],["11433000",["Yogurt, nonfat milk, fruit","Фруктовый йогурт из обезжиренного молока"]],["11433990",["Yogurt, Greek, NS as to type of milk, fruit","Греческий йогурт с фруктами (жирность не уточнена)"]],["11434000",["Yogurt, Greek, whole milk, fruit","Греческий йогурт с фруктами из цельного молока"]],["11434010",["Yogurt, Greek, low fat milk, fruit","Греческий йогурт с фруктами из молока пониженной жирности"]],["11434020",["Yogurt, Greek, nonfat milk, fruit","Греческий йогурт с фруктами из обезжиренного молока"]],["11434090",["Yogurt, NS as to type of milk, flavors other than fruit","Йогурт с нефруктовым вкусом (жирность не уточнена)"]],["11434100",["Yogurt, whole milk, flavors other than fruit","Йогурт из цельного молока с нефруктовым вкусом"]],["11434200",["Yogurt, low fat milk, flavors other than fruit","Йогурт из молока пониженной жирности с нефруктовым вкусом"]],["11434300",["Yogurt, nonfat milk, flavors other than fruit","Йогурт из обезжиренного молока с нефруктовым вкусом"]],["11435000",["Yogurt, Greek, NS as to type of milk, flavors other than fruit","Греческий йогурт с нефруктовым вкусом (жирность не уточнена)"]],["11435010",["Yogurt, Greek, whole milk, flavors other than fruit","Греческий йогурт из цельного молока с нефруктовым вкусом"]],["11435020",["Yogurt, Greek, low fat milk, flavors other than fruit","Греческий йогурт из молока пониженной жирности с нефруктовым вкусом"]],["11435030",["Yogurt, Greek, nonfat milk, flavors other than fruit","Греческий йогурт из обезжиренного молока с нефруктовым вкусом"]],["11435100",["Yogurt, Greek, with oats","Греческий йогурт с овсом"]],["11436000",["Yogurt, liquid","Йогурт питьевой"]]]);
 const aliases=[
  [/\bSOUP\b/i,"суп"],[/\bBROTH\b/i,"бульон"],[/\bSTEW\b/i,"рагу"],
  [/\bSANDWICH(?:ES)?\b/i,"сэндвич бутерброд"],[/\bPIZZA\b/i,"пицца"],
  [/\b(BURGER|HAMBURGER|CHEESEBURGER)\b/i,"бургер гамбургер"],
  [/\b(PANCAKES?|CREPES?)\b/i,"блины блинчики"],[/\b(OMELET|OMELETTE)\b/i,"омлет"],
  [/\bEGGS?\b/i,"яйцо яйца"],[/\bSALAD\b/i,"салат"],[/\b(PORRIDGE|OATMEAL)\b/i,"каша овсянка"],
  [/\b(DUMPLINGS?|PIEROGI|PIROGI)\b/i,"клецки вареники пельмени"],[/\bMEATBALLS?\b/i,"фрикадельки тефтели"],
  [/\bCASSEROLE\b/i,"запеканка"],[/\b(POTATO|POTATOES)\b/i,"картофель картошка"],[/\bMASHED\b/i,"пюре"],
  [/\b(SAUCE|GRAVY)\b/i,"соус подлива"],[/\bCHOCOLATE\b/i,"шоколад"],[/\b(COOKIES?|BISCUITS?)\b/i,"печенье"],
  [/\bICE CREAM\b/i,"мороженое"],[/\b(CAKE|CUPCAKES?)\b/i,"торт кекс"],[/\b(COFFEE|ESPRESSO)\b/i,"кофе"],
  [/\bTEA\b/i,"чай"],[/\bJUICE\b/i,"сок"],[/\bSMOOTHIE\b/i,"смузи"],[/\bFRIED\b/i,"жареный"],
  [/\bBOILED\b/i,"отварной"],[/\b(BAKED|ROASTED)\b/i,"запеченный"],[/\bGRILLED\b/i,"гриль"]
 ];
 function category(group){
  if(/mixed dishes|pizza|burgers|sandwich|soups|tacos|burritos|stew/i.test(group))return "dishes";
  if(/beverages|coffee|tea|juice|water/i.test(group))return "drinks";
  if(/yogurt|cheese|milk|dairy/i.test(group))return "dairy";
  if(/fruit/i.test(group))return "fruit";
  if(/vegetables|potatoes/i.test(group))return "veg";
  if(/fish|seafood/i.test(group))return "fish";
  if(/poultry|meat|eggs/i.test(group))return "meat";
  if(/beans|peas|legumes/i.test(group))return "beans";
  if(/nuts|seeds/i.test(group))return "nuts";
  if(/bread|rolls|tortilla/i.test(group))return "bread";
  if(/rice|pasta|cereal|grains/i.test(group))return "groats";
  return "other";
 }
 function parse(pack){
  if(pack?.version!==1||pack.source!==source||JSON.stringify(pack.columns)!==JSON.stringify(columns)||!Array.isArray(pack.foods)||pack.foods.length>7000)throw Error("FNDDS format");
  const seen=new Set(),out=[];
  for(const row of pack.foods){
   if(!Array.isArray(row)||row.length!==6)throw Error("FNDDS row");
   const [code,fdc,name,group,values,portions]=row;
   if(!/^\d{8}$/.test(code)||seen.has(code)||!Number.isSafeInteger(fdc)||typeof name!=="string"||!name.trim()||name.length>120||typeof group!=="string"||!Array.isArray(values)||values.length!==columns.length||!Array.isArray(portions)||portions.length>8)throw Error("FNDDS fields");
   const [k,p,f,c,fib]=values;
   if(![k,p,f,c].every(Number.isFinite)||![k,p,f,c,fib].every((v,i)=>v===null||(Number.isFinite(v)&&v>=0&&v<=(i===0?1000:100))))throw Error("FNDDS macros");
   const extras=Object.fromEntries(columns.slice(5).map((key,i)=>[key,values[i+5]]).filter(([,v])=>v!==null));
   const measures=portions.map(([label,factor],i)=>({id:"fndds-"+i,label,factor,origin:source}));
   if(!root.SytoFoodDetail.validExtras(extras)||!root.SytoFoodDetail.validMeasures(measures))throw Error("FNDDS extras");
   const syn=[root.SytoArchive.searchAliases(name.toUpperCase()),...aliases.filter(([rx])=>rx.test(name)).map(([,s])=>s)].join(" ");
   const translation=localized.get(code);
   const display=translation?.[0]===name?translation[1]:name;
   seen.add(code);out.push({id:"fndds-"+code,source,sourceId:code,name:display,archiveName:name+" · FDC "+fdc,category23:category(group),unit:"g",syn:[name,syn].join(" "),k,p,f,c,fib,extras,portions:measures});
  }
  return out;
 }
 let products=[],loaded=false,request;
 async function load(){
  if(loaded)return products;
  request??=(async()=>{
   const res=await fetch("./catalog/fndds.json");if(!res.ok)throw Error("FNDDS unavailable");
   products=parse(await res.json());loaded=true;return products;
  })().catch(e=>{request=null;throw e;});
  return request;
 }
 root.SytoFoodPacks={parse,load,current:()=>products,ready:()=>loaded};
})(globalThis);
