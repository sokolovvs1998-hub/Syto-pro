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
 function parse(pack){
  if(pack?.version!==1||pack.source!==source||!Array.isArray(pack.foods)||pack.foods.length>100000)throw Error("OFF format");
  const seen=new Set(),out=[];
  for(const row of pack.foods){
   if(!Array.isArray(row)||![8,9].includes(row.length))throw Error("OFF row");
   const [key,code,name,brand,unit,values,extras,market,tags=[]]=row;
   const canonical=root.SytoScan.canonical(code);
   if(!canonical||canonical.padStart(14,"0")!==key||seen.has(key)||typeof name!=="string"||!name.trim()||name.length>120||typeof brand!=="string"||!brand||!["g","ml"].includes(unit)||!Array.isArray(values)||values.length!==5||!Array.isArray(market)||!Array.isArray(tags)||tags.length>100||tags.some(t=>typeof t!=="string"||t.length>200))throw Error("OFF fields");
   const [k,p,f,c,fib]=values;
   if(![k,p,f,c].every(Number.isFinite)||!values.every((v,i)=>v===null||(Number.isFinite(v)&&v>=0&&v<=(i===0?1000:100)))||!root.SytoFoodDetail.validExtras(extras))throw Error("OFF nutrients");
   seen.add(key);
   out.push({id:"off-"+key,source,sourceId:code,barcode:code,name,brand,unit,category23:classify(name,brand,tags),syn:brandAliases(brand)+" "+brand+" "+code,k,p,f,c,fib,extras});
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
 root.SytoBrands={parse,load,lookup,classify,sourceCategory,brandAliases,current:()=>rows,ready:()=>loaded};
})(globalThis);
