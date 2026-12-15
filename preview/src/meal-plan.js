(function (root) {
  "use strict";
  const Food = root.SytoFoodDetail;
  const C = root.SytoCatalog;

  function slotId(date, meal) {
    return date + "|" + meal;
  }

  function validPlan(plan, validDate, mealNames, validProduct) {
    if (plan === undefined) return true;
    if (
      !plan ||
      plan.version !== 1 ||
      !Array.isArray(plan.slots) ||
      plan.slots.length > 5000 ||
      !Array.isArray(plan.checked) ||
      plan.checked.length > 20000
    )
      return false;
    const validLine = (item, amountMax) =>
      item &&
      Number.isFinite(item.grams) &&
      item.grams > 0 &&
      item.grams <= amountMax &&
      validProduct(item.product);
    return (
      plan.slots.every(
        (slot) =>
          slot &&
          validDate(slot.date) &&
          mealNames.includes(slot.meal) &&
          slot.id === slotId(slot.date, slot.meal) &&
          typeof slot.logged === "boolean" &&
          Array.isArray(slot.items) &&
          (slot.items.length > 0 || slot.logged) &&
          slot.items.length <= 100 &&
          slot.items.every(
            (item) =>
              validLine(item, 5000) &&
              item.grams >= 1 &&
              Food.validQuantity(item) &&
              (item.ingredients === undefined ||
                (Array.isArray(item.ingredients) &&
                  item.ingredients.length <= 100 &&
                  item.ingredients.every((line) => validLine(line, 25e6)))),
          ),
      ) &&
      (plan.training === undefined ||
        (Array.isArray(plan.training) &&
          plan.training.length <= 1000 &&
          plan.training.every(validDate) &&
          new Set(plan.training).size === plan.training.length)) &&
      new Set(plan.slots.map((slot) => slot.id)).size === plan.slots.length &&
      plan.checked.every(
        (key) => typeof key === "string" && key.length <= 310,
      ) &&
      new Set(plan.checked).size === plan.checked.length
    );
  }

  function ingredientSnapshot(item, recipe) {
    if (item.ingredients) return item.ingredients;
    if (!recipe) return undefined;
    return recipe.items.map(({ product, grams }) => ({
      product: C.snapshot(product),
      grams: (grams / recipe.cooked) * item.grams,
    }));
  }

  function shoppingList(slots) {
    const products = new Map();
    for (const slot of slots)
      for (const item of slot.items) {
        for (const line of item.ingredients || [item]) {
          const unit = Food.baseUnit(line.product);
          const key =
            (line.product.id || C.normalize(line.product.name)) + "|" + unit;
          const previous = products.get(key);
          if (previous) previous.amount += line.grams;
          else
            products.set(key, {
              key,
              name: line.product.name,
              unit,
              amount: line.grams,
            });
        }
      }
    return [...products.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "ru"),
    );
  }
  // Preserve existing period + product + quantity keys so saved marks survive upgrades.
  function shoppingChecklist(slots,period,checked=[]){
    const marked=new Set(checked);
    const entries=shoppingList(slots).map(entry=>{
      const checkKey=period+"|"+entry.key+"|"+entry.amount.toFixed(3);
      return {...entry,checkKey,checked:marked.has(checkKey)};
    });
    const pending=entries.filter(entry=>!entry.checked),purchased=entries.filter(entry=>entry.checked);
    return {entries,pending,purchased,total:entries.length,done:purchased.length};
  }
  function shoppingText(entries,formatAmount){
    return entries.map(entry=>entry.name.replace(/\s+/g," ").trim()+" — "+formatAmount(entry.amount,entry.unit)).join("\n");
  }
  // A one-off ingredient search, never a pantry or a claim about available quantities.
  function ingredientTerms(text){
    return [...new Set(String(text||"").split(/[,;\n]+/).map(v=>C.normalize(v).trim()).filter(Boolean))].slice(0,30);
  }
  function toggleIngredient(text,value){
    const terms=ingredientTerms(text),term=C.normalize(value).trim();
    if(!term)return terms.join(", ");
    return (terms.includes(term)?terms.filter(x=>x!==term):[...terms,term].slice(0,30)).join(", ");
  }
  function filterRecipeMatches(matches,mode="all"){
    if(mode==="complete")return matches.filter(r=>r.missing.length===0);
    if(mode==="near")return matches.filter(r=>r.missing.length<=2);
    return matches;
  }
  function recipeMatches(recipes,text){
    const terms=ingredientTerms(text);
    if(!terms.length)return [];
    const aliases=[
      ["яйцо","яйца","яиц","яйцом"],
      ["курица","курицы","куриный","куриная","куриное","куриные"],
      ["помидор","помидоры","томат","томаты"],
      ["картофель","картошка","картофеля"],
      ["гречка","гречневая","гречневый"],
      ["морковь","моркови"],
      ["огурец","огурцы","огурцов"],
      ["шампиньон","шампиньоны","шампиньонов"],
      ["овсянка","овсяные","овсяная","овсянки"]
    ];
    const matches=(name,term)=>{
      const normalized=" "+C.normalize(name)+" ";
      // Chicken eggs must not be treated as chicken meat.
      if(aliases[1].includes(term)&&aliases[0].some(word=>normalized.includes(" "+word+" ")))return false;
      if(normalized.includes(" "+term+" "))return true;
      const group=aliases.find(g=>g.includes(term));
      return !!group&&group.some(word=>normalized.includes(" "+word+" "));
    };
    return recipes.flatMap(recipe=>{
      const names=[...new Set(recipe.ingredients.filter(Boolean))];
      if(!names.length)return [];
      const found=names.filter(name=>terms.some(term=>matches(name,term)));
      if(!found.length)return [];
      return [{...recipe,found,missing:names.filter(name=>!found.includes(name))}];
    }).sort((a,b)=>a.missing.length-b.missing.length||b.found.length-a.found.length||a.name.localeCompare(b.name,"ru"));
  }
  // Nutrition constraints are opt-in; missing measurements never pass an active constraint.
  function kitchenNutrition(items,servings=1){
    const keys=["k","p","f","c"];
    if(!Array.isArray(items)||!items.length||!Number.isInteger(servings)||servings<1)return Object.fromEntries(keys.map(k=>[k,null]));
    return Object.fromEntries(keys.map(k=>{
      let total=0;
      for(const item of items){
        const value=item?.product?.[k],amount=item?.grams;
        if(!Number.isFinite(value)||value<0||!Number.isFinite(amount)||amount<=0)return [k,null];
        total+=value*amount/100;
      }
      return [k,Number.isFinite(total)?total/servings:null];
    }));
  }
  // A remaining allowance is based only on known recorded totals and configured targets.
  // No diary entries is a separate state, not evidence of zero intake.
  function kitchenRemaining(target,actual,hasRecords){
    return Object.fromEntries(["k","p","f","c"].map(key=>{
      const goal=target?.[key],value=actual?.[key];
      if(!Number.isFinite(goal)||goal<=0)return [key,{status:"no-target",value:null}];
      if(!hasRecords)return [key,{status:"no-records",value:null}];
      if(!Number.isFinite(value)||value<0)return [key,{status:"unknown",value:null}];
      const remaining=goal-value;
      return [key,{status:remaining>0?"remaining":remaining===0?"met":"above",value:remaining}];
    }));
  }
  function kitchenMatches(recipes,text,options={}){
    const {maxEnergy=null,minProtein=null,sort="match",mode="all"}=options;
    const terms=ingredientTerms(text);
    const energy=Number.isFinite(maxEnergy)&&maxEnergy>0?maxEnergy:null;
    const protein=Number.isFinite(minProtein)&&minProtein>0?minProtein:null;
    if(!terms.length&&energy===null&&protein===null)return [];
    const candidates=terms.length?recipeMatches(recipes,text):recipes.filter(r=>r.ingredients?.length).map(r=>({...r,found:[],missing:[]}));
    const filtered=filterRecipeMatches(candidates,terms.length?mode:"all").filter(r=>
      (energy===null||(Number.isFinite(r.nutrition?.k)&&r.nutrition.k<=energy))&&
      (protein===null||(Number.isFinite(r.nutrition?.p)&&r.nutrition.p>=protein)));
    const compareKnown=(a,b,key,descending=false)=>{
      const x=a.nutrition?.[key],y=b.nutrition?.[key],knownX=Number.isFinite(x),knownY=Number.isFinite(y);
      if(knownX!==knownY)return knownX?-1:1;
      return knownX?(descending?y-x:x-y):0;
    };
    return filtered.sort((a,b)=>
      (sort==="energy"?compareKnown(a,b,"k"):sort==="protein"?compareKnown(a,b,"p",true):0)||
      a.missing.length-b.missing.length||b.found.length-a.found.length||a.name.localeCompare(b.name,"ru"));
  }
  // Match the exact slot used to open the editor, including an empty slot.
  function sameSlot(expected,current){
    if(expected==null||current==null)return expected==null&&current==null;
    return JSON.stringify(expected)===JSON.stringify(current);
  }
  // A transfer copies the existing snapshots, not the current recipe or catalog.
  function transfer(slots,source,destination,mode,hasFact=false){
  if(!["copy","move"].includes(mode)||!source?.items?.length||!destination?.date||!destination?.meal)return {code:"invalid"};
  const current=slots.find(s=>s.id===source.id);
  if(!current||JSON.stringify(current)!==JSON.stringify(source))return {code:"stale"};
  const key=destination.date+"|"+destination.meal;
  if(key===source.id)return {code:"same"};
  if(mode==="move"&&current.logged)return {code:"logged"};
  if(slots.some(s=>s.id===key)||hasFact)return {code:"occupied"};
  if(mode==="copy"&&slots.length>=5000)return {code:"limit"};
  const copy={date:destination.date,meal:destination.meal,id:key,items:JSON.parse(JSON.stringify(current.items)),logged:false};
  return {code:"ok",slots:[...slots.filter(s=>mode!=="move"||s.id!==source.id),copy]};
}
  function copyDay(slots, source, date, occupied=false) {
    if (!source.length || !date) return {code:"invalid"};
    if (source.some(slot => slot.date === date)) return {code:"same"};
    if (occupied || slots.some(slot => slot.date === date)) return {code:"occupied"};
    let copied = slots;
    for (const slot of source) {
      const next = transfer(copied, slot, {date,meal:slot.meal}, "copy");
      if (next.code !== "ok") return next;
      copied = next.slots;
    }
    return {code:"ok",slots:copied};
  }
  root.SytoMealPlan = { slotId, validPlan, ingredientSnapshot, shoppingList, shoppingChecklist, shoppingText, ingredientTerms, toggleIngredient, filterRecipeMatches, recipeMatches, kitchenNutrition, kitchenRemaining, kitchenMatches, sameSlot, transfer, copyDay };
})(globalThis);
