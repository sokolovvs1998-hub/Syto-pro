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
  // Original preparation suggestions for exact reference starters. Times assume listed
  // cooked ingredients are already prepared; they are estimates, not total cooking times.
  const kitchenGuides=new Map([
 [
  "Овсянка с бананом и миндалём",
  [
   10,
   [
    "Разогрейте готовую овсяную кашу, при необходимости добавьте немного воды.",
    "Нарежьте банан и выложите на кашу.",
    "Посыпьте рубленым миндалём."
   ]
  ]
 ],
 [
  "Рис с курицей и морковью",
  [
   15,
   [
    "Подготовьте отварной рис, полностью приготовленную курицу и готовую морковь.",
    "Нарежьте курицу и морковь, соедините с рисом.",
    "Разогрейте смесь до горячего состояния."
   ]
  ]
 ],
 [
  "Киноа с нутом и брокколи",
  [
   15,
   [
    "Используйте готовую киноа, полностью сваренный нут и приготовленную брокколи.",
    "Разделите брокколи на небольшие соцветия.",
    "Соедините ингредиенты и прогрейте по желанию."
   ]
  ]
 ],
 [
  "Греческий йогурт с черникой",
  [
   5,
   [
    "Промойте чернику и обсушите её.",
    "Выложите йогурт в миску.",
    "Добавьте ягоды и перемешайте."
   ]
  ]
 ],
 [
  "Гречка с шампиньонами и луком",
  [
   20,
   [
    "Нарежьте лук и шампиньоны.",
    "Приготовьте их на указанном масле до мягкости и испарения лишней влаги.",
    "Добавьте готовую гречку и прогрейте."
   ]
  ]
 ],
 [
  "Гречка с яйцом и укропом",
  [
   10,
   [
    "Разогрейте готовую гречку.",
    "Очистите и нарежьте заранее сваренное вкрутую яйцо.",
    "Соедините с гречкой и посыпьте укропом."
   ]
  ]
 ],
 [
  "Пшённая каша с молоком",
  [
   10,
   [
    "Соедините готовое пшено с молоком в небольшой кастрюле.",
    "Прогрейте на слабом огне, помешивая, до нужной консистенции.",
    "Подавайте тёплой."
   ]
  ]
 ],
 [
  "Овсянка со смородиной",
  [
   10,
   [
    "Разогрейте готовую овсянку с молоком.",
    "Промойте свежую смородину; замороженную подготовьте по упаковке.",
    "Добавьте ягоды к каше."
   ]
  ]
 ],
 [
  "Рисовая каша с молоком",
  [
   10,
   [
    "Выложите готовый рис в кастрюлю и добавьте молоко.",
    "Прогрейте на слабом огне, помешивая.",
    "Доведите до желаемой густоты."
   ]
  ]
 ],
 [
  "Творог с черносливом",
  [
   10,
   [
    "Промойте чернослив, удалите косточки; при необходимости размягчите в тёплой воде.",
    "Нарежьте сухофрукты.",
    "Смешайте с творогом."
   ]
  ]
 ],
 [
  "Зернёный творог с укропом и огурцом",
  [
   10,
   [
    "Вымойте огурец и укроп.",
    "Нарежьте огурец и мелко порубите укроп.",
    "Соедините с творогом."
   ]
  ]
 ],
 [
  "Творог со смородиной",
  [
   5,
   [
    "Подготовьте смородину: свежую промойте, замороженную обработайте по упаковке.",
    "Выложите творог в миску.",
    "Добавьте смородину."
   ]
  ]
 ],
 [
  "Творог с мёдом и орехом",
  [
   5,
   [
    "Измельчите орехи.",
    "Выложите творог и добавьте мёд.",
    "Посыпьте орехами."
   ]
  ]
 ],
 [
  "Кефир с бананом",
  [
   5,
   [
    "Очистите банан и нарежьте кусочками.",
    "Соедините с кефиром.",
    "Взбейте блендером до однородности."
   ]
  ]
 ],
 [
  "Кефир с огурцом и укропом",
  [
   10,
   [
    "Вымойте огурец и укроп.",
    "Мелко нарежьте огурец и зелень.",
    "Смешайте с кефиром или взбейте блендером."
   ]
  ]
 ],
 [
  "Омлет с помидорами",
  [
   15,
   [
    "Нарежьте помидоры и слегка прогрейте их на указанном масле.",
    "Взбейте яйца с молоком.",
    "Влейте смесь и готовьте до полного схватывания яиц."
   ]
  ]
 ],
 [
  "Омлет с шампиньонами",
  [
   20,
   [
    "Нарежьте шампиньоны и приготовьте на масле до мягкости.",
    "Взбейте яйца и влейте на сковороду.",
    "Готовьте на умеренном огне до полного схватывания."
   ]
  ]
 ],
 [
  "Яичница с помидорами и луком",
  [
   15,
   [
    "Нарежьте лук и помидоры.",
    "Прогрейте овощи на указанном масле до мягкости.",
    "Добавьте яйца и готовьте до полного схватывания белка и желтка."
   ]
  ]
 ],
 [
  "Салат из капусты и моркови",
  [
   10,
   [
    "Вымойте овощи, очистите морковь.",
    "Тонко нашинкуйте капусту и натрите морковь.",
    "Перемешайте с указанным маслом."
   ]
  ]
 ],
 [
  "Салат из свёклы с чесноком",
  [
   10,
   [
    "Очистите заранее приготовленную свёклу.",
    "Натрите свёклу и измельчите чеснок.",
    "Перемешайте с указанным маслом."
   ]
  ]
 ],
 [
  "Салат из огурцов и помидоров",
  [
   10,
   [
    "Вымойте огурцы, помидоры и укроп.",
    "Нарежьте овощи и зелень.",
    "Смешайте и заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Винегрет без фасоли — домашняя заготовка",
  [
   15,
   [
    "Подготовьте заранее сваренные свёклу, картофель и морковь; остудите.",
    "Нарежьте овощи и солёный огурец кубиками, добавьте квашеную капусту.",
    "Заправьте указанным маслом и перемешайте."
   ]
  ]
 ],
 [
  "Салат с курицей и горошком",
  [
   15,
   [
    "Используйте полностью приготовленную охлаждённую курицу и готовый горошек.",
    "Нарежьте курицу и огурец, соедините с горошком.",
    "Заправьте йогуртом."
   ]
  ]
 ],
 [
  "Оливье с курицей и йогуртом — вариант",
  [
   20,
   [
    "Подготовьте заранее сваренные картофель, морковь, яйца и полностью приготовленную курицу; остудите.",
    "Нарежьте ингредиенты кубиками, добавьте горошек и солёный огурец.",
    "Заправьте йогуртом."
   ]
  ]
 ],
 [
  "Ржаной бутерброд с яйцом",
  [
   10,
   [
    "Очистите заранее сваренное вкрутую яйцо и нарежьте.",
    "Вымойте и нарежьте огурец.",
    "Выложите яйцо и огурец на ржаной хлеб."
   ]
  ]
 ],
 [
  "Салат из варёной свёклы и феты",
  [
   10,
   [
    "Нарежьте заранее сваренную свёклу и фету.",
    "Измельчите орехи.",
    "Соедините ингредиенты и заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Пхали из свёклы с орехами — вариант",
  [
   15,
   [
    "Натрите заранее приготовленную охлаждённую свёклу.",
    "Измельчите орехи, чеснок и зелень.",
    "Смешайте до плотной массы и сформируйте порции."
   ]
  ]
 ],
 [
  "Кефир с черносливом",
  [
   10,
   [
    "Промойте чернослив, удалите косточки и при необходимости размягчите.",
    "Соедините с кефиром.",
    "Взбейте блендером."
   ]
  ]
 ]
]);
  for(const [name,entry] of [
 [
  "Гречка с курицей и огурцом",
  [
   10,
   [
    "Разогрейте готовую гречку и полностью приготовленную курицу.",
    "Вымойте и нарежьте свежий огурец.",
    "Выложите курицу на гречку, огурец подайте отдельно."
   ]
  ]
 ],
 [
  "Гречка с яйцом и помидорами",
  [
   10,
   [
    "Разогрейте готовую гречку.",
    "Очистите заранее сваренные вкрутую яйца и разрежьте на части.",
    "Нарежьте помидоры и подайте вместе с гречкой и яйцами."
   ]
  ]
 ],
 [
  "Перловка с яйцом и зеленью",
  [
   10,
   [
    "Разогрейте готовую перловку с указанным маслом.",
    "Нарежьте сваренные вкрутую яйца.",
    "Смешайте с перловкой и измельчённым укропом."
   ]
  ]
 ],
 [
  "Рис с треской и морковью",
  [
   15,
   [
    "Подготовьте готовый рис и полностью приготовленную треску без костей.",
    "Нарежьте готовую морковь и прогрейте вместе с рисом.",
    "Добавьте рыбу и подайте горячей."
   ]
  ]
 ],
 [
  "Рис с курицей и зелёным горошком",
  [
   15,
   [
    "Разогрейте готовый рис и нарезанную полностью приготовленную курицу.",
    "Подготовьте горошек согласно состоянию продукта и упаковке.",
    "Соедините и прогрейте блюдо."
   ]
  ]
 ],
 [
  "Картофель с индейкой и тушёной морковью",
  [
   30,
   [
    "Приготовьте индейку на указанном масле, полностью прожарив до внутренней температуры 74 °C.",
    "Добавьте готовую морковь и прогрейте.",
    "Подайте с заранее отваренным картофелем."
   ]
  ]
 ],
 [
  "Булгур с белой фасолью и помидорами",
  [
   15,
   [
    "Подготовьте готовый булгур и полностью сваренную фасоль.",
    "Нарежьте томаты и прогрейте на указанном масле.",
    "Соедините ингредиенты и прогрейте."
   ]
  ]
 ],
 [
  "Овсянка с яблоком и грецким орехом",
  [
   10,
   [
    "Разогрейте готовую овсянку.",
    "Нарежьте вымытое яблоко и измельчите орехи.",
    "Добавьте яблоко и орехи к каше."
   ]
  ]
 ],
 [
  "Овсянка с черносливом и молоком",
  [
   10,
   [
    "Промойте чернослив, удалите косточки и нарежьте.",
    "Прогрейте готовую овсянку с молоком.",
    "Добавьте чернослив и перемешайте."
   ]
  ]
 ],
 [
  "Рисовая каша с бананом",
  [
   10,
   [
    "Соедините готовый рис с молоком и прогрейте.",
    "Очистите банан и разомните половину.",
    "Добавьте банан в кашу, оставшиеся кусочки выложите сверху."
   ]
  ]
 ],
 [
  "Пшённая каша с черносливом",
  [
   10,
   [
    "Прогрейте готовое пшено с молоком.",
    "Промойте чернослив и удалите косточки.",
    "Нарежьте чернослив и добавьте к каше."
   ]
  ]
 ],
 [
  "Творог с бананом и миндалём",
  [
   5,
   [
    "Очистите и нарежьте банан.",
    "Выложите творог в миску.",
    "Добавьте банан и измельчённый миндаль."
   ]
  ]
 ],
 [
  "Творог с яблоком и мёдом",
  [
   5,
   [
    "Вымойте яблоко и удалите сердцевину.",
    "Нарежьте яблоко мелкими кусочками.",
    "Соедините с творогом и мёдом."
   ]
  ]
 ],
 [
  "Творог с черникой и грецким орехом",
  [
   5,
   [
    "Промойте свежую чернику или подготовьте замороженную по упаковке.",
    "Измельчите грецкий орех.",
    "Добавьте ягоды и орех к творогу."
   ]
  ]
 ],
 [
  "Йогурт с бананом и черносливом",
  [
   10,
   [
    "Промойте чернослив, удалите косточки и нарежьте.",
    "Нарежьте очищенный банан.",
    "Смешайте фрукты с йогуртом."
   ]
  ]
 ],
 [
  "Кефир с яблоком",
  [
   5,
   [
    "Вымойте яблоко, удалите сердцевину.",
    "Нарежьте яблоко и добавьте кефир.",
    "Измельчите блендером."
   ]
  ]
 ],
 [
  "Кефир с малиной и бананом",
  [
   5,
   [
    "Подготовьте малину согласно состоянию ягод.",
    "Очистите и нарежьте банан.",
    "Взбейте фрукты и ягоды с кефиром."
   ]
  ]
 ],
 [
  "Молочный коктейль с бананом и черникой",
  [
   5,
   [
    "Очистите банан и подготовьте чернику.",
    "Соедините с молоком.",
    "Взбейте до однородности."
   ]
  ]
 ],
 [
  "Ржаной бутерброд с курицей и помидором",
  [
   5,
   [
    "Нарежьте полностью приготовленную курицу и вымытый помидор.",
    "При желании подсушите ржаной хлеб.",
    "Выложите курицу и помидор на хлеб."
   ]
  ]
 ],
 [
  "Ржаной бутерброд с творогом и редисом",
  [
   5,
   [
    "Вымойте редис и нарежьте тонкими кружками.",
    "Распределите творог по хлебу.",
    "Добавьте редис."
   ]
  ]
 ],
 [
  "Ржаной бутерброд с фетой и огурцом",
  [
   5,
   [
    "Вымойте и нарежьте огурец.",
    "Разомните фету и распределите по хлебу.",
    "Добавьте ломтики огурца."
   ]
  ]
 ],
 [
  "Салат из свёклы с яблоком",
  [
   10,
   [
    "Очистите заранее приготовленную свёклу и натрите.",
    "Вымойте яблоко, удалите сердцевину и нарежьте.",
    "Смешайте и заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Салат из капусты с яблоком и морковью",
  [
   10,
   [
    "Тонко нашинкуйте вымытую капусту.",
    "Натрите морковь и нарежьте яблоко.",
    "Перемешайте с указанным маслом."
   ]
  ]
 ],
 [
  "Салат из огурца с зелёным горошком и яйцом",
  [
   10,
   [
    "Нарежьте вымытый огурец и заранее сваренные яйца.",
    "Добавьте готовый горошек.",
    "Заправьте йогуртом."
   ]
  ]
 ],
 [
  "Салат из нута со свёклой и фетой",
  [
   10,
   [
    "Нарежьте заранее приготовленную свёклу и фету.",
    "Добавьте полностью сваренный нут.",
    "Заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Салат из белой фасоли с морковью и огурцом",
  [
   10,
   [
    "Промойте и нарежьте огурец, натрите морковь.",
    "Добавьте полностью приготовленную белую фасоль.",
    "Перемешайте с указанным маслом."
   ]
  ]
 ],
 [
  "Картофельный салат с зелёным горошком",
  [
   10,
   [
    "Нарежьте заранее отваренный и охлаждённый картофель.",
    "Добавьте готовый горошек и мелко нарезанный лук.",
    "Заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Салат из курицы с яблоком и огурцом",
  [
   10,
   [
    "Нарежьте полностью приготовленную охлаждённую курицу.",
    "Вымойте и нарежьте яблоко и огурец.",
    "Смешайте с йогуртом."
   ]
  ]
 ],
 [
  "Салат из красной фасоли с помидорами и фетой",
  [
   10,
   [
    "Подготовьте полностью сваренную красную фасоль.",
    "Нарежьте вымытые помидоры и фету.",
    "Соедините и заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Свёкла с творогом и укропом",
  [
   10,
   [
    "Натрите заранее приготовленную свёклу.",
    "Вымойте и измельчите укроп.",
    "Соедините свёклу с творогом и укропом."
   ]
  ]
 ],
 [
  "Гречка с тушёной курицей",
  [
   15,
   [
    "Подготовьте готовую гречку, полностью приготовленную курицу и морковь.",
    "Нарежьте курицу и морковь.",
    "Прогрейте всё вместе с указанным маслом."
   ]
  ]
 ],
 [
  "Перловка с грибами",
  [
   20,
   [
    "Нарежьте шампиньоны и лук.",
    "Приготовьте их на масле до мягкости.",
    "Добавьте готовую перловку и прогрейте."
   ]
  ]
 ],
 [
  "Пшённая каша с яблоком",
  [
   10,
   [
    "Разогрейте готовую пшённую кашу.",
    "Нарежьте вымытое яблоко без сердцевины.",
    "Добавьте яблоко и мёд в тёплую кашу."
   ]
  ]
 ],
 [
  "Овсянка с вишней и орехом",
  [
   10,
   [
    "Разогрейте готовую овсянку.",
    "Удалите косточки из вишни и подготовьте ягоды согласно упаковке.",
    "Добавьте вишню и рубленые орехи."
   ]
  ]
 ],
 [
  "Рисовая каша с черносливом",
  [
   10,
   [
    "Прогрейте готовый рис с молоком.",
    "Промойте чернослив и удалите косточки.",
    "Нарежьте чернослив и добавьте к каше."
   ]
  ]
 ],
 [
  "Кефир с черникой",
  [
   5,
   [
    "Подготовьте чернику согласно состоянию продукта.",
    "Соедините ягоды с кефиром.",
    "Взбейте блендером."
   ]
  ]
 ],
 [
  "Свёкла с черносливом и орехами",
  [
   10,
   [
    "Натрите заранее приготовленную свёклу.",
    "Нарежьте промытый чернослив без косточек и измельчите орехи.",
    "Смешайте ингредиенты."
   ]
  ]
 ],
 [
  "Салат из редьки дайкон и моркови",
  [
   10,
   [
    "Вымойте и очистите дайкон и морковь.",
    "Натрите овощи.",
    "Перемешайте с указанным маслом."
   ]
  ]
 ],
 [
  "Салат из квашеной капусты с луком",
  [
   5,
   [
    "При необходимости отожмите лишний рассол.",
    "Тонко нарежьте лук.",
    "Смешайте с капустой и указанным маслом."
   ]
  ]
 ],
 [
  "Винегрет с фасолью — домашняя заготовка",
  [
   15,
   [
    "Нарежьте заранее приготовленные и охлаждённые свёклу, картофель и морковь.",
    "Добавьте солёный огурец и полностью сваренную фасоль.",
    "Заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Картофельный салат с яйцом",
  [
   10,
   [
    "Нарежьте заранее отваренные картофель и яйца.",
    "Вымойте и нарежьте огурец и укроп.",
    "Соедините и заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Салат с белой фасолью",
  [
   10,
   [
    "Вымойте и нарежьте помидоры и огурцы.",
    "Измельчите лук и добавьте полностью сваренную фасоль.",
    "Заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Салат с нутом и помидорами",
  [
   10,
   [
    "Подготовьте полностью приготовленный нут.",
    "Нарежьте помидоры и лук.",
    "Смешайте и заправьте указанным маслом."
   ]
  ]
 ],
 [
  "Сельдь с картофелем и луком",
  [
   10,
   [
    "Подготовьте сельдь, пригодную для употребления без приготовления; удалите кости.",
    "Нарежьте заранее отваренный картофель и лук.",
    "Подайте вместе."
   ]
  ]
 ],
 [
  "Ржаной бутерброд с творогом и укропом",
  [
   5,
   [
    "Вымойте и мелко нарежьте укроп.",
    "Смешайте с творогом.",
    "Распределите смесь по ржаному хлебу."
   ]
  ]
 ],
 [
  "Фруктовый салат с йогуртом",
  [
   10,
   [
    "Вымойте яблоко и грушу, удалите сердцевины.",
    "Очистите банан и нарежьте фрукты.",
    "Смешайте с йогуртом."
   ]
  ]
 ],
 [
  "Ягодный йогурт со смородиной и малиной",
  [
   5,
   [
    "Промойте свежие ягоды или подготовьте замороженные по упаковке.",
    "Выложите йогурт в миску.",
    "Добавьте смородину и малину."
   ]
  ]
 ],
 [
  "Салат из моркови с яблоком и мёдом",
  [
   10,
   [
    "Вымойте и очистите морковь.",
    "Натрите морковь и яблоко без сердцевины.",
    "Перемешайте с мёдом."
   ]
  ]
 ],
 [
  "Салат из капусты с огурцом и укропом",
  [
   10,
   [
    "Вымойте овощи и зелень.",
    "Нашинкуйте капусту, нарежьте огурец и укроп.",
    "Перемешайте с указанным маслом."
   ]
  ]
 ],
 [
  "Салат из картофеля с солёным огурцом и луком",
  [
   10,
   [
    "Нарежьте заранее отваренный картофель.",
    "Нарежьте солёный огурец и лук.",
    "Смешайте с указанным маслом."
   ]
  ]
 ]
])kitchenGuides.set(name,entry);
  function kitchenGuide(name){
    const entry=kitchenGuides.get(name);
    return entry?{minutes:entry[0],steps:[...entry[1]]}:null;
  }
  function kitchenMatches(recipes,text,options={}){
    const {maxEnergy=null,minProtein=null,maxMinutes=null,sort="match",mode="all"}=options;
    const terms=ingredientTerms(text);
    const energy=Number.isFinite(maxEnergy)&&maxEnergy>0?maxEnergy:null;
    const protein=Number.isFinite(minProtein)&&minProtein>0?minProtein:null;
    const minutes=Number.isFinite(maxMinutes)&&maxMinutes>0?maxMinutes:null;
    if(!terms.length&&energy===null&&protein===null&&minutes===null)return [];
    const candidates=terms.length?recipeMatches(recipes,text):recipes.filter(r=>r.ingredients?.length).map(r=>({...r,found:[],missing:[]}));
    const filtered=filterRecipeMatches(candidates,terms.length?mode:"all").filter(r=>
      (energy===null||(Number.isFinite(r.nutrition?.k)&&r.nutrition.k<=energy))&&
      (protein===null||(Number.isFinite(r.nutrition?.p)&&r.nutrition.p>=protein))&&
      (minutes===null||(Number.isFinite(r.guide?.minutes)&&r.guide.minutes<=minutes)));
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
  root.SytoMealPlan = { slotId, validPlan, ingredientSnapshot, shoppingList, shoppingChecklist, shoppingText, ingredientTerms, toggleIngredient, filterRecipeMatches, recipeMatches, kitchenNutrition, kitchenRemaining, kitchenGuide, kitchenMatches, sameSlot, transfer, copyDay };
})(globalThis);
