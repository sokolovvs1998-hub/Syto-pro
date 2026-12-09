(function(root){
 "use strict";
 const source="Open Food Facts · ODbL";
 let rows=[],byCode=new Map(),request,loaded=false;
 // The initial OFF export has no category tags. Classify only recognizable
 // product names, not brand names or incidental ingredients. Unknown stays other.
 const categories=[
  ["sport",/^(?:сывороточн[а-я]* протеин|протеин|гейнер|изотоник|whey protein|protein powder|mass gainer)(?: |$)/u],
  ["dishes",/^(?:суп|борщ|пельмен|вареник|пицц|салат|сэндвич|бутерброд|плов|сырник|запеканк|блин|котлет|soup|pizza|sandwich|salad|dumpling)/u],
  ["other",/^(?:шоколад|конфет|печень|вафл|морожен|джем|варенье|мед(?: |$)|мармелад|майонез|кетчуп|соус|масло (?:подсолнеч|оливков|растительн)|chocolate|candy|cookies|ice cream|jam|mayonnaise|sauce)/u],
  ["dairy",/^(?:молоко|кефир|йогурт|ряженк|творог|сметан|сливк|сыр(?: |$)|сырок|масло сливоч|яйц|простокваш|milk|yogurt|yoghurt|cheese|cream|butter|eggs?)(?:.*)/u],
  ["drinks",/^(?:сок(?: |$)|нектар|напиток|вода|чай|кофе|лимонад|компот|квас|juice|nectar|water|tea|coffee|drink|lemonade)/u],
  ["fish",/^(?:рыба|лосос|семг|тунец|треск|минтай|селед|сельд|скумбр|кревет|кальмар|fish|salmon|tuna|shrimp|herring)/u],
  ["meat",/^(?:куриц|курин|индейк|говядин|свинин|колбас|сосиск|ветчин|бекон|фарш|chicken|turkey|beef|pork|sausage|ham|bacon)/u],
  ["groats",/^(?:греч|рис(?: |$)|крупа|овсян|хлопья|макарон|спагетти|лапша|булгур|пшено|перлов|rice|pasta|oats|buckwheat|noodles|cereal)/u],
  ["bread",/^(?:хлеб|батон|лаваш|булоч|багет|круассан|bread|baguette|croissant)/u],
  ["beans",/^(?:фасол|нут(?: |$)|чечевиц|горох|хумус|тофу|beans|chickpeas|lentils|peas|tofu|hummus)/u],
  ["nuts",/^(?:орех|миндал|арахис|фисташ|кешью|фундук|семеч|nuts|almonds|peanuts|cashews|pistachios)/u],
  ["veg",/^(?:овощ|картоф|морков|капуст|огур|помидор|томат|свекл|кабач|брокколи|vegetables|potatoes|carrots|cabbage|cucumber|tomatoes)/u],
  ["fruit",/^(?:яблок|банан|груш|апельсин|виноград|клубник|малин|черник|фрукт|ягод|чернослив|курага|apples|bananas|pears|oranges|fruit|berries|grapes)/u],
 ];
 // Exact source taxonomy tags take precedence over heuristic names, except
 // where a more specific recognizable product name avoids a broad ancestor.
 const tagGroups=[
  ["sport",["en:sports-nutrition","en:protein-bars","en:protein-powders","en:protein-shakes"]],
  ["sweets",["en:ice-creams","en:ice-cream","en:chocolates","en:candies","en:confectioneries","en:sweet-snacks","en:biscuits-and-cakes","en:biscuits","en:cakes","en:waffles"]],
  ["snacks",["en:salty-snacks","en:chips-and-fries","en:crisps","en:potato-crisps","en:popcorn","en:crackers"]],
  ["condiments",["en:sauces","en:condiments","en:mayonnaises","en:ketchups","en:mustards","en:spices","en:seasonings","en:vinegars","en:salts"]],
  ["dishes",["en:meals","en:pizzas","en:sandwiches","en:prepared-salads","en:soups","en:ready-made-meals"]],
  ["fish",["en:fish","en:seafood","en:crustaceans","en:fish-eggs","en:canned-fishes"]],
  ["meat",["en:meats","en:poultries","en:sausages","en:prepared-meats","en:hams"]],
  ["dairy",["en:dairies","en:milks","en:yogurts","en:cheeses","en:eggs","en:fermented-milk-products","en:butters"]],
  ["drinks",["en:beverages","en:fruit-juices","en:waters","en:teas","en:coffees"]],
  ["bread",["en:breads","en:bread","en:flatbreads","en:viennoiseries"]],
  ["beans",["en:legumes","en:pulses","en:tofu"]],
  ["nuts",["en:nuts","en:seeds"]],
  ["groats",["en:pastas","en:rice","en:cereals-and-potatoes","en:breakfast-cereals","en:flours"]],
  ["veg",["en:vegetables","en:olives","en:mushrooms"]],
  ["fruit",["en:fruits","en:dried-fruits"]],
  ["other",["en:fats","en:vegetable-oils","en:oils","en:sugars","en:honeys"]]
 ];
 const extraNames=[
  // Specific product descriptions only; generic "паста", "филе" and "смесь"
  // remain ambiguous unless a qualifying word establishes the category.
  ["sport",/^(?:протеинов[а-я]* (?:смесь|пудинг|десерт|чипс|брауни)|сывороточн[а-я]* белок|protein (?:pudding|blend|isolate|crisps|brownie)|whey (?:isolate|concentrate))(?: |$)/u],
  ["dairy",/^(?:питьев[а-я]* йогурт|творожное зерно|продукт (?:творожн[а-я]*|йогуртн[а-я]*)|сгущен[а-я]* сливки|молочный коктейль|сыр творожный|сыр плавленый|kefir|mozzarella|sour cream)(?: |$)/u],
  ["fish",/^(?:горбуша|форель|палтус|камбала|хек|сайра|анчоус[а-я]*|рыбн[а-я]* (?:консерв[а-я]*|палочк[а-я]*|полуфабрикат[а-я]*)|филе (?:тунца|горбуши|форели|хека|палтуса|морского гребешка)|canned tuna)(?: |$)/u],
  ["meat",/^(?:буженина|шницел[а-я]*|стрипсы куриные|мясн[а-я]* (?:продукт[а-я]*|снек[а-я]*)|продукт из мяса|филе (?:грудки|бедра) (?:индейки|курицы|цыпленка|цыплят)|филе (?:цыпленка|цыплят|индейки)|докторская колбаса)(?: |$)/u],
  ["groats",/^(?:геркулес|гранола|пшеничн[а-я]* каш[а-я]*|рисовая каша|рисовые хлопья|гречневые хлопья|кукурузная каша|пшенная каша|манная каша)(?: |$)/u],
  ["bread",/^(?:чиабатта|пшеничный батон|пшеничный хлебец|ржаной хлебец|ржаной батон|сухари панировочные)(?: |$)/u],
  ["dishes",/^(?:винегрет|биточки|оладьи|пюре картофельное|паста орзо с|паста карбонара|паста болоньезе|готовый обед|готовое блюдо)(?: |$)/u],
  ["nuts",/^(?:паста (?:арахисовая|миндальная|фисташковая)|арахисовая паста|миндальная паста|peanut butter|almond butter)(?: |$)/u],
  ["sweets",/^(?:вафельн[а-я]* (?:батончик|трубочк[а-я]*|конфет[а-я]*)|гематоген|маршмеллоу|медовик|кекс[а-я]*|паста шоколадн[а-я]*|шоколадная паста|белевская пастила)(?: |$)/u],
  ["condiments",/^(?:паста томатная|томатная паста|перечный соус)(?: |$)/u],
  ["drinks",/^(?:энергетик|энергетический напиток|пиво безалкогольное|какао напиток)(?: |$)/u],
  ["veg",/^(?:спаржа|корнишоны|кимчи|квашеная капуста|пюре из (?:кабачков|тыквы|моркови))(?: |$)/u],
  ["fruit",/^(?:пюре фруктов[а-я]*|пюре из (?:абрикосов|яблок|груш|персиков))(?: |$)/u],
  ["sweets",/^(?:шоколад|молочный шоколад|горький шоколад|темный шоколад|конфет|печень[ея]|вафл|морожен|пломбир|эскимо|сорбет|зефир|пастил|мармелад|халв|карамел|драже|козинак|пряник|торт|пирожн|чизкейк|chocolate|candy|cookies|ice cream|waffles|cake)/u],
  ["snacks",/^(?:чипс|сухарик|попкорн|гренк|крекер|crisps|potato chips|popcorn|crackers)/u],
  ["condiments",/^(?:соус|майонез|кетчуп|горчиц|приправа|специи|соль(?: |$)|уксус|чесночный соус|томатный соус|sauce|mayonnaise|ketchup|mustard|seasoning|vinegar)/u],
  ["sport",/^(?:протеинов[а-я]* (?:батончик|коктейл|печень|вафл)|protein (?:bar|shake|cookie)|high protein bar)/u],
  ["dairy",/^(?:творожн[а-я]* (?:сыр|десерт|масса|мусс|продукт|крем)|творожок|биойогурт|скир|айран|ацидофилин|ацидобифилин|сгущен[а-я]* молоко|сгущенка|плавлен[а-я]* сыр|мягкий сыр|cottage cheese|greek yogurt|skyr|tvorog)/u],
  ["meat",/^(?:сардельк|сервелат|карбонад|шашлык|мясо(?: |$)|печень (?:курин|говяж|свин)|стейк (?:говяж|свин)|филе (?:курин|индейк)|наггетс)/u],
  ["fish",/^(?:икра(?: |$)|крабовые палоч|кильк|миди|сардин|филе (?:лосос|семг|треск|минта|сельд|скумбр)|консервы (?:сардин|тунц)|коктейль из морепродуктов|риет из (?:горбуш|лосос|тунц))/u],
  ["dishes",/^(?:омлет|онигири|фрикадельк|равиол|сендвич|холодец|бульон|ролл(?: |$)|люля кебаб)/u],
  ["bread",/^(?:хлебц|сушки|сдоба|булка|слойк|лепешк|тортиль|штрудел|изделие хлебобулоч)/u],
  ["groats",/^(?:каша|мука|мюсли|отруб|птитим|киноа|quinoa|penne|рисовая лапша|кукурузные хлопья)/u],
  ["nuts",/^(?:семена (?:чиа|льна|тыкв|подсолнеч)|ядра (?:орех|миндал|фундук))/u],
  ["veg",/^(?:оливки|маслины|кукуруза|горошек)/u],
  ["fruit",/^(?:вишня|персик|абрикос|ананас|манго|киви)(?: |$)/u],
  ["other",/^(?:сахар|мед(?: |$)|сироп|джем|варенье|масло (?:подсолнеч|оливков|растительн))/u],
 ];
 function sourceCategory(tags){
  const set=new Set(tags||[]);
  return tagGroups.find(([,group])=>group.some(t=>set.has(t)))?.[0];
 }
 const brandGroups=[
  ["danone","данон"],["activia","активиа"],["alpro","алпро"],["actimel","актимель"],["nestle","нестле"],["nescafe","нескафе"],["nesquik","несквик"],["barilla","барилла"],["heinz","хайнц"],["bonduelle","бондюэль"],["milka","милка"],["snickers","сникерс"],["twix","твикс"],["oreo","орео"],["lay s","lays","лейс"],["pringles","принглс"],["coca cola","кока кола"],["pepsi","пепси"],["lipton","липтон"],["prostokvashino","простоквашино"],["vkusvill","vkusvil","вкусвилл"],["miratorg","мираторг"],["agusha","агуша"],["frutonyanya","фрутоняня"],["epica","эпика"]
 ];
 const normalize=value=>String(value||"").toLowerCase().replaceAll("ё","е").replace(/[\u00c0-\u024f]/g,ch=>ch.normalize("NFD").replace(/[\u0300-\u036f]/g,"")).replace(/[^а-яa-z0-9]+/g," ").trim();
 const brandIndex=new Map(brandGroups.flatMap(group=>group.map(name=>[name,group.join(" ")])));
 function brandAliases(brand){return [...new Set(String(brand).split(/[,;\/]/).flatMap(name=>{const key=normalize(name);return [key,brandIndex.get(key)||""]}).filter(Boolean))].join(" ")}
 function classify(name,brand,tags=[]){
  const raw=String(name).split(" · ")[0];
  let n=normalize(raw);
  const b=normalize(brand);
  if(b&&n.startsWith(b+" "))n=n.slice(b.length+1);
  const specific=extraNames.find(([,rx])=>rx.test(n))?.[0];
  const source=sourceCategory(tags);
  const basic=categories.find(([,rx])=>rx.test(n))?.[0];
  // Explicit product type before broad source ancestors; source beats fallback.
  return specific||source||basic||"unclassified";
 }
 // Decode source display entities as plain text, never HTML. Raw source rows
 // remain unchanged in the licensed pack and existing barcode IDs stay stable.
 function displayText(value){
  const entities={quot:'"',apos:"'",amp:"&",lt:"<",gt:">",nbsp:" ",laquo:"«",raquo:"»"};
  return value.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi,(match,dec,hex,named)=>{
   if(named)return entities[named.toLowerCase()]??match;
   const cp=dec?Number(dec):parseInt(hex,16);
   return cp>=32&&cp<=0x10ffff&&!(cp>=0x7f&&cp<=0x9f)&&!(cp>=0xd800&&cp<=0xdfff)?String.fromCodePoint(cp):match;
  });
 }
 // Importer permits brandless candidates without market only when a regional
 // allocation, a descriptive name and an explicit source category coexist.
 // The prefix is not displayed as a country of sale or origin.
 function brandlessCandidate(code,name,tags){
  return /^(?:0)?(?:46[0-9]|481|487|470|485|478|476|488|483)[0-9]{10}$/.test(code)&&
   name.length>=10&&(name.match(/\p{L}{3,}/gu)||[]).length>=2&&
   tags.some(t=>typeof t==="string"&&t.startsWith("en:"));
 }
 function parse(pack){
  if(pack?.version!==1||pack.source!==source||!Array.isArray(pack.foods)||pack.foods.length>100000)throw Error("OFF format");
  const seen=new Set(),out=[];
  for(const row of pack.foods){
   if(!Array.isArray(row)||![8,9].includes(row.length))throw Error("OFF row");
   const [key,code,name,brand,unit,values,extras,market,tags=[]]=row;
   const canonical=root.SytoScan.canonical(code);
   if(!canonical||canonical.padStart(14,"0")!==key||seen.has(key)||typeof name!=="string"||!name.trim()||name.length>120||typeof brand!=="string"||brand.length>100||(!brand&&!market?.length&&(!Array.isArray(tags)||!brandlessCandidate(code,name,tags)))||!["g","ml"].includes(unit)||!Array.isArray(values)||values.length!==5||!Array.isArray(market)||market.some(t=>typeof t!=="string"||!/^en:[a-z-]+$/.test(t))||!Array.isArray(tags)||tags.length>100||tags.some(t=>typeof t!=="string"||t.length>200))throw Error("OFF fields");
   const [k,p,f,c,fib]=values;
   if(![k,p,f,c].every(Number.isFinite)||!values.every((v,i)=>v===null||(Number.isFinite(v)&&v>=0&&v<=(i===0?1000:100)))||!root.SytoFoodDetail.validExtras(extras))throw Error("OFF nutrients");
   seen.add(key);
   const displayName=displayText(name),displayBrand=displayText(brand);
   out.push({id:"off-"+key,source,sourceId:code,barcode:code,name:displayName,brand:displayBrand,market:[...market],unit,category23:classify(displayName,displayBrand,tags),syn:brandAliases(displayBrand)+" "+displayBrand+" "+code,k,p,f,c,fib,extras});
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
 const usdaSource = "USDA Branded · этикетка";
 const usdaAliases = [[/\b(?:protein bar|protein powder|whey protein|sports drink)\b/i,"спортивное питание протеин"],
  [/\b(?:pizza|lasagna|sandwich|soup|burrito)\b/i,"готовое блюдо"],
  [/\b(?:burger|hamburger)\b/i,"бургер гамбургер"],[/\b(?:yogurt|yoghurt)\b/i,"йогурт"],
  [/\b(?:milk|cheese)\b/i,"молочное"],[/\bcheese\b/i,"сыр"],[/\bchicken\b/i,"курица"],
  [/\bchocolate\b/i,"шоколад"],[/\bfrozen\b/i,"замороженный"],[/\bpasta\b/i,"макароны паста"],
  [/\b(?:oats|oatmeal)\b/i,"овсянка"],[/\b(?:bread|toast)\b/i,"хлеб"]];
 const usdaCategories=new Set([...tagGroups.map(([category])=>category),"unclassified"]);
 function parseUsda(rows, limit=3000) {
  if (!Array.isArray(rows) || !rows.length || rows.length>limit) throw Error("USDA branded pack");
  let previous = "";
  return rows.map(row => {
   if (!Array.isArray(row) || row.length!==9) throw Error("USDA branded row");
   const [key,code,fdc,name,brand,baseCategory,values,extras,market]=row;
   if (typeof key!=="string" || key<=previous || root.SytoScan.canonical(code)?.padStart(14,"0")!==key ||
     typeof fdc!=="string" || !/^\d+$/.test(fdc) || typeof name!=="string" || !name.trim() || name.length>120 ||
     typeof brand!=="string" || !brand.trim() || brand.length>100 || typeof market!=="string" || market.length>100 ||
     !usdaCategories.has(baseCategory) || !Array.isArray(values) || values.length!==5 ||
     !values.slice(0,4).every(Number.isFinite) || !values.every((v,i)=>v===null||(Number.isFinite(v)&&v>=0&&v<=(i===0?1000:100))) ||
     !root.SytoFoodDetail.validExtras(extras)) throw Error("USDA branded fields");
   previous=key;
   const [k,p,f,c,fib]=values;
   const inferred=classify(name,brand);
   const category23=baseCategory==="unclassified" || inferred==="sport" ? inferred : baseCategory;
   const syn=[brandAliases(brand),code,...usdaAliases.filter(([pattern])=>pattern.test(name)).map(([,alias])=>alias)].join(" ");
   return {id:"usda-branded-"+key,source:usdaSource,sourceId:fdc,barcode:code,name,brand,market:[market],unit:"g",category23,syn,k,p,f,c,fib,extras};
  });
 }
 let usdaRows=[], extraRows=[], usdaRequest, extraRequest;
 const usdaByCode=new Map(), shardRequests=new Map(), manifests=new Map();
 const usdaPacks = {
  base:{prefix:"usda-branded",pattern:/^usda-branded-\d{2}\.bin$/,files:17,rows:50000,part:3000},
  extra:{prefix:"usda-expansion",pattern:/^usda-expansion-\d{2}\.bin$/,files:20,rows:120000,part:6000},
 };
 async function brandManifest(pack){
  if(!manifests.has(pack.prefix))manifests.set(pack.prefix,(async()=>{
   const response=await fetch("./catalog/"+pack.prefix+".json");
   if(!response.ok)throw Error("USDA branded unavailable");
   const {version,files,count}=await response.json();
   if(version!==1||!Array.isArray(files)||!files.length||files.length>pack.files||!Number.isInteger(count)||count<1||count>pack.rows||
     new Set(files.map(file=>file?.name)).size!==files.length||
     !files.every((file,i)=>pack.pattern.test(file?.name)&&/^\d{14}$/.test(file.first)&&
       /^\d{14}$/.test(file.last)&&file.first<=file.last&&(!i||files[i-1].last<file.first)))throw Error("USDA branded manifest");
   return {files,count};
  })().catch(error=>{manifests.delete(pack.prefix);throw error;}));
  return manifests.get(pack.prefix);
 }
 function brandShard(file,pack){
  if(!shardRequests.has(file.name)){
   const request=(async()=>{
    const res=await fetch("./catalog/"+file.name);
    if(!res.ok||!res.body)throw Error("USDA branded shard unavailable");
    const unpacked=new Response(res.body.pipeThrough(new DecompressionStream("gzip")));
    const rows=parseUsda(await unpacked.json(),pack.part);
    const key=product=>root.SytoScan.canonical(product.barcode).padStart(14,"0");
    if(key(rows[0])!==file.first||key(rows.at(-1))!==file.last)throw Error("USDA branded shard bounds");
    for(const row of rows)if(!usdaByCode.has(key(row)))usdaByCode.set(key(row),row);
    return rows;
   })().catch(error=>{shardRequests.delete(file.name);throw error;});
   shardRequests.set(file.name,request);
  }
  return shardRequests.get(file.name);
 }
 async function readUsdaPack(pack){
  const {files,count}=await brandManifest(pack), products=[];
  for(let i=0;i<files.length;i+=3){
   const shards=await Promise.all(files.slice(i,i+3).map(file=>brandShard(file,pack)));
   for(const shard of shards)products.push(...shard);
  }
  if(products.length!==count)throw Error("USDA branded count");
  return products;
 }
 async function loadUsda(){
  usdaRequest??=readUsdaPack(usdaPacks.base).then(rows=>usdaRows=rows).catch(error=>{usdaRequest=null;throw error;});
  return usdaRequest;
 }
 async function loadUsdaExtra(){
  extraRequest??=readUsdaPack(usdaPacks.extra).then(rows=>extraRows=rows).catch(error=>{extraRequest=null;throw error;});
  return extraRequest;
 }
 async function lookupUsda(code){
  const key=root.SytoScan.canonical(code)?.padStart(14,"0");
  if(!key)return undefined;
  for(const pack of Object.values(usdaPacks)){
   if(usdaByCode.has(key))return usdaByCode.get(key);
   const {files}=await brandManifest(pack);
   const file=files.find(part=>part.first<=key&&key<=part.last);
   if(file)await brandShard(file,pack);
  }
  return usdaByCode.get(key);
 }
 function lookup(code){
  const key=root.SytoScan.canonical(code)?.padStart(14,"0");
  return key ? byCode.get(key) || localByCode.get(key) || usdaByCode.get(key) : undefined;
 }
 let localRows=[],localRequest,localByCode=new Map();
 function parseLocal(pack){
  if(pack?.version!==1||!Array.isArray(pack.entries)||pack.entries.length>300000)throw Error("Regional factual pack");
  const ids=new Set(),codes=new Set();return pack.entries.map(r=>{
   if(!/^ru-fact-[a-z0-9-]+$/.test(r.id)||ids.has(r.id)||typeof r.brand!=="string"||!r.brand.trim()||r.brand.length>100||typeof r.name!=="string"||!r.name.trim()||r.name.length+r.brand.length+3>120||!["g","ml"].includes(r.unit)||!["manufacturer","retailer","licensed"].includes(r.sourceKind)||!/^https:\/\//.test(r.sourceUrl)||![r.k,r.p,r.f,r.c].every(Number.isFinite)||r.k<0||r.k>1000||[r.p,r.f,r.c].some(v=>v<0||v>100)||r.p+r.f+r.c>105||Math.abs(r.k-(4*r.p+9*r.f+4*r.c))>Math.max(40,r.k*.2)||!(r.fib===null||Number.isFinite(r.fib)&&r.fib>=0&&r.fib<=100))throw Error("Regional fact fields: "+r.id);
   const code=r.gtin==null?null:root.SytoScan.canonical(r.gtin);
   const key=code?.padStart(14,"0");if(r.gtin!=null&&(!key||codes.has(key)))throw Error("Regional GTIN conflict: "+r.id);
   if(key)codes.add(key);ids.add(r.id);return {...r,...(code?{barcode:code}:{}),name:r.name+" · "+r.brand,source:"Российская карточка товара",sourceId:r.id,syn:r.brand+" "+brandAliases(r.brand)+" "+(r.retailer||""),market:Array.isArray(r.market)&&r.market.length?r.market:["en:russia"]};
  });
 }
 function loadLocal(){localRequest??=fetch("./catalog/ru-product-facts.json").then(r=>{if(!r.ok)throw Error("Regional facts unavailable");return r.json();}).then(pack=>{localRows=parseLocal(pack);localByCode=new Map(localRows.filter(r=>r.barcode).map(r=>[root.SytoScan.canonical(r.barcode).padStart(14,"0"),r]));return localRows;}).catch(e=>{localRequest=null;throw e;});return localRequest;}
 root.SytoBrands={parse,parseUsda,parseLocal,loadLocal,local:()=>localRows,load,loadUsda,loadUsdaExtra,lookup,lookupUsda,classify,sourceCategory,brandAliases,
  current:()=>rows,usda:()=>usdaRows,extra:()=>extraRows,ready:()=>loaded,usdaReady:()=>usdaRows.length>0,usdaSource};
})(globalThis);
