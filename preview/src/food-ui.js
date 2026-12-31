"use strict";

const Food = window.SytoFoodDetail;
const Search = window.SytoSearch;
let searchState;
const cachedFoodCatalog = Search.catalogCache(product => category23(product));

function foodSearchState() {
  const archive = SytoArchive.current(), packs=SytoFoodPacks.current(), brands=SytoBrands.current(), usda=SytoBrands.usda(), international=SytoBrands.extra();
  const asOf=today();
  if (searchState?.state === S && searchState.archive === archive && searchState.packs===packs && searchState.brands===brands && searchState.usda===usda && searchState.international===international && searchState.asOf===asOf)
    return searchState;
  const catalog = cachedFoodCatalog(S.custom, FOODS, archive, packs, brands, usda, international);
  const recent = Search.recentEntries(S.food,asOf);
  searchState = {
    state: S,
    archive,
    packs,
    brands,
    usda,
    international,
    asOf,
    catalog,
    recent,
    frequency: C.frequent(S.food),
    favorite: new Set(S.favorites),
    regionalPriority:true,
  };
  return searchState;
}
function findFoods(query, options = {}) {
  const { catalog, ...context } = foodSearchState();
  return Search.search(catalog, query, { ...context, ...options });
}
// Local category glyphs from the approved concept; they do not represent actual product photos.
const adaptiveFoodGlyphs={
 dairy:'<path d="M9 3h6v3l2 3v12H7V9l2-3V3ZM7 13h10"/>',
 groats:'<path d="M12 21V5m0 4c0-3 2-5 4-6 0 3-1 5-4 6Zm0 4c0-3-2-5-4-6 0 3 1 5 4 6Zm0 4c0-3 2-5 4-6 0 3-1 5-4 6Z"/>',
 meat:'<path d="M6 15c-2-4 1-9 6-9s8 4 6 9c-1 3-4 4-6 4s-5-1-6-4ZM10 12c1-1 3-1 4 0"/>',
 fish:'<path d="M3 12c3-4 7-5 10-5s6 2 8 5c-2 3-5 5-8 5s-7-1-10-5Zm18 0 1-3v6Z"/><circle cx="8" cy="11" r="1"/>',
 veg:'<path d="M5 19C5 11 10 5 19 5c0 8-5 14-14 14Zm0 0c3-5 7-9 11-11"/>',
 fruit:'<circle cx="12" cy="14" r="7"/><path d="M12 7V4m0 1c2-2 4-2 5-1-1 2-3 3-5 2Z"/>',
 bread:'<path d="M4 11c0-3 3-5 8-5s8 2 8 5c0 1-1 2-2 2v6H6v-6c-1 0-2-1-2-2Zm5 2v3m4-3v3"/>',
 drinks:'<path d="M6 5h12l-1.5 14a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2L6 5Zm.7 6h10.6"/>',
 sport:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm1 5-4 5h3l-1 4 4-5h-3Z"/>',
 dishes:'<path d="M3 13h18c-1 5-4 7-9 7s-8-2-9-7ZM8 9c-3-3 3-4 0-7m5 7c-3-3 3-4 0-7"/>',
 nuts:'<path d="M12 4c5 0 8 4 8 8s-3 8-8 8-8-4-8-8 3-8 8-8Zm0 0c-3 4-3 12 0 16"/>',
 beans:'<path d="M17 5c5 4 1 12-5 14-6 2-10-4-7-8 2-3 5 1 7-1s1-8 5-5Z"/>',
 other:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 12h6m-3-3v6"/>'
};
function adaptiveFoodGlyph(food){
 const cat=category23(food);
 const key=Object.hasOwn(adaptiveFoodGlyphs,cat)?cat:"other";
 return '<span class="adaptive-food-glyph" data-category="'+key+'" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+adaptiveFoodGlyphs[key]+'</svg></span>';
}

function foodSearchResults(query, options = {}) {
  const { catalog, ...context } = foodSearchState();
  return Search.searchDetailed(catalog, query, { ...context, ...options });
}

// Both diary/meal planning and recipe composition use this shared regional path.
async function regionalFoodResults(query, options = {}, local = foodSearchResults(query, options)) {
  if (!globalThis.SytoRegional) return local;
  try {
    const {catalog, ...context} = foodSearchState();
    const regional = await SytoRegional.search(query, {...context, ...options});
    const ids = new Set(local.items.map(p => p.id));
    const extra = regional.items.filter(p => !ids.has(p.id) && !catalog.byId.has(p.id));
    if (!extra.length) return regional.truncated ? {...local,regionalLimited:true} : local;
    // Reuse established ranking, unit/percentage rules and custom-food precedence.
    const candidates = Search.index([...local.items, ...extra], p => category23(p));
    return {...Search.searchDetailed(candidates, query, {...context, ...options}),regionalLimited:regional.truncated};
  } catch {
    return {...local, regionalUnavailable:true};
  }
}
let foodSearchGeneration=0, recipeSearchGeneration=0;
const latestDiaryRegional=Search.latestRequest(),latestRecipeRegional=Search.latestRequest();
const regionalDelay=query=>/^\d{8,14}$/.test(String(query).trim())?0:100;


let repeatMealState,mealReplacementUndo=null;
function repeatedMealSummary(items){
  const names=items.slice(0,3).map(x=>x.product.name).join(", ");
  const energy=E.sum(items).k;
  return names+(items.length>3?" и ещё "+(items.length-3):"")+" · "+items.length+" поз. · "+fmt(energy)+" ккал";
}
function replaceMealCart(items,meal){
  const form=$("#batchForm");if(!form)return;
  const before={items:structuredClone(cart),meal:form.elements.meal.value};
  cart=structuredClone(items.map(storedFoodItem));
  form.elements.meal.value=meal;
  mealReplacementUndo={form,before,after:JSON.stringify(cart),meal};
  renderCart();
  rememberScanDraft();
}
function currentMealUndo(){
  const u=mealReplacementUndo,form=$("#batchForm");
  return u&&form&&u.form===form&&u.meal===form.elements.meal.value&&u.after===JSON.stringify(cart)?u:null;
}
function undoMealReplacement(){
  const u=currentMealUndo();if(!u)return;
  cart=u.before.items;u.form.elements.meal.value=u.before.meal;
  mealReplacementUndo=null;renderCart();if(!cart.length&&!editedMeal)diaryStage("search");rememberScanDraft();
}

// Share the same historical cutoff between the diary shortcuts and meal editor.
function previousMealDates(entries,date,now,mealNames){
  const meals=new Map(mealNames.map(meal=>[meal,""]));
  for(const item of entries){
    if(meals.has(item.meal)&&item.date<=now&&item.date<date&&item.date>meals.get(item.meal))meals.set(item.meal,item.date);
  }
  return meals;
}
function recentMealDates() {
  const now=today();
  if (repeatMealState?.state === S && repeatMealState.date === cartDay && repeatMealState.now===now) return repeatMealState.meals;
  const meals=previousMealDates(S.food,cartDay,now,MEALS);
  repeatMealState = {state:S,date:cartDay,now,meals};
  return meals;
}
function recurringMeal(meal) {
  const latest=recentMealDates().get(meal);
  if(!repeatMealState.combinations)repeatMealState.combinations=new Map();
  const combinations=repeatMealState.combinations;
  if(combinations.has(meal))return combinations.get(meal);
  const groups=new Map();
  let latestCombination;
  for(const date of dates22(56,shift(cartDay,-1))){
    if(date>today())continue;
    const entries=dayFood(date).filter(item=>item.meal===meal);
    const keys=[...new Set(entries.map(({product})=>product.id||C.normalize(product.name)))].sort();
    if(keys.length<2)continue;
    const key=JSON.stringify(keys);
    if(date===latest)latestCombination=key;
    const item=groups.get(key)||{days:0};
    groups.set(key,{days:item.days+1,date});
  }
  const match=[...groups].filter(([key,item])=>key!==latestCombination&&item.days>=2)
    .map(([,item])=>item).sort((a,b)=>b.days-a.days||b.date.localeCompare(a.date))[0]||null;
  combinations.set(meal,match);
  return match;
}
function updateMealShortcut() {
  const shortcut = $("#repeatMealShortcut");
  if (!shortcut) return;
  const meal = $("#batchForm").elements.meal.value;
  const date = recentMealDates().get(meal);
  shortcut.hidden = !date;
  if (date) {
    const items=dayFood(date).filter(item=>item.meal===meal);
    shortcut.querySelector("small").textContent=dateLabel(date)+" · "+repeatedMealSummary(items);
  }
  const recurring=$("#recurringMealShortcut");
  const combination=date ? recurringMeal(meal) : null;
  recurring.hidden=!combination;
  const repeatPanel=$("#everydayRepeat");
  if(repeatPanel) repeatPanel.hidden=!date&&!combination;
  if(combination)recurring.querySelector("small").textContent="Дней: "+combination.days+" · "+dateLabel(combination.date)+" · "+repeatedMealSummary(dayFood(combination.date).filter(item=>item.meal===meal));
}

function updateMealVisualReference() {
  const panel = $("#mealVisualReference");
  if (!panel) return;
  const meal = $("#batchForm").elements.meal.value;
  const photo = S.foodPhotos?.find(item => item.date === cartDay && item.meal === meal);
  const image = panel.querySelector("img");
  panel.hidden = !photo;
  if (photo && image.getAttribute("src") === photo.image) return;
  panel.open = false;
  if (photo) image.src = photo.image;
  else image.removeAttribute("src");
}

function findFood(id) {
  return foodSearchState().catalog.byId.get(id) || globalThis.SytoRegional?.cached(id);
}

function amountLabel(record) {
  const { product, grams, quantity } = record;
  const base = `${num(grams, 3)} ${Food.labels[Food.baseUnit(product)]}`;
  if (!quantity || quantity.unit === Food.baseUnit(product)) return base;
  const option = Food.units(product).find((unit) => unit.id === quantity.unit);
  return option
    ? `${num(quantity.value, 3)} × ${option.label.toLowerCase()} (${base})`
    : base;
}

// Suggestions are evidence from saved diary portions, never inferred weights.
let portionHistorySnapshot,portionHistoryIndex=new Map();
function historicalPortions(state,product,date,now){
  if(portionHistorySnapshot!==state){
    portionHistorySnapshot=state;portionHistoryIndex=new Map();
    for(const [order,item] of state.food.entries()){
      if(!item.product?.id||!Number.isFinite(item.grams)||item.grams<1||item.grams>5000)continue;
      const key=JSON.stringify([item.product.id,Food.baseUnit(item.product)]);
      if(!portionHistoryIndex.has(key))portionHistoryIndex.set(key,[]);
      portionHistoryIndex.get(key).push({date:item.date,grams:item.grams,order});
    }
    for(const list of portionHistoryIndex.values())list.sort((a,b)=>b.date.localeCompare(a.date)||b.order-a.order);
  }
  if(!product?.id)return [];
  const key=JSON.stringify([product.id,Food.baseUnit(product)]),seen=new Set(),result=[];
  for(const item of portionHistoryIndex.get(key)||[]){
    if(item.date>=date||item.date>now||seen.has(item.grams))continue;
    seen.add(item.grams);result.push(item.grams);
    if(result.length===3)break;
  }
  return result;
}
// Rank only actually recorded foods by distinct days, not number of diary rows.
function habitualMealFoods(entries,meal,date,now){
  const start=shift(date,-28),groups=new Map();
  for(const [index,row] of entries.entries()){
    if(row.meal!==meal||row.date<start||row.date>=date||row.date>now||!row.product?.id||!finite(row.grams,1,5000))continue;
    const key=JSON.stringify([row.product.id,Food.baseUnit(row.product)]);
    let group=groups.get(key);
    if(!group){group={days:new Set(),row,index};groups.set(key,group);}
    group.days.add(row.date);
    if(row.date>group.row.date||(row.date===group.row.date&&index>group.index)){group.row=row;group.index=index;}
  }
  return [...groups.values()].filter(g=>g.days.size>=2)
    .sort((a,b)=>b.days.size-a.days.size||b.row.date.localeCompare(a.row.date)||b.index-a.index)
    .slice(0,3).map(g=>({days:g.days.size,entry:g.row}));
}
let habitualMealCache;
function currentHabitualFoods(){
  const meal=$("#batchForm")?.elements.meal.value,now=today();
  if(!meal||cartPlan||cartDay>now||foodMode!=="all"||foodCategory23!=="all"||$("#foodSearch")?.value.trim())return [];
  if(habitualMealCache?.state!==S||habitualMealCache.meal!==meal||habitualMealCache.date!==cartDay||habitualMealCache.now!==now){
    habitualMealCache={state:S,meal,date:cartDay,now,rows:habitualMealFoods(S.food,meal,cartDay,now)};
  }
  return habitualMealCache.rows;
}
function updateHabitualFoods(){
  const host=$("#habitualMealFoods");if(!host)return;
  const rows=currentHabitualFoods();
  host.hidden=!rows.length;
  const selected=row=>cart.some(item=>item.product.id===row.product.id&&Food.baseUnit(item.product)===Food.baseUnit(row.product));
  const html=rows.length?'<h3>Вы часто едите</h3>'+rows.map(({entry,days},i)=>'<button type="button" class="foodchoice family-habitual-food" data-action="habitual-food-add" data-index="'+i+'" '+(selected(entry)?"disabled":"")+'><span><b>'+esc(entry.product.name)+'</b><small class="muted">'+esc(amountLabel(entry))+' · '+days+' дн. за 4 недели</small></span><span>'+ (selected(entry)?"✓":"+")+'</span></button>').join(""):"";
  if(host.habitualMarkup!==html){host.habitualMarkup=html;host.innerHTML=html;}
}
document.addEventListener("click",event=>{
  const button=event.target.closest('[data-action="habitual-food-add"]');if(!button||button.disabled)return;
  const row=currentHabitualFoods()[Number(button.dataset.index)]?.entry;
  if(!row||cart.some(item=>item.product.id===row.product.id&&Food.baseUnit(item.product)===Food.baseUnit(row.product)))return;
  cart.push(structuredClone(storedFoodItem(row)));
  renderCart();rememberScanDraft();
});
function portionSuggestionButtons(row,index){
  const values=historicalPortions(S,row.product,cartDay,today()),base=Food.labels[Food.baseUnit(row.product)];
  if(!values.length)return "";
  return `<div class="atelier-portion-history"><small>Ранее записывали</small><div class="atelier-portion-presets" role="group" aria-label="Предыдущие порции: ${esc(row.product.name)}">${values.map(n=>`<button class="btn secondary" type="button" data-history-portion="${n}" data-cart-index="${index}">${num(n,3)} ${base}</button>`).join("")}</div></div>`;
}
function quantityControls(row, field, index = 0) {
  const { product, grams, quantity } = row;
  const available = Food.units(product);
  const base = Food.baseUnit(product);
  const selected = quantity?.unit || base;
  return `<div class="food-quantity" data-measure-field="${field}" data-index="${index}">
      <input type="number" step="any" min="0.0002" max="5000" required inputmode="decimal"
        data-${field}="${index}" aria-label="Количество ${esc(product.name)}" value="${quantity?.value ?? grams}">
      ${
        available.length > 1
          ? `<select aria-label="Единица для ${esc(product.name)}" data-measure-unit>
        ${available.map(({ id, label, factor }) => `<option value="${id}" ${id === selected ? "selected" : ""}>${esc(label)}${factor === 1 ? "" : ` (${num(factor, 2)} ${Food.labels[base]})`}</option>`).join("")}</select>`
          : `<span class="muted">${Food.labels[base]}</span>`
      }
    </div>${field==="single"?`<div class="atelier-portion-presets" role="group" aria-label="Быстрый размер порции">${[50,100,150,200].map(n=>`<button class="btn secondary" type="button" data-atelier-portion="${n}">${n} ${Food.labels[base]}</button>`).join("")}</div>`:""}`;
}

function mealDraftFoodItem(product,date,useHistory=true){
  const item=newFoodItem(product);
  const previous=useHistory?historicalPortions(S,product,date,today())[0]:undefined;
  if(Number.isFinite(previous)&&previous>=1&&previous<=5000)item.grams=previous;
  return item;
}
function mealDraftOverview(rows){
  if(!rows.length)return "";
  return rows.slice(0,2).map(row=>row.product.name+" · "+(finite(row.grams,1,5000)?amountLabel(row):"уточните количество")).join("; ")+(rows.length>2?" · ещё "+(rows.length-2):"");
}
function newFoodItem(product) {
  const grams = Math.max(
    1,
    Math.min(5000, Math.round((product.portion || 100) * 1000) / 1000),
  );
  return { product: C.snapshot(product), grams };
}
function storedFoodItem({ product, grams, quantity }) {
  return { product, grams, ...(quantity ? { quantity } : {}) };
}
function readMeasure(row, editor, changedUnit) {
  const input = editor.querySelector("input");
  const unit =
    editor.querySelector("select")?.value || Food.baseUnit(row.product);
  if (changedUnit) {
    const factor = Food.units(row.product).find(
      (item) => item.id === unit,
    ).factor;
    // Preserve base amounts to 0.001 g/ml even for a 5000-unit pack.
    input.value = row.grams>0 ? String(Number((row.grams / factor).toFixed(9))) : "";
  }
  const value = Number(input.value);
  const grams = Food.baseAmount(row.product, unit, value);
  input.setCustomValidity(
    grams === null ? "Укажите порцию от 1 до 5000 г или мл." : "",
  );
  row.grams = grams ?? 0;
  row.quantity = grams === null ? undefined : { unit, value };
}
function measureEvent(event, changedUnit) {
  const editor = event.target.closest("[data-measure-field]");
  if (!editor) return;
  if (changedUnit !== event.target.matches("select")) return;
  const { measureField, index } = editor.dataset;
  if (measureField === "cart" || measureField === "quick-cart") {
    const row=cart[Number(index)];
    if(!row)return;
    readMeasure(row, editor, changedUnit);
    syncMealQuantity(Number(index), editor);
    cartTotals();
  } else if (measureField === "recipe") {
    readMeasure(recipeDraft[Number(index)], editor, changedUnit);
    recipeTotals();
  } else if (measureField === "single") {
    readMeasure(singleFood, editor, changedUnit);
    preview();
  }
}
document.addEventListener("input", (event) => measureEvent(event, false));
document.addEventListener("change", (event) => measureEvent(event, true));

function extraFields(extras, multiplier = 1, omitted = []) {
  return `<details class="food-details"><summary>Сахар, натрий, витамины и минералы</summary><div class="grid">${Object.entries(
    Food.fields,
  )
    .filter(([key]) => !omitted.includes(key))
    .map(
      ([key, [label, unit, max]]) =>
        `<label>${label}, ${unit}<input name="extra-${key}" type="number" min="0" max="${max * multiplier}" step="any" inputmode="decimal" value="${extras?.[key] ?? ""}"></label>`,
    )
    .join("")}</div></details>`;
}
function readExtraFields(data) {
  return Object.fromEntries(
    Object.keys(Food.fields)
      .filter((key) => data["extra-" + key])
      .map((key) => [key, Number(data["extra-" + key])]),
  );
}
function portionFields(product) {
  return `<details class="food-details"><summary>Вес или объём штуки, упаковки или ложки</summary>
    <p class="muted" data-portion-hint>Укажите ${product?.unit === "ml" ? "объём одной меры в миллилитрах" : "массу одной меры в граммах"}.</p>
    <div class="grid">${["piece", "pack", "serving", "tbsp", "tsp", "cup"]
      .map(
        (key) => `<label>${Food.labels[key]}
      <input name="measure-${key}" aria-label="${Food.labels[key]}, количество в базовой единице" type="number"
        min="1" max="5000" step="any" value="${product?.portions?.find((portion) => portion.id === key)?.factor ?? ""}"></label>`,
      )
      .join("")}</div></details>`;
}
document.addEventListener("change", (event) => {
  const field = event.target;
  const form = field.form;
  if (form?.id !== "productForm" || field.name !== "unit") return;
  for (const input of form.querySelectorAll('input[name^="measure-"]'))
    input.value = "";
  form.querySelector("[data-portion-hint]").textContent =
    field.value === "ml"
      ? "Укажите объём одной меры в миллилитрах. Меры сброшены при смене единицы."
      : "Укажите массу одной меры в граммах. Меры сброшены при смене единицы.";
});

function readPortions(data) {
  return ["piece", "pack", "serving", "tbsp", "tsp", "cup"]
    .filter((key) => data["measure-" + key])
    .map((key) => ({
      id: key,
      label: Food.labels[key],
      factor: Number(data["measure-" + key]),
      origin: "Этикетка или замер",
    }));
}

function nutritionDetails(date) {
  const entries = dayFood(date),
    supplements = daySupp(date);
  if (!entries.length && !supplements.length) return "";
  const coverage = Food.coverage(entries, supplements);
  const fields = {
    k: ["Калории", "ккал"],
    p: ["Белки", "г"],
    f: ["Жиры", "г"],
    c: ["Углеводы", "г"],
    fib: ["Клетчатка", "г"],
    ...Food.fields,
  };
  return `<details class="card nutrient-table"><summary>Питательные вещества и полнота данных</summary>
    <p class="muted">Если данные есть не для всех продуктов, итог включает только известные значения.</p>
    ${Object.entries(fields)
      .map(([key, [name, unit]]) => {
        const { total, known, count, complete } = coverage[key];
        const shown =
          total === null ? "Нет данных" : `${num(total, 3)} ${unit}`;
        return `<div class="entry row between"><span>${name}</span><div class="nutrient-value"><b>${shown}</b><small class="muted">${known} из ${count}${known && !complete ? " · частично" : ""}</small></div></div>`;
      })
      .join("")}</details>`;
}

// Preview features; grouped food entry is atomic over existing record format.
let cart = [],
  cartDay = null,
  cartMeal = null,
  editedMeal = null,
  editedProducts = [],
  cartPlan = null;
// A bare number may be a brand, fat percentage or barcode. Only explicit units set a mass.
function diaryQuery(raw){
  const value=raw.trim();
  const match=value.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(г|гр|мл|кг|g|ml|kg)\.?$/iu);
  if(!match)return {text:value};
  const unit=match[3].toLowerCase();
  return {text:match[1].trim(),base:/^(мл|ml)$/.test(unit)?"ml":"g",
    amount:Math.round(Number(match[2].replace(",","."))*(/^(кг|kg)$/.test(unit)?1000000:1000))/1000};
}
function diarySelection(product){
  const item=mealDraftFoodItem(product,cartDay,!cartPlan);
  const parsed=diaryQuery($("#foodSearch").value);
  if(parsed.base){
    item.grams=parsed.base===Food.baseUnit(product)&&finite(parsed.amount,1,5000)?parsed.amount:0;
    if(!item.grams)item.measureWarning=parsed.base!==Food.baseUnit(product)?"На этикетке другие единицы. Введите количество вручную.":"Проверьте количество.";
  }
  return item;
}
function diaryStage(stage){
  const form=$("#batchForm");if(!form)return;
  form.dataset.stage=stage;
  const review=stage==="review";
  $("#cartReview").textContent=review?"К поиску":"Список";
  if(review)$("#cartReview").disabled=false;
  $("#sheetbody").scrollTop=0;
}
function diaryTray(){
  const host=$("#diaryTray");if(!host)return;
  host.hidden=!cart.length;
  host.innerHTML=cart.map((row,i)=>'<button type="button" data-tray-index="'+i+'"><span>'+esc(row.product.name)+'</span><b>'+esc(finite(row.grams,1,5000)?amountLabel(row):"Уточнить")+'</b></button>').join("");
}
document.addEventListener("click",event=>{
  const button=event.target.closest("#diaryTray [data-tray-index]");
  if(button)showQuickMealPortion(Number(button.dataset.trayIndex));
  if(event.target.closest("[data-diary-search]")){
    quickMealRow=null;renderQuickMealPortion();diaryStage("search");
    $("#recipeQuickSearch").open=true;initializeMealSearch();
    $("#foodSearch").focus({preventScroll:true});$("#foodSearch").select();
  }
});
let quickMealRow=null;
let mealSearchLimit=12, mealSearchQuery=null;
function foodPicker(m, f, editing = false, plan = null) {
  quickMealRow=null;mealSearchLimit=12;mealSearchQuery=null;
  const quickRecipe=!editing&&f?.source==="Мой рецепт"&&!plan?.slot;
  const portionsFirst=quickRecipe||editing;
  returnToMeal = null;
  mealReplacementUndo=null;
  cartPlan = plan;
  editedMeal = editing ? m : null;
  editedProducts = editing
    ? dayFood(day)
        .filter((x) => x.meal === m)
        .map((x) => x.id)
    : [];
  foodMode = "all";
  foodCategory23 = "all";
  pendingMeal = m || mealGuess();
  cartMeal = pendingMeal;
  cartDay = plan?.date || day;
  cart = plan?.slot
    ? structuredClone(plan.slot.items).map((x) => ({
        ...x,
        originalGrams: x.grams,
      }))
    : f
      ? [mealDraftFoodItem(f,cartDay,!plan)]
      : editing
        ? dayFood(day)
            .filter((x) => x.meal === m)
            .map((x) => ({ ...storedFoodItem(x), recordId: x.id }))
        : [];
  openSheet(
    plan
      ? "Запланировать приём пищи"
      : editing
        ? "Изменить приём пищи"
        : "Добавить еду",
    `<form id="batchForm" class="nutrition-entry" data-stage="${portionsFirst?"review":"search"}"><div class="nutrition-context"><p class="signature-meal-date" id="cartDate"></p>${mealSelect(cartMeal)}</div><div id="diaryTray" hidden></div>${plan ? "" : '<details id="mealVisualReference" hidden><summary>Посмотреть фото блюда</summary><img alt="Фото блюда для ручного ввода состава"><p class="muted">Укажите продукты и размеры порций по фото или по памяти.</p></details>'}<details id="recipeQuickSearch" class="family-recipe-quick-search" ${portionsFirst?"":"open"}><summary ${portionsFirst?"":"hidden"}>Добавить другие продукты</summary><div class="everyday-food-search atelier-search"><label class="atelier-search-label"><span>Найти продукт</span><span class="atelier-search-input"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4 4"/></svg><input id="foodSearch" type="search" enterkeyhint="search" autocomplete="off" placeholder="Например, банан 120 г"></span></label><div class="everyday-capture" role="group" aria-label="Способы добавления"><button type="button" class="btn secondary" data-action="scan-food" aria-label="Сканировать штрихкод" title="Штрихкод"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M6 8v8m3-8v8m3-8v8m4-8v8m2-8v8"/></svg></button><details class="food-details" id="foodOtherMethods"><summary>Другие способы</summary><div class="row wrap">${!plan ? '<button type="button" class="btn secondary" data-action="food-photo-cart">Фото блюда</button>' : ""}<button type="button" class="btn secondary" data-action="label-food">Вручную</button><button type="button" class="btn secondary" data-action="ocr-open">С этикетки</button></div></details></div><div class="food-filters signature-filters" role="group" aria-label="Фильтр продуктов"><button type="button" class="btn secondary" data-action="allfoodfilter" aria-pressed="true">Все</button><button type="button" class="btn secondary" data-action="favfilter" aria-pressed="false">Избранное</button><button type="button" class="btn secondary" data-action="recentfilter" aria-pressed="false">Недавние</button><button type="button" class="btn secondary" data-action="frequentfilter" aria-pressed="false">Частые</button></div><details class="everyday-search-options"><summary>Категории и каталог</summary><label>Категория<select id="foodCategory23">${Object.entries(
      catLabels23,
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join(
        "",
      )}</select></label><button type="button" class="btn plain full" data-action="load-archive">Расширенная библиотека продуктов</button><button type="button" class="btn plain full" data-action="load-brand-extra">Дополнительные этикетки USDA · США</button></details></div><section id="quickMealPortion" class="nutrition-portion" hidden aria-label="Настроить порцию"></section><details class="everyday-repeat" id="everydayRepeat" hidden><summary>Повторить привычный приём пищи</summary><button type="button" class="evo-meal-repeat" data-action="repeat-meal" id="repeatMealShortcut" hidden><span>Повторить прошлый приём</span><small></small>${icon("right")}</button><button type="button" class="evo-meal-repeat" data-action="repeat-combination" id="recurringMealShortcut" hidden><span>Привычное сочетание</span><small></small>${icon("right")}</button></details><section id="habitualMealFoods" hidden aria-label="Привычные продукты"></section><div class="row between wrap signature-search-status"><p class="muted" id="foodResultCount" role="status"></p><button type="button" class="btn plain" data-action="resetfoodfilter" hidden>Сбросить</button></div><div class="composer-results" id="foodList"></div></details><section class="everyday-cart" aria-labelledby="cartHeading"><h3 id="cartHeading" tabindex="-1">Выбранные продукты</h3><button type="button" class="btn plain full" id="mealReplacementUndo" data-action="undo-meal-replacement" hidden>Отменить замену продуктов</button><div id="cartRows"></div><p class="advice" id="cartTotals"></p><button type="button" class="btn secondary full" data-diary-search>Добавить продукт</button></section><details><summary>Выбрать дату или шаблон</summary><label>Дата для копирования<input type="date" name="copyFrom" max="${today()}"></label><button type="button" class="btn secondary" data-action="copy-meal">Загрузить с даты</button><label>Название шаблона (необязательно)<input name="template" maxlength="120" placeholder="Мой обычный завтрак"></label>${S.templates.length ? `<label>Загрузить шаблон<select id="templatePick"><option value="">Выберите</option>${S.templates.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}</details><div class="meal-save signature-cart-overview atelier-cart-overview" data-empty="true"><p id="cartOverview" role="status">Продукты пока не выбраны</p><p id="cartAmountOverview" class="muted" hidden></p><button type="button" class="btn plain" id="cartReview" data-action="cart-review">Список ${icon("right")}</button><button type="submit" class="btn family-cart-save" id="cartQuickSave" disabled>${plan ? "Сохранить план" : "Записать"}</button></div>${plan?.slot ? '<button type="button" class="btn plain full" data-action="delete-plan-meal">Убрать из плана</button>' : ""}</form>`,
  );
  const methods=$("#foodOtherMethods");
  methods.append($("#batchForm .everyday-search-options"));
  methods.querySelector("summary").textContent="Ещё";
  $("#batchForm .atelier-search-label").after($("#batchForm [data-action=scan-food]"));
  $("#cartReview").textContent=portionsFirst?"К поиску":"Список";
  if(editing)$("#recipeQuickSearch").after($("#everydayRepeat"));
  if(!portionsFirst)initializeMealSearch();
  renderCart();
}
// Search updates on input. Enter must never submit a partly assembled meal.
document.addEventListener("keydown",event=>{
  if(event.target.id!=="foodSearch"||event.key!=="Enter"||event.isComposing||event.keyCode===229)return;
  event.preventDefault();
  event.target.blur();
  $("#foodResultCount")?.scrollIntoView({block:"start"});
});
function initializeMealSearch(){
  const host=$("#recipeQuickSearch"),form=$("#batchForm");
  if(!host||!form||host.dataset.initialized==="true")return;
  host.dataset.initialized="true";
  filterFood($("#foodSearch").value);
  loadArchiveForForm(form,false);
}
document.addEventListener("toggle",event=>{
  if(event.target.id==="recipeQuickSearch"&&event.target.open)initializeMealSearch();
},true);

let foodMode = "all",
  foodCategory23 = "all";
function normalizeMealSearchContext(raw,categories=catLabels23){
  const query=typeof raw?.query==="string"?raw.query.slice(0,500):"";
  const mode=["all","fav","recent","frequent"].includes(raw?.mode)?raw.mode:"all";
  const category=typeof raw?.category==="string"&&Object.hasOwn(categories,raw.category)?raw.category:"all";
  return {query,mode,category};
}
function mealSearchContext(){
  return normalizeMealSearchContext({query:$("#foodSearch")?.value,mode:foodMode,category:foodCategory23});
}
function restoreMealSearchContext(raw){
  const input=$("#foodSearch"),category=$("#foodCategory23");
  if(!input||!category)return;
  const state=normalizeMealSearchContext(raw);
  foodMode=state.mode;foodCategory23=state.category;
  input.value=state.query;category.value=state.category;
  filterFood(state.query);
}

function cartSelectionText(rows,id){
  const amounts=new Map();
  let invalid=false,found=false;
  for(const row of rows){
    if(row.product.id!==id)continue;
    found=true;
    if(!finite(row.grams,1,5000)){invalid=true;continue;}
    const unit=Food.baseUnit(row.product);
    amounts.set(unit,(amounts.get(unit)||0)+row.grams);
  }
  if(!found)return "";
  if(invalid)return "В черновике · уточните количество";
  return "В черновике: "+[...amounts].map(([unit,value])=>num(value,3)+" "+Food.labels[unit]).join(" + ");
}
function focusCartPortion(index){
  const input=document.querySelector('#cartRows input[data-cart="'+index+'"]');
  if(!input)return;
  input.focus({preventScroll:true});
  input.select();
  input.scrollIntoView({block:"center"});
}
function removeDraftPortion(index){
  const form=$("#batchForm");
  if(!form||!Number.isInteger(index)||!cart[index])return;
  const meal=form.elements.meal.value;
  const before={items:structuredClone(cart),meal};
  cart.splice(index,1);
  mealReplacementUndo={form,before,after:JSON.stringify(cart),meal,removed:true};
  renderCart();
  diaryStage("review");$("#mealReplacementUndo").scrollIntoView({block:"nearest"});
}
function updateCartSearchMarkers(){
  for(const marker of document.querySelectorAll("#foodList [data-cart-selection]")){
    const value=cartSelectionText(cart,marker.dataset.cartSelection);
    marker.textContent=value;marker.hidden=!value;
    const button=marker.closest("button");
    const matches=cart.filter(row=>row.product.id===marker.dataset.cartSelection);
    button.querySelector(".atelier-result-plus").textContent=value?"✓":"+";
    button.setAttribute("aria-label",(value?"Изменить порцию: ":"Добавить: ")+button.querySelector("b").textContent+(value?", "+value:""));
    if(matches.length===1&&finite(matches[0].grams,1,5000)&&Number.isFinite(matches[0].product.k))marker.textContent+=" · "+num(matches[0].product.k*matches[0].grams/100,1)+" ккал";
  }
}
function syncMealQuantity(index, source) {
  const row=cart[index];
  if(!row)return;
  const input=source.querySelector("input");
  for(const editor of document.querySelectorAll('#batchForm [data-measure-field="cart"][data-index="'+index+'"],#batchForm [data-measure-field="quick-cart"][data-index="'+index+'"]')){
    if(editor===source)continue;
    const target=editor.querySelector("input"),select=editor.querySelector("select");
    const unit=source.querySelector("select")?.value||Food.baseUnit(row.product);
    if(select)select.value=unit;
    target.value=input.value;
    target.setCustomValidity(input.validationMessage);
  }
}
function renderQuickMealPortion(){
  const host=$("#quickMealPortion");if(!host)return;
  const index=cart.indexOf(quickMealRow);
  if(index<0){host.hidden=true;host.replaceChildren();host.row=null;if($("#batchForm").dataset.stage==="portion")diaryStage("search");return;}
  const row=cart[index],product=row.product,base=Food.labels[Food.baseUnit(product)];
  host.hidden=false;
  if(host.row!==row||host.index!==index){
    host.row=row;host.index=index;
    host.innerHTML='<div class="nutrition-portion-title"><div><small>Размер порции</small><b>'+esc(product.name)+'</b></div><button type="button" class="iconbtn" data-quick-remove aria-label="Убрать выбранный продукт">×</button></div>'+
      '<div class="diary-basis">'+fmt(product.k)+' ккал на 100 '+base+'</div>'+
      (row.measureWarning?'<small class="measure-warning">'+esc(row.measureWarning)+'</small>':"")+
      quantityControls(row,"quick-cart",index)+
      '<div class="nutrition-quick-presets" role="group" aria-label="Быстрое количество">'+[50,100,150,200].map(value=>'<button type="button" data-quick-grams="'+value+'">'+value+' '+base+'</button>').join("")+'</div>'+
      '<p class="nutrition-portion-nutrients" id="quickMealNutrients" role="status"></p>'+
      '<div class="nutrition-portion-actions"><button class="btn secondary full" type="button" data-quick-next>Добавить ещё продукт</button></div>';
    if(!finite(row.grams,1,5000)){
      const input=host.querySelector("input");input.setCustomValidity("Укажите порцию от 1 до 5000 г или мл.");
    }
  }
  // Unknown nutrients remain unknown, not zero. A portion is only a draft until Save.
  const valid=finite(row.grams,1,5000),totals=valid?E.sum([row]):null;
  $("#quickMealNutrients").textContent=valid?fmt(totals.k)+" ккал · Б "+fmt(totals.p,1)+" · Ж "+fmt(totals.f,1)+" · У "+fmt(totals.c,1)+" г":"Укажите порцию от 1 до 5000 "+base+".";
  if(valid)host.querySelector(".measure-warning")?.remove();
  host.querySelector("[data-quick-next]").disabled=!valid;
  for(const button of host.querySelectorAll("[data-quick-grams]"))button.setAttribute("aria-pressed",String(Number(button.dataset.quickGrams)===row.grams));
}
function showQuickMealPortion(index){
  if(!cart[index])return;
  quickMealRow=cart[index];diaryStage("portion");
  const details=$("#recipeQuickSearch");
  details.open=true;details.querySelector("summary").hidden=true;
  renderQuickMealPortion();
  // Focus the quantity without selecting the entire document or losing the result to an async catalogue update.
  const input=$("#quickMealPortion input");
  input?.focus({preventScroll:true});input?.select();
  $("#sheetbody").scrollTop=0;
}
function finishQuickMealPortion(){
  if(!quickMealRow||!finite(quickMealRow.grams,1,5000))return;
  quickMealRow=null;renderQuickMealPortion();
  const input=$("#foodSearch");
  foodMode="all";foodCategory23="all";$("#foodCategory23").value="all";
  input.value="";filterFood("");input.focus({preventScroll:true});
  input.scrollIntoView({block:"center",behavior:"auto"});rememberScanDraft();
}
document.addEventListener("click",event=>{
  const button=event.target.closest("#quickMealPortion button");if(!button)return;
  const index=cart.indexOf(quickMealRow);if(index<0)return;
  if(button.hasAttribute("data-quick-grams")){
    const input=$("#quickMealPortion input"),select=$("#quickMealPortion select");
    if(select)select.value=Food.baseUnit(quickMealRow.product);
    input.value=button.dataset.quickGrams;
    input.dispatchEvent(new Event("input",{bubbles:true}));
  }else if(button.hasAttribute("data-quick-next")){
    finishQuickMealPortion();
  }else if(button.hasAttribute("data-quick-remove")){
    removeDraftPortion(index);rememberScanDraft();
  }
});
document.addEventListener("keydown",event=>{
  if(!event.target.closest('#quickMealPortion [data-measure-field="quick-cart"]')||event.key!=="Enter"||event.isComposing)return;
  event.preventDefault();finishQuickMealPortion();
});
function familyCartPresets(row,index){
  const base=Food.labels[Food.baseUnit(row.product)];
  return '<div class="family-cart-presets" role="group" aria-label="Быстрые порции: '+esc(row.product.name)+'">'+[50,100,150,200].map(n=>'<button class="btn secondary" type="button" data-cart-preset="'+n+'" data-cart-index="'+index+'">'+n+' '+base+'</button>').join("")+'</div>';
}
function atelierSearchResult(f){
  const id=esc(f.id),name=esc(f.name),source=esc(f.source||"Мой продукт"),base=Food.labels[Food.baseUnit(f)],favorite=S.favorites.includes(f.id);
  const brand=String(f.brand||"").trim(),brandLine=brand&&!C.normalize(f.name).includes(C.normalize(brand))?esc(brand)+" · ":"";
  return `<article class="atelier-search-result"><div class="atelier-result-main">${adaptiveFoodGlyph(f)}<button class="atelier-result-add" type="button" data-action="cartadd" data-id="${id}" aria-label="Добавить: ${name}"><span class="atelier-result-copy"><b>${name}</b><small>${brandLine}${source}</small><small class="family-cart-selection" data-cart-selection="${id}" hidden></small></span><span class="atelier-result-energy"><b>${fmt(f.k)}</b><small>ккал / 100 ${base}</small></span><span class="atelier-result-plus" aria-hidden="true">+</span></button></div><details class="atelier-result-details"><summary>Состав</summary><p class="muted">${f.archiveName?"Исходное название USDA: "+esc(f.archiveName)+" · № "+esc(f.sourceId)+". ":""}На 100 ${base}: белки ${fmt(f.p,1)} · жиры ${fmt(f.f,1)} · углеводы ${fmt(f.c,1)} · клетчатка ${fmt(f.fib,1)} г. Тире означает, что показатель не указан.</p></details><button class="iconbtn atelier-result-favorite" type="button" data-action="cartfav" data-id="${id}" aria-label="Избранное: ${name}" aria-pressed="${favorite}"><svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" fill="${favorite?"currentColor":"none"}" stroke-width="1.5" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/></svg></button></article>`;
}
async function filterFood(q) {
  const container=$("#foodList"),generation=++foodSearchGeneration;
  if (!container) return;
  const options={category:foodCategory23,mode:foodMode,limit:40};
  const query=diaryQuery(q).text;
  const local=foodSearchResults(query,options);
  if(!query&&foodMode==="all"&&foodCategory23==="all"){
    const state=foodSearchState(),recent=Search.search(state.catalog,"",{...state,mode:"recent",limit:6});
    const staples=["08121","01129","09040","20010","20445","08120"].map(code=>state.catalog.byId.get("sr28-"+code)).filter(Boolean);
    local.items=[...new Map([...recent,...staples,...local.items].map(p=>[p.id,p])).values()].slice(0,40);
  }
  renderFoodSearch(q,local);
  if(!query)return;
  const current=()=>generation===foodSearchGeneration&&container===$("#foodList")&&!!container.closest("#sheet[open]");
  const result=await latestDiaryRegional(active=>current()&&active()?regionalFoodResults(query,options,local):null,regionalDelay(query));
  if(!current()||!result)return;
  if(result!==local)renderFoodSearch(q,result);
}
// Keep expanded details, focus and scroll when a catalog refresh yields identical rows.
function updateSearchMarkup(host,markup){
  if(host.searchMarkup===markup)return false;
  host.searchMarkup=markup;host.innerHTML=markup;return true;
}
function foodSearchEmpty(q,mode,category){
  const filtered=mode!=="all"||category!=="all";
  const noQuery=!q.trim();
  const title=noQuery&&mode==="fav"?"Пока нет избранных продуктов":noQuery&&mode==="recent"?"Пока нет недавних продуктов":noQuery&&mode==="frequent"?"Пока нет часто используемых продуктов":"Ничего не найдено";
  const description=noQuery&&mode==="fav"?"Нажмите звёздочку рядом с продуктом, чтобы он появился здесь.":noQuery&&["recent","frequent"].includes(mode)?"Здесь появятся продукты из ваших записей питания.":filtered?"Попробуйте поиск без выбранного фильтра.":"Попробуйте другое название, бренд или штрихкод. Если продукта нет, внесите данные с этикетки.";
  return '<div class="atelier-search-empty"><b>'+title+'</b><p>'+description+'</p><button type="button" class="btn secondary" data-action="'+(filtered?"resetfoodempty":"label-food")+'">'+(filtered?"Все продукты":"Добавить вручную")+'</button></div>';
}
function renderFoodSearch(q,{items:a,approximate,regionalUnavailable,regionalLimited}) {
  const modes={allfoodfilter:"all",favfilter:"fav",recentfilter:"recent",frequentfilter:"frequent"};
  for(const [action,mode] of Object.entries(modes)){
    const b=$('#batchForm [data-action="'+action+'"]');
    b?.setAttribute("aria-pressed",String(foodMode===mode));
  }
  if(q!==mealSearchQuery){mealSearchQuery=q;mealSearchLimit=12;}
  const shown=Math.min(mealSearchLimit,a.length);
  $("#batchForm").dataset.query=q.trim()?"yes":"no";
  $("#foodResultCount").textContent=a.length?(approximate?"Возможные совпадения: ":"Продукты: ")+shown+(shown<a.length?" из "+a.length:""):"Нет совпадений";
  if(regionalLimited)$("#foodResultCount").textContent+=" · Уточните название или бренд";
  if(regionalUnavailable)$("#foodResultCount").textContent+=" · Региональное дополнение недоступно";
  $('#batchForm [data-action="resetfoodfilter"]').hidden=(!q.trim()&&foodMode==="all"&&foodCategory23==="all")||(!a.length&&(foodMode!=="all"||foodCategory23!=="all"));
  updateArchiveButton();
  const host=$("#foodList");
  host.searchResults={items:a,approximate,regionalUnavailable,regionalLimited};
  updateSearchMarkup(host,a.slice(0,mealSearchLimit).map(atelierSearchResult).join("")+(shown<a.length?'<button type="button" class="btn plain full nutrition-more" data-action="food-show-more">Показать ещё</button>':"")||foodSearchEmpty(q,foodMode,foodCategory23));
  updateCartSearchMarkers();
  updateHabitualFoods();
  if((foodMode==="all"&&q.trim().length>=3)||foodMode==="fav"||foodMode==="recent"||foodMode==="frequent")loadArchiveForForm($("#batchForm"),false);
}
function renderCart() {
  const r = $("#cartRows");
  if (!r) return;
  r.innerHTML =
    cart
      .map(
        (x, i) =>
          `<div class="entry food-edit-row atelier-cart-row"><div class="signature-cart-product"><b>${esc(x.product.name)}</b><small class="muted" data-cart-energy="${i}"></small></div><button type="button" class="iconbtn atelier-cart-remove" data-action="cartdel" data-index="${i}" aria-label="Убрать из черновика: ${esc(x.product.name)}">×</button>${quantityControls(x, "cart", i)}<div class="atelier-cart-steps" role="group" aria-label="Изменить количество ${esc(x.product.name)}"><button type="button" data-atelier-cart-step="-1" data-cart-index="${i}" aria-label="Уменьшить количество">−</button><button type="button" data-atelier-cart-step="1" data-cart-index="${i}" aria-label="Увеличить количество">+</button></div>${familyCartPresets(x,i)}${portionSuggestionButtons(x,i)}</div>`,
      )
      .join("") || '<p class="empty">Выберите продукты из списка.</p>';
  if($("#quickMealPortion"))$("#quickMealPortion").row=null;
  cartTotals();
}
function cartTotals() {
  if (!$("#cartTotals")) return;
  updateMealShortcut();
  updateMealVisualReference();
  updateHabitualFoods();
  const undo=$("#mealReplacementUndo");if(undo){undo.hidden=!currentMealUndo();if(undo.hidden)mealReplacementUndo=null;
    else undo.textContent=mealReplacementUndo.removed?"Вернуть удалённый продукт":"Отменить замену продуктов";}
  const invalid=cart.some(x=>!finite(x.grams,1,5000));
  const t = invalid?null:E.sum(cart);
  const energy=invalid?"Проверьте количество":!cart.length?"Нет продуктов":t.k===null?"Калорийность неполная":num(t.k)+" ккал";
  $("#cartDate").textContent=dateLabel(cartDay)+(cartPlan?" · План питания":" · Дневник питания");
  $("#cartOverview").textContent=cart.length?"Выбрано: "+cart.length+" · "+energy:"Продукты пока не выбраны";
  const amounts=$("#cartAmountOverview");if(amounts){amounts.hidden=!cart.length;amounts.textContent=mealDraftOverview(cart);}
  $("#cartReview").disabled=!cart.length&&$("#batchForm").dataset.stage!=="review";
  const quick=$("#cartQuickSave");
  if(quick){
    const removing=!cart.length&&editedMeal&&!cartPlan;
    quick.textContent=removing?"Удалить приём пищи":cartPlan?"Сохранить план":cart.length>1?"Записать ("+cart.length+")":"Записать";
    quick.classList.toggle("meal-delete",!!removing);
  }
  updateCartSearchMarkers();
  renderQuickMealPortion();diaryTray();
  const section=$("#batchForm .everyday-cart");
  if(section) section.hidden=!cart.length&&!editedMeal&&!currentMealUndo();
  if(section?.hidden&&$("#batchForm").dataset.stage==="review")diaryStage("search");
  const emptyNew=!cart.length&&!editedMeal;
  const footer=$("#batchForm .meal-save");
  footer.dataset.empty=String(emptyNew);
  footer.querySelector('button[type="submit"]').disabled=emptyNew||invalid;

  $("#cartTotals").textContent = invalid?"Проверьте количество каждого продукта.":cart.length
    ? fmt(t.k)+" ккал · Б "+fmt(t.p,1)+" · Ж "+fmt(t.f,1)+" · У "+fmt(t.c,1)+" г"
    : "Приём пищи пока пуст.";
  cart.forEach((row,i)=>{
    const el=$('[data-cart-energy="'+i+'"]');
    if(el)el.textContent=!finite(row.grams,1,5000)?"Проверьте количество":row.product.k==null?"Калории не указаны":num(row.product.k*row.grams/100,1)+" ккал";
  });
}

let recipeDraft = [],
  recipeId = null,
  recipeOriginal = null,
  recipeReplaceIndex = -1;
function kitchenPreparationFields(r,guide){
  const instructions=r?.instructions??guide?.steps.join("\n")??"",minutes=r?.prepMinutes??guide?.minutes??"";
  return '<details class="food-details kitchen-guide" '+(instructions||minutes?'open':'')+'><summary>Приготовление и время</summary><label>Ориентировочное время, мин<input type="number" name="prepMinutes" min="1" max="1440" step="1" inputmode="numeric" value="'+esc(String(minutes))+'"></label><label>Способ приготовления<textarea name="instructions" maxlength="4000" rows="5" placeholder="Опишите порядок приготовления">'+esc(instructions)+'</textarea></label><p class="muted">Время указано приблизительно и может не включать подготовку продуктов. Если замените ингредиенты, проверьте время и способ приготовления.</p></details>';
}
function recipeForm(r, copying = false, guide = null) {
  recipeId = copying ? null : r?.id || null;
  recipeOriginal = recipeId ? structuredClone(r) : null;
  recipeReplaceIndex = -1;
  recipeDraft = clone21(r?.items || []);
  openSheet(
    copying ? "Копировать рецепт" : r ? "Изменить рецепт" : "Создать рецепт",
    `<form id="recipeForm">${kitchenPreparationFields(r,guide)}<label>Название блюда<input name="title" required maxlength="120" value="${esc(copying ? (r.name + " — копия").slice(0, 120) : r?.name || "")}"></label><label>Найти ингредиент<input id="recipeSearch" type="search" autocomplete="off" placeholder="Курица, рис, масло…"></label><div id="recipeReplaceHint" class="notice" hidden><span></span><button type="button" class="btn plain" data-action="recipe-replace-cancel">Отмена замены</button></div><div class="composer-results" id="recipeResults"></div><button type="button" class="btn plain full" data-action="load-archive">Расширенная библиотека продуктов</button><button type="button" class="btn plain full" data-action="load-brand-extra">Дополнительные этикетки USDA · США</button><h3>Ингредиенты</h3><div id="recipeRows"></div><div class="grid"><label>Вес готового блюда, г<input name="cooked" type="number" min="1" max="50000" step="0.1" required value="${r?.cooked ?? ""}"></label><label>Количество порций<input name="servings" type="number" min="1" max="1000" required value="${r?.servings || 1}"></label></div><details class="food-details"><summary>Пересчитать на другое число порций</summary><label>Новое число порций<input name="batchServings" type="number" min="1" max="1000" step="1" inputmode="numeric"></label><button type="button" class="btn secondary" data-action="recipe-scale">Пересчитать ингредиенты</button></details><p class="notice" id="recipeYieldNote">Взвесьте готовое блюдо. Расчёт учитывает изменение веса, но не потери питательных веществ при готовке.</p><div class="advice recipe-preview" id="recipeTotal" aria-live="polite"></div><button class="btn full" type="submit">Сохранить рецепт</button>${r && !copying ? '<button class="btn danger full" type="button" data-action="recipe-delete" style="margin-top:8px">Удалить рецепт</button>' : ""}</form>`,
  );
  recipeSearch("");
  drawRecipe();
  loadArchiveForForm($("#recipeForm"),false);
}
async function recipeSearch(q) {
  const root=$("#recipeResults"),generation=++recipeSearchGeneration;
  if(!root)return;
  const options={exclude:recipeId,limit:40};
  const local=foodSearchResults(q,options);
  renderRecipeSearch(q,local);
  const current=()=>generation===recipeSearchGeneration&&root===$("#recipeResults")&&!!root.closest("#sheet[open]");
  const result=await latestRecipeRegional(active=>current()&&active()?regionalFoodResults(q,options,local):null,regionalDelay(q));
  if(!current()||!result)return;
  if(result!==local)renderRecipeSearch(q,result);
}
function kitchenSwapText(comparison){
  if(!comparison)return "Количество и единицы нужно проверить вручную.";
  const d=comparison.delta;
  const delta=(value,unit)=>value===null?"—":(value>0?"+":"")+fmt(value,1)+unit;
  return "На "+num(comparison.amount,3)+" "+Food.labels[comparison.unit]+": "+delta(d.k," ккал")+" · Б "+delta(d.p," г")+" · Ж "+delta(d.f," г")+" · У "+delta(d.c," г");
}
function renderRecipeSearch(q,result){
  const root=$("#recipeResults");
  if(!root)return;
  const current=recipeReplaceIndex>=0?recipeDraft[recipeReplaceIndex]:null;
  const suggested=current&&!q.trim()?Plan.kitchenAlternatives(current,findFood).slice(0,6):[];
  const ids=new Set(suggested.map(row=>row.product.id));
  const matches=result.items.filter(x=>x.source!=="Мой рецепт"&&(!current||x.id!==current.product.id)&&!ids.has(x.id)).slice(0,25);
  const row=(x,comparison)=>`<button type="button" class="foodchoice" data-action="recipe-add" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><span class="muted">${fmt(x.k)} ккал / 100 ${Food.labels[Food.baseUnit(x)]}</span>${current?`<span class="muted">${esc(kitchenSwapText(comparison))}</span>`:""}</button>`;
  updateArchiveButton();
  const alternatives=suggested.length?`<section class="entry kitchen-alternatives"><h3>Варианты замены</h3><p class="muted">Предлагаем продукты, которые часто используют в похожих блюдах. Перед заменой проверьте состав, аллергены и способ приготовления.</p>${suggested.map(x=>row(x.product,x.comparison)).join("")}</section>`:"";
  const other=matches.map(x=>row(x,current?Plan.kitchenSwapCompare(current,x):null)).join("");
  updateSearchMarkup(root,alternatives+(other?(alternatives?'<h3>Другие продукты</h3>':"")+other:alternatives?"":'<p class="empty">Ничего не найдено</p>'));
  if(q.trim().length>=3)loadArchiveForForm($("#recipeForm"),false);
}
function drawRecipe() {
  if (!$("#recipeRows")) return;
  $("#recipeRows").innerHTML =
    recipeDraft
      .map(
        (x, i) =>
          `<div class="entry food-edit-row"><b>${esc(x.product.name)}</b>${quantityControls(x, "recipe", i)}<div class="recipe-row-actions"><button class="iconbtn" type="button" data-action="recipe-remove" data-id="${i}" data-i="${i}" aria-label="Удалить ${esc(x.product.name)}">×</button><button class="btn plain" type="button" data-action="recipe-replace" data-id="${i}">Заменить</button></div></div>`,
      )
      .join("") || '<p class="empty">Выберите ингредиенты</p>';
  recipeTotals();
}
function recipeData() {
  const f = $("#recipeForm"),
    d = Object.fromEntries(new FormData(f));
  return {
    id: recipeId || id(),
    name: d.title.trim(),
    cooked: Number(d.cooked),
    servings: Number(d.servings),
    items: clone21(recipeDraft),
    ...(d.instructions?.trim()?{instructions:d.instructions.trim()}:{}),
    ...(d.prepMinutes?{prepMinutes:Number(d.prepMinutes)}:{}),
  };
}
function recipePreviewStats(r){
  if(!r.items.length||r.items.some(x=>!finite(x.grams,1,5000)||!Food.validQuantity(x)))return null;
  const amounts={g:0,ml:0};
  for(const x of r.items)amounts[Food.baseUnit(x.product)]+=x.grams;
  const total=E.sum(r.items),coverage=Food.coverage(r.items);
  const missing=["k","p","f","c","fib"].filter(k=>!coverage[k].complete);
  const servingOK=Number.isInteger(r.servings)&&finite(r.servings,1,1000);
  const weightOK=finite(r.cooked,1,50000);
  const perServing=servingOK?Object.fromEntries(Object.entries(total).map(([k,v])=>[k,v===null?null:v/r.servings])):null;
  return {amounts,total,missing,perServing,calculated:servingOK&&weightOK?recipeCalc(r):null};
}
function recipeTotals() {
  const form=$("#recipeForm");if(!form)return;
  const r=recipeData(),z=recipePreviewStats(r),out=$("#recipeTotal");
  const save=form.querySelector('button[type="submit"]');
  if(save)save.disabled=!validRecipe(r)||recipeReplaceIndex>=0;
  if(!z){out.textContent="Добавьте ингредиенты и укажите их количество.";return;}
  const macros=v=>fmt(v.k,1)+" ккал · Б "+fmt(v.p,1)+" / Ж "+fmt(v.f,1)+" / У "+fmt(v.c,1)+" г";
  const amountText=[z.amounts.g?num(z.amounts.g,3)+" г":"",z.amounts.ml?num(z.amounts.ml,3)+" мл":""].filter(Boolean).join(" + ");
  const rows=[["Количество ингредиентов",amountText],["Всё блюдо",macros(z.total)]];
  if(z.perServing)rows.push(["На одну из "+r.servings+" порций",macros(z.perServing)]);
  if(z.calculated){
    rows.push(["На 100 г готового блюда",macros(z.calculated.product)]);
    rows.push(["Вес одной порции",num(z.calculated.portion,1)+" г"]);
  }
  const missingLabels={k:"калории",p:"белки",f:"жиры",c:"углеводы",fib:"клетчатка"};
  out.innerHTML=rows.map(([label,value])=>'<span class="recipe-preview-row"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></span>').join("")+
    (z.calculated?"":'<span class="recipe-preview-note">Укажите вес готового блюда и количество порций для расчёта пищевой ценности.</span>')+
    (z.missing.length?'<span class="recipe-preview-note">Не у всех ингредиентов указаны: '+z.missing.map(k=>missingLabels[k]).join(", ")+'. Неизвестные значения не заменяются нулями.</span>':"");
}
// Original cooking ideas assembled from fixed USDA SR28 entries.
const recipeStarters=[
  {name:"Овсянка с бананом и миндалём",group:"Завтрак",items:[["08121",180],["09040",80],["12061",15]]},
  {name:"Рис с курицей и морковью",group:"Горячее",items:[["20445",160],["05064",120],["11125",80]]},
  {name:"Киноа с нутом и брокколи",group:"Горячее",items:[["20137",140],["16057",100],["11091",100]]},
  {name:"Греческий йогурт с черникой",group:"Перекус",items:[["01287",180],["09050",80]]},
  {"name":"Гречка с тушёной курицей","group":"Горячее","items":[["20010",180],["05065",130],["11125",70],["04053",5]]},
  {"name":"Гречка с шампиньонами и луком","group":"Горячее","items":[["20010",180],["11260",100],["11282",40],["04053",8]]},
  {"name":"Гречка с яйцом и укропом","group":"Завтрак","items":[["20010",180],["01129",50],["02045",5]]},
  {"name":"Перловка с говядиной","group":"Горячее","items":[["20006",180],["13364",120],["11125",70],["04053",5]]},
  {"name":"Перловка с грибами","group":"Горячее","items":[["20006",180],["11260",100],["11282",40],["04053",8]]},
  {"name":"Пшённая каша с молоком","group":"Завтрак","items":[["20032",180],["01077",100]]},
  {"name":"Пшённая каша с яблоком","group":"Завтрак","items":[["20032",180],["09003",100],["19296",5]]},
  {"name":"Овсянка со смородиной","group":"Завтрак","items":[["08121",180],["09083",70],["01079",50]]},
  {"name":"Овсянка с вишней и орехом","group":"Завтрак","items":[["08121",180],["09063",80],["12155",15]]},
  {"name":"Рисовая каша с молоком","group":"Завтрак","items":[["20445",180],["01077",120]]},
  {"name":"Рисовая каша с черносливом","group":"Завтрак","items":[["20445",160],["01079",100],["09291",25]]},
  {"name":"Творог с черносливом","group":"Перекус","items":[["01015",180],["09291",30]]},
  {"name":"Зернёный творог с укропом и огурцом","group":"Перекус","items":[["01015",150],["11205",100],["02045",5]]},
  {"name":"Творог со смородиной","group":"Перекус","items":[["01016",170],["09083",70]]},
  {"name":"Творог с мёдом и орехом","group":"Перекус","items":[["01015",150],["19296",8],["12155",15]]},
  {"name":"Кефир с бананом","group":"Напитки","items":[["01289",200],["09040",100]]},
  {"name":"Кефир с черникой","group":"Напитки","items":[["01289",200],["09050",80]]},
  {"name":"Кефир с огурцом и укропом","group":"Напитки","items":[["01289",200],["11205",80],["02045",5]]},
  {"name":"Омлет с помидорами","group":"Завтрак","items":[["01123",100],["11529",100],["01077",30],["04053",5]]},
  {"name":"Омлет с шампиньонами","group":"Завтрак","items":[["01123",100],["11260",80],["04053",5]]},
  {"name":"Яичница с помидорами и луком","group":"Завтрак","items":[["01123",100],["11529",100],["11282",30],["04053",5]]},
  {"name":"Салат из капусты и моркови","group":"Салаты","items":[["11109",150],["11124",60],["04053",7]]},
  {"name":"Салат из свёклы с чесноком","group":"Салаты","items":[["11081",180],["11215",4],["04053",7]]},
  {"name":"Свёкла с черносливом и орехами","group":"Салаты","items":[["11081",150],["09291",30],["12155",15]]},
  {"name":"Салат из огурцов и помидоров","group":"Салаты","items":[["11205",120],["11529",120],["02045",5],["04053",7]]},
  {"name":"Салат из редьки дайкон и моркови","group":"Салаты","items":[["11430",100],["11124",80],["04053",7]]},
  {"name":"Салат из квашеной капусты с луком","group":"Салаты","items":[["11439",150],["11282",30],["04053",7]]},
  {"name":"Винегрет без фасоли — домашняя заготовка","group":"Салаты","items":[["11081",100],["11367",100],["11125",50],["11941",50],["11439",50],["04053",10]]},
  {"name":"Винегрет с фасолью — домашняя заготовка","group":"Салаты","items":[["11081",100],["11367",100],["11125",50],["11941",50],["16050",60],["04053",10]]},
  {"name":"Картофельный салат с яйцом","group":"Салаты","items":[["11367",150],["01129",50],["11205",70],["02045",5],["04053",5]]},
  {"name":"Салат с курицей и горошком","group":"Салаты","items":[["05064",120],["11813",80],["11205",80],["01116",40]]},
  {"name":"Оливье с курицей и йогуртом — вариант","group":"Салаты","items":[["11367",120],["11125",60],["05064",100],["11813",50],["11941",50],["01129",50],["01116",50]]},
  {"name":"Салат с тунцом и яйцом","group":"Салаты","items":[["15121",100],["01129",50],["11205",100],["11529",100],["04053",5]]},
  {"name":"Салат с белой фасолью","group":"Салаты","items":[["16050",120],["11529",100],["11205",80],["11282",20],["04053",7]]},
  {"name":"Салат с нутом и помидорами","group":"Салаты","items":[["16057",120],["11529",120],["11282",20],["04053",7]]},
  {"name":"Сельдь с картофелем и луком","group":"Горячее","items":[["15041",80],["11367",180],["11282",25]]},
  {"name":"Ржаной бутерброд с сельдью","group":"Перекус","items":[["18060",60],["15041",60],["11282",15]]},
  {"name":"Ржаной бутерброд с яйцом","group":"Перекус","items":[["18060",60],["01129",50],["11205",50]]},
  {"name":"Ржаной бутерброд с творогом и укропом","group":"Перекус","items":[["18060",60],["01015",80],["02045",5]]},
  {"name":"Картофель с запечённой треской","group":"Горячее","items":[["11367",180],["15016",140],["02045",5],["04053",5]]},
  {"name":"Картофель с куриным бедром","group":"Горячее","items":[["11367",180],["05094",130],["11125",80]]},
  {"name":"Картофель с грибами и луком","group":"Горячее","items":[["11367",200],["11260",100],["11282",40],["04053",8]]},
  {"name":"Тушёная капуста с говядиной","group":"Горячее","items":[["11109",200],["13364",120],["11124",50],["11282",30],["04053",8]]},
  {"name":"Тушёная капуста с курицей","group":"Горячее","items":[["11109",200],["05065",120],["11124",50],["11282",30],["04053",8]]},
  {"name":"Овощное рагу с кабачком и баклажаном","group":"Горячее","items":[["11477",150],["11209",120],["11529",100],["11282",40],["04053",8]]},
  {"name":"Овощное рагу с нутом","group":"Горячее","items":[["11477",120],["11124",60],["11529",100],["16057",120],["04053",8]]},
  {"name":"Фасоль с томатом и луком","group":"Горячее","items":[["16050",180],["11529",100],["11282",40],["04053",8]]},
  {"name":"Чечевица с морковью и луком","group":"Горячее","items":[["16070",180],["11125",80],["11282",40],["04053",8]]},
  {"name":"Макароны с говядиной и луком — домашний вариант","group":"Горячее","items":[["20121",180],["13364",120],["11282",40],["04053",5]]},
  {"name":"Макароны с курицей и грибами","group":"Горячее","items":[["20121",180],["05065",120],["11260",100],["04053",5]]},
  {"name":"Рис с говядиной и морковью — вариант плова","group":"Горячее","items":[["20444",90],["13364",120],["11124",100],["11282",50],["04053",10]]},
  {"name":"Рис с курицей — вариант плова","group":"Горячее","items":[["20444",90],["05062",150],["11124",90],["11282",50],["04053",10]]},
  {"name":"Рис с нутом и морковью — постный вариант плова","group":"Горячее","items":[["20444",80],["16057",120],["11124",90],["11282",50],["04053",10]]},
  {"name":"Булгур с курицей и овощами","group":"Горячее","items":[["20013",170],["05064",120],["11125",70],["11529",70]]},
  {"name":"Булгур с баклажаном и томатами","group":"Горячее","items":[["20013",170],["11209",120],["11529",100],["04053",8]]},
  {"name":"Кускус с нутом и овощами","group":"Горячее","items":[["20029",170],["16057",100],["11125",70],["11529",70]]},
  {"name":"Курица с цветной капустой","group":"Горячее","items":[["05064",140],["11136",180],["04053",5]]},
  {"name":"Треска с гречкой","group":"Горячее","items":[["15016",140],["20010",180],["11053",80]]},
  {"name":"Лосось с рисом и брокколи","group":"Горячее","items":[["15237",130],["20445",170],["11091",100]]},
  {"name":"Скумбрия с картофелем и огурцом","group":"Горячее","items":[["83110",70],["11367",170],["11205",100]]},
  {"name":"Печёное яблоко с орехами","group":"Десерты","items":[["09003",180],["12155",15],["19296",5]]},
  {"name":"Яблоко с творогом — запечённый вариант","group":"Десерты","items":[["09003",180],["01015",100],["19296",5]]},
  {"name":"Фруктовый салат с йогуртом","group":"Десерты","items":[["09003",100],["09252",80],["09040",80],["01116",100]]},
  {"name":"Ягодный йогурт со смородиной и малиной","group":"Десерты","items":[["01116",170],["09083",50],["09302",50]]},
  {"name":"Сырники из зернёного творога — вариант","group":"Завтрак","items":[["01015",200],["01123",50],["20011",25],["04053",5]]},
  {"name":"Творожная запеканка — вариант","group":"Завтрак","items":[["01015",250],["01123",50],["08120",30],["09040",80]]},
  {"name":"Гречневые блинчики — вариант","group":"Завтрак","items":[["20011",60],["01123",50],["01077",120],["04053",5]]},
  {"name":"Овсяноблин с бананом","group":"Завтрак","items":[["08120",50],["01123",50],["09040",80],["04053",5]]},
  {"name":"Свекольный суп — заготовка ингредиентов","group":"Супы","items":[["11080",150],["11109",100],["11352",120],["11124",60],["11282",40],["11529",80],["04053",7]]},
  {"name":"Щи из свежей капусты — заготовка","group":"Супы","items":[["11109",200],["11352",120],["11124",60],["11282",40],["13364",100],["04053",5]]},
  {"name":"Щи из квашеной капусты — заготовка","group":"Супы","items":[["11439",180],["11352",120],["11124",60],["11282",40],["13364",100],["04053",5]]},
  {"name":"Куриный суп с макаронами — заготовка","group":"Супы","items":[["05062",120],["20120",40],["11124",60],["11282",30]]},
  {"name":"Рассольник — заготовка","group":"Супы","items":[["20005",40],["11941",70],["11352",120],["11124",50],["11282",30],["13364",100]]},
  {"name":"Чечевичный суп — заготовка","group":"Супы","items":[["16144",70],["11124",60],["11282",40],["11529",100],["04053",7]]},
  {"name":"Грибной суп с картофелем — заготовка","group":"Супы","items":[["11260",150],["11352",150],["11124",50],["11282",30],["04053",5]]},
  {"name":"Овощной суп с фасолью — заготовка","group":"Супы","items":[["16050",150],["11352",100],["11124",60],["11282",30],["11529",80]]},
  {"name":"Рыбный суп с треской — заготовка","group":"Супы","items":[["15015",150],["11352",150],["11124",50],["11282",30],["02045",5]]},
  {"name":"Холодный суп на кефире — вариант окрошки","group":"Супы","items":[["01289",250],["11367",100],["11205",100],["01129",50],["05064",80],["02045",5]]},
  {"name":"Холодный свекольник на кефире — вариант","group":"Супы","items":[["01289",250],["11081",150],["11205",80],["01129",50],["02045",5]]},
  {"name":"Суп с нутом и говядиной — заготовка","group":"Супы","items":[["16057",120],["13364",100],["11352",100],["11124",60],["11282",40],["11529",80]]},
  {name:"Борщ с говядиной — домашняя заготовка",group:"Супы",items:[["13364",150],["11080",200],["11109",160],["11352",180],["11124",80],["11282",60],["11549",45],["11215",6],["04053",12]]},
  {name:"Борщ с фасолью — постный вариант",group:"Супы",items:[["16028",150],["11080",200],["11109",160],["11352",180],["11124",80],["11282",60],["11549",45],["11215",6],["04053",12]]},
  {name:"Суп из зелёного горошка с картофелем",group:"Супы",items:[["11305",180],["11352",150],["11124",60],["11282",50],["04053",8]]},
  {name:"Уха из лосося с пшеном — вариант",group:"Супы",items:[["15236",180],["20031",35],["11352",180],["11124",60],["11282",40],["02045",6]]},
  {name:"Грибная похлёбка с лисичками и перловкой",group:"Супы",items:[["11239",160],["20005",50],["11352",180],["11124",50],["11282",50],["04053",8]]},
  {name:"Куриный суп с рисом и укропом",group:"Супы",items:[["05062",160],["20444",40],["11124",60],["11282",40],["02045",6]]},
  {name:"Суп с гречкой и курицей",group:"Супы",items:[["20009",45],["05062",150],["11352",120],["11124",60],["11282",40]]},
  {name:"Томатный суп с рисом и говядиной — вариант харчо",group:"Супы",items:[["13364",170],["20444",55],["11529",180],["11282",55],["11215",8],["12155",25]]},
  {name:"Шурпа с говядиной — домашний вариант",group:"Супы",items:[["13364",180],["11352",200],["11124",90],["11282",65],["11529",130]]},
  {name:"Суп из красной чечевицы с чесноком и томатом",group:"Супы",items:[["16144",85],["11549",120],["11215",7],["11282",50],["04053",10]]},
  {name:"Окрошка на кефире с редькой и яйцом — вариант",group:"Супы",items:[["01289",240],["11430",60],["11205",100],["01129",50],["02045",6]]},
  {name:"Крем-суп из цветной капусты с молоком",group:"Супы",items:[["11135",280],["01077",120],["11352",90],["11282",45],["04053",6]]},
  {name:"Драники без муки — домашняя заготовка",group:"Горячее",items:[["11352",400],["11282",60],["01123",50],["04053",15]]},
  {name:"Картофельные зразы с грибами — вариант",group:"Горячее",items:[["11367",300],["11260",150],["11282",45],["01123",50],["18079",25],["04053",12]]},
  {name:"Перец, фаршированный говядиной и рисом — вариант",group:"Горячее",items:[["11821",220],["23562",140],["20445",120],["11282",45],["11549",80]]},
  {name:"Ленивые голубцы с индейкой — вариант",group:"Горячее",items:[["05665",180],["11109",220],["20445",130],["11282",50],["11549",100],["04053",8]]},
  {name:"Рис с бараниной и морковью — вариант плова",group:"Горячее",items:[["17009",180],["20444",100],["11124",110],["11282",60],["11215",10],["04053",14]]},
  {name:"Домашний лагман с говядиной — вариант",group:"Горячее",items:[["20120",85],["13364",150],["11430",90],["11529",130],["11821",100],["11282",50],["11215",6]]},
  {name:"Говядина с лапшой и луком — вариант бешбармака",group:"Горячее",items:[["13364",160],["20120",85],["11282",90]]},
  {name:"Долма из виноградных листьев с говядиной — вариант",group:"Горячее",items:[["11974",65],["23562",150],["20445",85],["11282",40],["02045",8]]},
  {name:"Лобио из красной фасоли с орехом — вариант",group:"Горячее",items:[["16028",240],["12155",35],["11282",60],["11215",6],["11165",10],["04053",8]]},
  {name:"Аджапсандали — домашний вариант с баклажанами",group:"Горячее",items:[["11209",220],["11821",150],["11529",180],["11282",65],["11215",7],["11165",10],["04053",14]]},
  {name:"Чахохбили из куриной голени — вариант",group:"Горячее",items:[["05066",230],["11529",240],["11282",75],["11215",8],["11165",12],["04053",8]]},
  {name:"Свинина с квашеной капустой",group:"Горячее",items:[["10060",200],["11439",230],["11282",55],["04053",8]]},
  {name:"Гречневые котлеты с лисичками",group:"Горячее",items:[["20010",220],["11239",120],["01123",50],["11282",40],["18079",25],["04053",10]]},
  {name:"Треска под овощным маринадом — вариант",group:"Горячее",items:[["15015",190],["11124",110],["11282",70],["11549",90],["04053",12]]},
  {name:"Баклажаны с чесноком, кинзой и орехом",group:"Закуски",items:[["11209",230],["12155",45],["11215",6],["11165",10],["04053",12]]},
  {name:"Кабачковая икра с томатами — заготовка",group:"Закуски",items:[["11477",350],["11124",90],["11282",65],["11549",65],["04053",14]]},
  {name:"Свекольная икра с луком",group:"Закуски",items:[["11081",250],["11282",60],["11549",40],["04053",10]]},
  {name:"Яйца с горчицей и йогуртом — закуска",group:"Закуски",items:[["01129",150],["01116",35],["02046",7],["02045",5]]},
  {name:"Ржаные гренки с чесноком",group:"Закуски",items:[["18060",120],["11215",7],["04053",12]]},
  {name:"Сельдь под шубой — вариант с йогуртом",group:"Салаты",items:[["15041",90],["11081",140],["11367",120],["11125",75],["01129",50],["11282",20],["01287",75]]},
  {name:"Мимоза с сардинами — вариант с йогуртом",group:"Салаты",items:[["15088",95],["01129",100],["11367",120],["11125",70],["11282",25],["01287",80]]},
  {name:"Салат из редиса, огурца и яйца",group:"Салаты",items:[["11429",105],["11205",120],["01129",50],["01116",45],["02045",5]]},
  {name:"Ачичук — томаты с луком и острым перцем",group:"Салаты",items:[["11529",250],["11282",55],["11670",8]]},
  {name:"Огурцы, томаты и грецкие орехи — грузинский вариант",group:"Салаты",items:[["11205",150],["11529",180],["12155",30],["11215",5],["11165",8]]},
  {name:"Булгур с петрушкой и томатами — вариант табуле",group:"Салаты",items:[["20013",150],["11297",30],["11529",160],["11205",100],["09152",15],["04053",10]]},
  {name:"Красная капуста с яблоком и клюквой",group:"Салаты",items:[["11112",160],["09003",100],["09078",35],["04053",8]]},
  {name:"Пшённая каша с тыквой на молоке",group:"Завтрак",items:[["20032",180],["11422",120],["01077",110]]},
  {name:"Манная каша на молоке",group:"Завтрак",items:[["20066",45],["01077",250],["01001",7]]},
  {name:"Кукурузная каша с молоком и маслом",group:"Завтрак",items:[["20020",55],["01077",200],["01001",8]]},
  {name:"Рисово-пшённая каша «Дружба» — вариант",group:"Завтрак",items:[["20445",100],["20032",100],["01077",150],["01001",7]]},
  {name:"Омлет со шпинатом и фетой",group:"Завтрак",items:[["01123",100],["11457",65],["01019",40],["04053",6]]},
  {name:"Ленивые вареники из зернёного творога — вариант",group:"Завтрак",items:[["01015",220],["01123",50],["20081",55]]},
  {name:"Яблочная шарлотка — заготовка",group:"Десерты",items:[["09003",400],["01123",150],["20081",125],["19335",95]]},
  {name:"Морковная запеканка с яблоком и манкой",group:"Десерты",items:[["11125",220],["09003",150],["01123",100],["20066",40],["01077",85]]},
  {name:"Клюквенный коктейль с бананом на кефире",group:"Напитки",items:[["01289",220],["09078",55],["09040",70]]},
  {name:"Какао на молоке с сахаром",group:"Напитки",items:[["01077",220],["19165",9],["19335",10]]},
  {name:"Ягодный коктейль с малиной и смородиной на кефире",group:"Напитки",items:[["01289",250],["09302",70],["09083",50]]},
  {"name":"Кулеш с пшеном и свининой — вариант","group":"Супы","items":[["20031",75],["10060",150],["11352",180],["11282",60],["11124",60]]},
  {"name":"Молочный суп с вермишелью","group":"Супы","items":[["01077",350],["20120",50],["01001",5]]},
  {"name":"Капустняк с пшеном — вариант","group":"Супы","items":[["11439",200],["20031",45],["11352",150],["10060",120],["11282",50]]},
  {"name":"Гороховый суп с говядиной — вариант","group":"Супы","items":[["11305",200],["13364",130],["11352",150],["11124",60],["11282",45]]},
  {"name":"Куриный суп с домашними клёцками — вариант","group":"Супы","items":[["05062",150],["11352",120],["11124",70],["11282",40],["20081",50],["01123",50]]},
  {"name":"Капустный суп с индейкой","group":"Супы","items":[["11109",200],["05665",150],["11352",150],["11124",70],["11282",40]]},
  {"name":"Суп с фрикадельками из говядины и рисом","group":"Супы","items":[["23562",150],["20444",40],["11352",160],["11124",70],["11282",50]]},
  {"name":"Картофельный суп-пюре с шампиньонами","group":"Супы","items":[["11352",250],["11260",160],["01077",150],["11282",50],["01001",8]]},
  {"name":"Суп с фасолью и квашеной капустой","group":"Супы","items":[["16028",160],["11439",180],["11352",150],["11124",65],["11282",40]]},
  {"name":"Манты с говядиной и луком — заготовка","group":"Горячее","items":[["20081",180],["23562",240],["11282",150],["01123",50]]},
  {"name":"Хинкали с говядиной — домашняя заготовка","group":"Горячее","items":[["20081",180],["23562",240],["11282",80],["11165",10]]},
  {"name":"Пельмени с говядиной — домашняя заготовка","group":"Горячее","items":[["20081",200],["23562",230],["11282",65],["01123",50]]},
  {"name":"Вареники с картофелем и луком — заготовка","group":"Горячее","items":[["20081",180],["11367",250],["11282",80],["04053",12],["01123",50]]},
  {"name":"Вареники с вишней — заготовка","group":"Горячее","items":[["20081",180],["09063",250],["19335",25],["01123",50]]},
  {"name":"Вареники с зернёным творогом — заготовка","group":"Горячее","items":[["20081",180],["01015",250],["01123",50],["19335",10]]},
  {"name":"Хачапури с фетой — домашний вариант","group":"Горячее","items":[["20081",200],["01019",130],["01123",100],["01077",100],["01001",10]]},
  {"name":"Кутабы с зеленью и яйцом — вариант","group":"Горячее","items":[["20081",160],["11457",170],["11297",30],["11165",20],["01123",50],["04053",10]]},
  {"name":"Самса с бараниной — заготовка","group":"Горячее","items":[["20081",200],["17009",220],["11282",140],["01001",25]]},
  {"name":"Самса с тыквой — заготовка","group":"Горячее","items":[["20081",200],["11422",280],["11282",80],["01001",20]]},
  {"name":"Чебуреки с говядиной — домашняя заготовка","group":"Горячее","items":[["20081",180],["23562",220],["11282",90],["04053",25]]},
  {"name":"Капустные голубцы с говядиной — заготовка","group":"Горячее","items":[["11109",300],["23562",200],["20445",120],["11282",60],["11549",80]]},
  {"name":"Котлеты из индейки с овсяными хлопьями","group":"Горячее","items":[["05665",250],["08120",35],["01123",50],["11282",50],["04053",10]]},
  {"name":"Котлеты рыбные из трески — вариант","group":"Горячее","items":[["15015",250],["01123",50],["18079",40],["11282",50],["04053",10]]},
  {"name":"Картофельная запеканка с говядиной","group":"Горячее","items":[["11367",350],["23562",200],["11282",60],["01077",60],["01123",50]]},
  {"name":"Куриные отбивные в яичной панировке","group":"Горячее","items":[["05062",250],["01123",50],["18079",40],["04053",12]]},
  {"name":"Тефтели из индейки в томатном соусе","group":"Горячее","items":[["05665",220],["20445",90],["11282",50],["11549",100],["04053",8]]},
  {"name":"Говядина с черносливом и морковью","group":"Горячее","items":[["13364",200],["09291",50],["11124",100],["11282",55],["04053",10]]},
  {"name":"Дымляма с бараниной — домашний вариант","group":"Горячее","items":[["17009",180],["11352",200],["11109",160],["11124",90],["11282",70],["11529",150],["11821",100]]},
  {"name":"Картофель с бараниной и луком — вариант жаркого","group":"Горячее","items":[["17009",180],["11352",300],["11282",90],["04053",12]]},
  {"name":"Баклажаны с говяжьим фаршем и томатом","group":"Горячее","items":[["11209",250],["23562",160],["11529",150],["11282",50],["04053",10]]},
  {"name":"Гречка по-купечески со свининой — вариант","group":"Горячее","items":[["20009",100],["10060",150],["11124",90],["11282",50],["04053",10]]},
  {"name":"Оладьи на кефире — домашняя заготовка","group":"Завтрак","items":[["20081",160],["01289",250],["01123",50],["19335",15],["04053",15]]},
  {"name":"Тонкие блины на молоке — заготовка","group":"Завтрак","items":[["20081",160],["01077",300],["01123",100],["04053",12]]},
  {"name":"Драники с зернёным творогом — вариант","group":"Завтрак","items":[["11352",300],["01015",100],["01123",50],["20081",30],["04053",12]]},
  {"name":"Гречневая каша с молоком и маслом","group":"Завтрак","items":[["20010",200],["01077",120],["01001",8]]},
  {"name":"Манная каша с малиной","group":"Завтрак","items":[["20066",45],["01077",250],["09302",60]]},
  {"name":"Яичница с фасолью и томатом","group":"Завтрак","items":[["01123",100],["16050",100],["11529",100],["04053",6]]},
  {"name":"Салат из варёной свёклы и феты","group":"Салаты","items":[["11081",180],["01019",60],["12155",15],["04053",6]]},
  {"name":"Салат из моркови с яблоком и мёдом","group":"Салаты","items":[["11124",140],["09003",120],["19296",10]]},
  {"name":"Салат с красной фасолью и яйцом","group":"Салаты","items":[["16028",130],["01129",100],["11205",100],["11282",20]]},
  {"name":"Салат из капусты с огурцом и укропом","group":"Салаты","items":[["11109",160],["11205",120],["02045",6],["04053",8]]},
  {"name":"Салат из картофеля с солёным огурцом и луком","group":"Салаты","items":[["11367",180],["11941",80],["11282",35],["04053",8]]},
  {"name":"Пхали из шпината с орехами — вариант","group":"Закуски","items":[["11457",250],["12155",60],["11215",6],["11165",10]]},
  {"name":"Пхали из свёклы с орехами — вариант","group":"Закуски","items":[["11081",250],["12155",60],["11215",6],["11165",10]]},
  {"name":"Рулетики из баклажанов с фетой","group":"Закуски","items":[["11209",250],["01019",100],["11215",6],["04053",12]]},
  {"name":"Паштет из белой фасоли с чесноком","group":"Закуски","items":[["16050",250],["11215",6],["04053",15],["09152",10]]},
  {"name":"Медовик — упрощённая заготовка коржей и крема","group":"Десерты","items":[["20081",250],["19296",70],["01123",100],["01001",70],["01116",250],["19335",50]]},
  {"name":"Тыквенно-творожная запеканка — вариант","group":"Десерты","items":[["11422",220],["01015",250],["01123",100],["20066",40],["19335",15]]},
  {"name":"Рисовый пудинг с вишней","group":"Десерты","items":[["20445",220],["01077",100],["01123",50],["09063",100],["19335",15]]},
  {"name":"Кефир с черносливом","group":"Напитки","items":[["01289",250],["09291",35]]},
  {"name":"Молочный коктейль с малиной","group":"Напитки","items":[["01077",250],["09302",100],["19335",10]]},
  {"name":"Ржаной бутерброд с говядиной и огурцом","group":"Перекус","items":[["18060",65],["13364",75],["11205",50]]},
  {"name":"Гречка с курицей и огурцом","group":"Горячее","items":[["20010",180],["05064",120],["11205",100]]},
  {"name":"Гречка с яйцом и помидорами","group":"Завтрак","items":[["20010",160],["01129",100],["11529",100]]},
  {"name":"Перловка с яйцом и зеленью","group":"Горячее","items":[["20006",180],["01129",100],["02045",5],["04053",5]]},
  {"name":"Рис с треской и морковью","group":"Горячее","items":[["20445",180],["15016",140],["11125",80]]},
  {"name":"Рис с курицей и зелёным горошком","group":"Горячее","items":[["20445",160],["05064",120],["11813",90]]},
  {"name":"Картофель с индейкой и тушёной морковью","group":"Горячее","items":[["11367",180],["05665",140],["11125",80],["04053",6]]},
  {"name":"Булгур с белой фасолью и помидорами","group":"Горячее","items":[["20013",160],["16050",120],["11529",100],["04053",6]]},
  {"name":"Овсянка с яблоком и грецким орехом","group":"Завтрак","items":[["08121",180],["09003",100],["12155",15]]},
  {"name":"Овсянка с черносливом и молоком","group":"Завтрак","items":[["08121",180],["09291",30],["01077",80]]},
  {"name":"Рисовая каша с бананом","group":"Завтрак","items":[["20445",160],["01077",120],["09040",80]]},
  {"name":"Пшённая каша с черносливом","group":"Завтрак","items":[["20032",180],["01077",100],["09291",25]]},
  {"name":"Творог с бананом и миндалём","group":"Перекус","items":[["01015",180],["09040",100],["12061",15]]},
  {"name":"Творог с яблоком и мёдом","group":"Перекус","items":[["01015",180],["09003",100],["19296",8]]},
  {"name":"Творог с черникой и грецким орехом","group":"Перекус","items":[["01015",180],["09050",80],["12155",15]]},
  {"name":"Йогурт с бананом и черносливом","group":"Перекус","items":[["01116",170],["09040",80],["09291",25]]},
  {"name":"Кефир с яблоком","group":"Напитки","items":[["01289",250],["09003",120]]},
  {"name":"Кефир с малиной и бананом","group":"Напитки","items":[["01289",250],["09302",80],["09040",70]]},
  {"name":"Молочный коктейль с бананом и черникой","group":"Напитки","items":[["01077",250],["09040",80],["09050",70]]},
  {"name":"Ржаной бутерброд с курицей и помидором","group":"Перекус","items":[["18060",65],["05064",90],["11529",70]]},
  {"name":"Ржаной бутерброд с творогом и редисом","group":"Перекус","items":[["18060",65],["01015",90],["11429",60]]},
  {"name":"Ржаной бутерброд с фетой и огурцом","group":"Перекус","items":[["18060",65],["01019",60],["11205",70]]},
  {"name":"Салат из свёклы с яблоком","group":"Салаты","items":[["11081",160],["09003",100],["04053",6]]},
  {"name":"Салат из капусты с яблоком и морковью","group":"Салаты","items":[["11109",140],["09003",100],["11124",60],["04053",6]]},
  {"name":"Салат из огурца с зелёным горошком и яйцом","group":"Салаты","items":[["11205",130],["11813",90],["01129",100],["01116",40]]},
  {"name":"Салат из нута со свёклой и фетой","group":"Салаты","items":[["16057",120],["11081",130],["01019",50],["04053",6]]},
  {"name":"Салат из белой фасоли с морковью и огурцом","group":"Салаты","items":[["16050",140],["11124",60],["11205",100],["04053",6]]},
  {"name":"Картофельный салат с зелёным горошком","group":"Салаты","items":[["11367",180],["11813",90],["11282",25],["04053",6]]},
  {"name":"Салат из курицы с яблоком и огурцом","group":"Салаты","items":[["05064",120],["09003",100],["11205",100],["01116",45]]},
  {"name":"Салат из красной фасоли с помидорами и фетой","group":"Салаты","items":[["16028",140],["11529",130],["01019",50],["04053",6]]},
  {"name":"Свёкла с творогом и укропом","group":"Закуски","items":[["11081",150],["01015",100],["02045",5]]},
  {"name":"Суп с курицей и перловкой","group":"Супы","items":[["05062",150],["20005",45],["11352",130],["11124",60],["11282",40]]},
  {"name":"Картофельный суп с треской и молоком","group":"Супы","items":[["15015",150],["11352",180],["01077",150],["11282",40]]},
  {"name":"Суп с рисом и белой фасолью","group":"Супы","items":[["20444",40],["16050",150],["11124",60],["11282",40],["11529",100]]},
  {"name":"Капустный суп с грибами","group":"Супы","items":[["11109",180],["11260",120],["11352",120],["11124",60],["11282",40],["04053",5]]},
  {"name":"Суп-пюре из тыквы и моркови","group":"Супы","items":[["11422",250],["11124",80],["01077",120],["11282",40],["01001",5]]},
  {"name":"Крем-суп из брокколи с картофелем","group":"Супы","items":[["11091",200],["11352",120],["01077",150],["11282",40]]},
  {"name":"Суп из нута с томатами и шпинатом","group":"Супы","items":[["16057",150],["11529",150],["11457",70],["11282",40],["04053",5]]},
  {"name":"Свекольный суп с картофелем и яйцом","group":"Супы","items":[["11080",180],["11352",140],["11124",60],["11282",40],["01129",50],["04053",5]]},
  {"name":"Гречка с говядиной и грибами","group":"Горячее","items":[["20010",180],["13364",120],["11260",100],["11282",40],["04053",5]]},
  {"name":"Перловка с курицей и морковью","group":"Горячее","items":[["20006",180],["05064",120],["11125",80],["04053",5]]},
  {"name":"Рис с лососем и цветной капустой","group":"Горячее","items":[["20445",160],["15237",130],["11136",100]]},
  {"name":"Картофель с тушёной говядиной и капустой","group":"Горячее","items":[["11367",180],["13364",130],["11109",150],["04053",6]]},
  {"name":"Макароны с тунцом и помидорами","group":"Горячее","items":[["20121",180],["15121",100],["11529",100],["04053",5]]},
  {"name":"Макароны с белой фасолью и шпинатом","group":"Горячее","items":[["20121",180],["16050",120],["11457",80],["04053",5]]},
  {"name":"Булгур с индейкой и шампиньонами","group":"Горячее","items":[["20013",180],["05665",130],["11260",100],["04053",6]]},
  {"name":"Кускус с курицей и томатами","group":"Горячее","items":[["20029",170],["05064",120],["11529",100]]},
  {"name":"Гречка с нутом и морковью","group":"Горячее","items":[["20010",170],["16057",120],["11125",80],["04053",5]]},
  {"name":"Картофель с яйцом и тушёным шпинатом","group":"Горячее","items":[["11367",180],["01129",100],["11457",100],["04053",5]]},
  {"name":"Рис с шампиньонами и зелёным горошком","group":"Горячее","items":[["20445",180],["11260",100],["11813",80],["11282",40],["04053",5]]},
  {"name":"Тушёная капуста с белой фасолью","group":"Горячее","items":[["11109",200],["16050",120],["11124",60],["11282",40],["04053",7]]},
  {"name":"Омлет с кабачком и укропом","group":"Завтрак","items":[["01123",100],["11477",100],["02045",5],["01077",30],["04053",5]]},
  {"name":"Омлет с курицей и помидором","group":"Завтрак","items":[["01123",100],["05064",80],["11529",80],["04053",5]]},
  {"name":"Омлет с зелёным горошком","group":"Завтрак","items":[["01123",100],["11813",80],["01077",30],["04053",5]]},
  {"name":"Манная каша с яблоком","group":"Завтрак","items":[["20066",45],["01077",250],["09003",100]]},
  {"name":"Овсянка с тыквой и молоком","group":"Завтрак","items":[["08121",180],["11422",100],["01077",80]]},
  {"name":"Овсянка с грушей и миндалём","group":"Завтрак","items":[["08121",180],["09252",100],["12061",15]]},
  {"name":"Рисовая каша с яблоком и молоком","group":"Завтрак","items":[["20445",160],["09003",100],["01077",120]]},
  {"name":"Салат из свёклы с белой фасолью","group":"Салаты","items":[["11081",150],["16050",130],["11282",20],["04053",6]]},
  {"name":"Салат из огурцов с фетой и укропом","group":"Салаты","items":[["11205",180],["01019",60],["02045",5],["04053",5]]},
  {"name":"Салат с тунцом и белой фасолью","group":"Салаты","items":[["15121",100],["16050",120],["11529",100],["11282",20],["04053",5]]},
  {"name":"Салат из капусты с зелёным горошком","group":"Салаты","items":[["11109",150],["11813",100],["11205",80],["04053",6]]},
  {"name":"Салат из редиса с творогом и укропом","group":"Салаты","items":[["11429",130],["01015",150],["02045",5]]},
  {"name":"Салат с картофелем и тунцом","group":"Салаты","items":[["11367",160],["15121",100],["11205",80],["04053",5]]},
  {"name":"Салат из помидоров с яйцом и йогуртом","group":"Салаты","items":[["11529",150],["01129",100],["01116",50],["02045",5]]},
  {"name":"Ржаной бутерброд с тунцом и огурцом","group":"Перекус","items":[["18060",65],["15121",80],["11205",50]]},
  {"name":"Ржаной бутерброд с яйцом и помидором","group":"Перекус","items":[["18060",65],["01129",100],["11529",70]]},
  {"name":"Творог с грушей и грецким орехом","group":"Перекус","items":[["01015",180],["09252",100],["12155",15]]},
  {"name":"Йогурт с яблоком и миндалём","group":"Перекус","items":[["01116",180],["09003",100],["12061",15]]},
  {"name":"Кефир с грушей","group":"Напитки","items":[["01289",250],["09252",120]]},
  {"name":"Печёная груша с творогом","group":"Десерты","items":[["09252",180],["01015",100],["19296",5]]},
];
function recipeStarterGroups(query="",category="",guidedOnly=false) {
  const words=C.normalize(query).split(/\s+/).filter(Boolean);
  const groups=new Map();
  recipeStarters.forEach((starter,index)=>{
    const name=C.normalize(starter.name);
    if(!words.every(word=>name.includes(word))||(category&&starter.group!==category)||(guidedOnly&&!Plan.kitchenGuide(starter.name)))return;
    if(!groups.has(starter.group))groups.set(starter.group,[]);
    groups.get(starter.group).push({starter,index});
  });
  if(!groups.size)return '<p class="notice">Подходящих идей для блюд нет.</p>';
  return [...groups].map(([group,entries])=>`<details ${words.length||category||guidedOnly?"open":""}><summary>${esc(group)} · ${entries.length}</summary>${entries.map(({starter,index})=>`<button class="btn secondary full" data-action="recipe-starter" data-index="${index}">${esc(starter.name)}${Plan.kitchenGuide(starter.name)?" · около "+num(Plan.kitchenGuide(starter.name).minutes)+" мин":""}</button>`).join("")}</details>`).join("");
}
function recipeStarterCards() {
  return `<details class="food-details"><summary>Заготовки рецептов · ${recipeStarters.length}</summary>
    <p class="muted">Это идеи для рецептов, которые можно изменить под себя. Проверьте, какие продукты указаны — сырые или готовые, — и уточните состав, воду, соль и вес готового блюда.</p>
    <label>Найти идею для блюда<input type="search" id="recipeStarterSearch" placeholder="Например, борщ или драники"></label>
    <div class="grid"><label>Категория<select id="recipeStarterCategory"><option value="">Все категории</option>${[...new Set(recipeStarters.map(r=>r.group))].map(group=>`<option value="${esc(group)}">${esc(group)}</option>`).join("")}</select></label><label class="row wrap"><input type="checkbox" id="recipeStarterGuided"> Только с инструкциями</label></div><div id="recipeStarterGroups">${recipeStarterGroups()}</div></details>`;
}
let recipesFilter={query:"",favorites:false};
let recipePlanId=null;
let recipeStarterRequest=0;
// Personal library: derive usage once per committed diary snapshot.
let recipeUsageCache;
function recipeUsage(state,asOf){
  if(recipeUsageCache?.state===state&&recipeUsageCache.asOf===asOf)return recipeUsageCache.usage;
  const usage=new Map((state.recipes||[]).map(r=>[r.id,{dates:new Set(),last:""}]));
  for(const {date,product} of state.food){
    const row=usage.get(product.id);
    if(!row||date>asOf)continue;
    row.dates.add(date);if(date>row.last)row.last=date;
  }
  recipeUsageCache={state,asOf,usage};return usage;
}
function recipeCards() {
  const query=C.normalize(recipesFilter.query),usage=recipeUsage(S,today()),favorites=new Set(S.favorites);
  const recipes=(S.recipes||[]).filter(recipe=>
    (!recipesFilter.favorites||favorites.has(recipe.id))&&
    (!query||C.normalize(recipe.name).includes(query)||recipe.items.some(item=>C.normalize(item.product.name).includes(query))));
  if(!recipes.length)return '<p class="notice">Подходящих рецептов пока нет.</p>';
  recipes.sort((a,b)=>Number(favorites.has(b.id))-Number(favorites.has(a.id))||
    (usage.get(b.id)?.last||"").localeCompare(usage.get(a.id)?.last||"")||
    a.name.localeCompare(b.name,"ru"));
  const diary=familyHasModule("nutrition"),kitchen=familyHasModule("kitchen");
  return recipes.map(recipe=>{
    const favorite=favorites.has(recipe.id),stats=usage.get(recipe.id);
    const product=recipeCalc(recipe).product;
    const serving=product.portion,energy=product.k===null?null:product.k*serving/100;
    const organic=typeof orbitOrganic==="function"&&orbitOrganic();
    const nutrients=organic?`<div class="organic-recipe-nutrients">${[["Б",product.p],["Ж",product.f],["У",product.c]].map(([label,value])=>`<span>${label} <b>${fmt(Number.isFinite(value)&&Number.isFinite(serving)?value*serving/100:null,1)}</b> г</span>`).join("")}</div>`:"";
    return `<article class="entry family-recipe-card${organic?" organic-recipe-card":""}"><div class="row between wrap"><div class="grow"><b>${esc(recipe.name)}</b>
      <p class="muted">Порция ${num(serving,1)} г · ${fmt(energy,1)} ккал</p>
      ${Number.isInteger(recipe.prepMinutes)?`<p class="muted">Около ${num(recipe.prepMinutes)} мин</p>`:""}
      ${stats?.last?`<p class="muted">В дневнике: ${stats.dates.size} дн. · ${dateLabel(stats.last)}</p>`:""}</div>
      <button class="iconbtn" data-action="recipe-star" data-id="${esc(recipe.id)}" aria-label="В избранном: ${esc(recipe.name)}" aria-pressed="${favorite}">${favorite?"★":"☆"}</button></div>
      ${nutrients}<div class="row wrap family-recipe-actions">${diary?`<button class="btn" data-action="addcustom" data-id="${esc(recipe.id)}" aria-label="Добавить в дневник">В дневник</button>`:""}${kitchen?`<button class="btn secondary" data-action="recipe-plan" data-id="${esc(recipe.id)}">В план</button>`:""}</div>
      <details class="food-details family-recipe-more"><summary>Состав и действия</summary><p class="muted">${fmt(product.k,1)} ккал/100 г · ${recipe.items.length} ингредиентов</p><p>${esc(recipe.items.slice(0,5).map(item=>item.product.name).join(", "))}${recipe.items.length>5?" и ещё "+(recipe.items.length-5):""}</p>
      ${recipe.instructions?`<h3>Приготовление</h3><ol>${recipe.instructions.split(/\n+/).filter(Boolean).map(step=>`<li>${esc(step)}</li>`).join("")}</ol>`:""}
      <div class="row wrap"><button class="btn plain" data-action="recipe-edit" data-id="${esc(recipe.id)}" aria-label="Редактировать">Изменить</button><button class="btn plain" data-action="recipe-duplicate" data-id="${esc(recipe.id)}" aria-label="Копировать рецепт">Копия</button></div></details></article>`;
  }).join("");
}
const kitchenQuickIngredients=["Яйца","Курица","Картофель","Помидоры","Огурцы","Морковь","Лук","Рис","Гречка","Макароны","Молоко","Творог","Сыр","Шампиньоны"];
function kitchenDailyRemaining(){
  const hasRecords=recorded(day);
  return Plan.kitchenRemaining(goalsAt(day),hasRecords?totals(day):null,hasRecords);
}
function kitchenDailySummary(){
  if(!familyHasModule("nutrition"))return "";
  const r=kitchenDailyRemaining(),labels={k:"Калории",p:"Белки",f:"Жиры",c:"Углеводы"};
  const show=(key,row)=>{
    if(row.status==="no-target")return "Цель не задана";
    if(row.status==="no-records")return "Нет записей";
    if(row.status==="unknown")return "Недостаточно данных";
    const unit=key==="k"?" ккал":" г";
    if(row.status==="above")return "Сверх цели "+num(Math.abs(row.value),1)+unit;
    if(row.status==="met")return "Цель достигнута";
    return "Осталось "+num(row.value,1)+unit;
  };
  const usable=r.k.status==="remaining"&&Math.floor(r.k.value)>=1&&day===today();
  return '<section class="entry"><h3>Ориентиры дня · '+esc(dateLabel(day))+'</h3><div class="grid">'+Object.entries(r).map(([key,row])=>'<div><small class="muted">'+labels[key]+'</small><p>'+show(key,row)+'</p></div>').join("")+'</div>'+
  (usable?'<button class="btn secondary full" type="button" data-kitchen-remaining>Подобрать в пределах остатка калорий</button>':"")+
  '<p class="muted">По записанному дневнику. Это ориентир для поиска, не предписание ограничивать питание. '+(day!==today()?"Автоподстановка доступна только на сегодня.":"")+'</p></section>';
}
function recipeIngredientFinder(){
  return '<details class="food-details" data-orbit-remember="kitchen-ingredients"><summary>Что приготовить из того, что есть?</summary><form id="recipeIngredientForm"><p class="muted">Выберите продукты или перечислите через запятую. Не нужно вести список запасов: продукты используются только для этого поиска.</p>'+kitchenDailySummary()+'<label>Продукты дома<input name="ingredients" maxlength="500" placeholder="Рис, яйца, помидоры"></label><div class="row wrap" aria-label="Быстрый выбор продуктов">'+kitchenQuickIngredients.map(name=>'<button class="btn secondary" type="button" data-kitchen-ingredient="'+esc(name)+'" aria-pressed="false">'+esc(name)+'</button>').join("")+'</div><div class="grid"><label>Калории на порцию, до<input name="maxEnergy" type="number" min="1" max="10000" step="1" inputmode="numeric" placeholder="Любые"></label><label>Белок на порцию, от (г)<input name="minProtein" type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="Любой"></label></div><label>Время приготовления, до (мин)<input name="maxMinutes" type="number" min="1" max="240" step="1" inputmode="numeric" placeholder="Любое"></label><label>Сортировка<select name="sort"><option value="match">По совпадению продуктов</option><option value="energy">Меньше калорий</option><option value="protein">Больше белка</option></select></label><div class="row wrap"><button class="btn secondary" type="submit">Подобрать блюда</button><button class="btn plain" type="button" data-kitchen-clear>Очистить</button></div></form><div id="recipeIngredientResults" aria-live="polite"></div></details>';
}
function recipeIngredientResults(recipes,query,limited=false,mode="all",options={}){
  const hasTerms=Plan.ingredientTerms(query).length>0;
  const matches=Plan.kitchenMatches(recipes,query,options),filtered=Plan.filterRecipeMatches(matches,hasTerms?mode:"all"),rows=filtered.slice(0,20);
  const nutrition=r=>r.nutrition?'<p class="muted">'+fmt(r.nutrition.k,1)+' ккал · Б '+fmt(r.nutrition.p,1)+' / Ж '+fmt(r.nutrition.f,1)+' / У '+fmt(r.nutrition.c,1)+' г · '+(r.kind==="starter"?"на заготовку (1 расчётная порция)":"на порцию")+'</p>':"";
  const guide=r=>r.guide?'<p class="muted">Около '+num(r.guide.minutes)+' мин</p>':"";
  const coverage=r=>hasTerms?'<small>'+r.found.length+' из '+(r.found.length+r.missing.length)+'</small>':"";
  const ingredients=r=>hasTerms?'<progress max="'+(r.found.length+r.missing.length)+'" value="'+r.found.length+'" aria-label="Совпадение названий ингредиентов"></progress><p class="muted">Совпало: '+esc(r.found.join(", "))+'</p><p>'+(r.missing.length?'Не указаны: '+esc(r.missing.join(", ")):"Все названия ингредиентов совпали")+'</p>':'<p class="muted">Состав: '+esc(r.ingredients.join(", "))+'</p>';
  return (limited?'<p class="muted">Некоторые идеи недоступны: в каталоге не хватает ингредиентов.</p>':"")+
    (hasTerms?'<div class="row wrap" aria-label="Фильтр блюд">'+[["all","Все",matches.length],["complete","Полные совпадения",Plan.filterRecipeMatches(matches,"complete").length],["near","До 2 недостающих",Plan.filterRecipeMatches(matches,"near").length]].map(([key,label,count])=>'<button type="button" class="btn secondary" data-kitchen-filter="'+key+'" aria-pressed="'+(mode===key)+'">'+label+' · '+count+'</button>').join("")+'</div>':"")+
    (filtered.length>20?'<p class="muted">Показано 20 из '+filtered.length+' вариантов.</p>':"")+
    (rows.length?rows.map(r=>'<article class="entry"><div class="row between wrap"><b>'+esc(r.name)+'</b>'+coverage(r)+'</div>'+nutrition(r)+guide(r)+ingredients(r)+'<button type="button" class="btn secondary full" '+(r.kind==="starter"?'data-action="recipe-starter" data-index="'+r.index+'"':'data-action="recipe-edit" data-id="'+esc(r.id)+'"')+'>Открыть состав</button></article>').join(""):'<p class="notice">Нет блюд по этим условиям. Попробуйте изменить продукты или ограничения.</p>')+
    '<p class="muted">Пищевая ценность и время расчётные; блюда с неизвестным показателем исключаются из соответствующего фильтра. Время не включает подготовку уже готовых ингредиентов. Проверяются названия, а не количество, срок годности или состояние продуктов. Состав и ограничения питания проверьте перед приготовлением.</p>';
}
function syncKitchenIngredients(form){
  const terms=Plan.ingredientTerms(form.elements.ingredients.value);
  for(const button of form.querySelectorAll("[data-kitchen-ingredient]"))button.setAttribute("aria-pressed",String(terms.includes(C.normalize(button.dataset.kitchenIngredient))));
}
function resetKitchenResults(form){
  syncKitchenIngredients(form);
  const host=document.getElementById("recipeIngredientResults");
  if(host){host.recipeSearchToken=Symbol();host.recipeSearchData=null;host.textContent="";}
}
document.addEventListener("input",event=>{
  if(event.target.form?.id==="recipeIngredientForm")resetKitchenResults(event.target.form);
});
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-kitchen-ingredient],[data-kitchen-clear],[data-kitchen-filter],[data-kitchen-remaining]");
  if(!button)return;
  const form=document.getElementById("recipeIngredientForm");
  if(!form)return;
  if(button.hasAttribute("data-kitchen-remaining")){
    const r=kitchenDailyRemaining().k;
    if(day!==today()||!familyHasModule("nutrition")||r.status!=="remaining"||Math.floor(r.value)<1)return;
    form.elements.maxEnergy.value=String(Math.min(10000,Math.floor(r.value)));
    resetKitchenResults(form);
    form.requestSubmit();
    return;
  }
  if(button.hasAttribute("data-kitchen-filter")){
    const host=document.getElementById("recipeIngredientResults"),data=host?.recipeSearchData;
    if(data)host.innerHTML=recipeIngredientResults(data.recipes,data.query,data.limited,button.dataset.kitchenFilter,data.options);
    return;
  }
  if(button.hasAttribute("data-kitchen-clear"))form.reset();else form.elements.ingredients.value=Plan.toggleIngredient(form.elements.ingredients.value,button.dataset.kitchenIngredient);
  resetKitchenResults(form);
});
document.addEventListener("submit",async event=>{
  const form=event.target;
  if(form.id!=="recipeIngredientForm")return;
  event.preventDefault();
  const host=document.getElementById("recipeIngredientResults"),query=form.elements.ingredients.value;
  if(!host)return;
  const token=Symbol();host.recipeSearchToken=token;host.recipeSearchData=null;
  const options={maxEnergy:form.elements.maxEnergy.valueAsNumber,minProtein:form.elements.minProtein.valueAsNumber,maxMinutes:form.elements.maxMinutes.valueAsNumber,sort:form.elements.sort.value};
  if(!Plan.ingredientTerms(query).length&&!Number.isFinite(options.maxEnergy)&&!Number.isFinite(options.minProtein)&&!Number.isFinite(options.maxMinutes)){host.textContent="Укажите продукт, пищевую ценность или время приготовления.";return;}
  host.textContent="Подбираем блюда…";
  const catalog=new Map(C.products.map(p=>[p.sourceId,p]));
  if(recipeStarters.some(r=>r.items.some(([id])=>!catalog.has(id)))){
    try{for(const p of await SytoArchive.load())catalog.set(p.sourceId,p);}catch{}
  }
  if(!host.isConnected||host.recipeSearchToken!==token)return;
  const saved=(S.recipes||[]).map(r=>({kind:"saved",id:r.id,name:r.name,ingredients:r.items.map(i=>i.product.name),nutrition:Plan.kitchenNutrition(r.items,r.servings),guide:Number.isInteger(r.prepMinutes)?{minutes:r.prepMinutes}:null}));
  const starters=recipeStarters.flatMap((r,index)=>r.items.every(([id])=>catalog.has(id))?[{kind:"starter",index,name:r.name,ingredients:r.items.map(([id])=>catalog.get(id).name),nutrition:Plan.kitchenNutrition(r.items.map(([id,grams])=>({product:catalog.get(id),grams})),1),guide:Plan.kitchenGuide(r.name)}]:[]);
  const data={recipes:[...saved,...starters],query,options,limited:starters.length!==recipeStarters.length};
  host.recipeSearchData=data;
  host.innerHTML=recipeIngredientResults(data.recipes,data.query,data.limited,"all",options);
});
document.addEventListener("click",event=>{
  if(!event.target.closest('[data-action="summit-recipes"]'))return;
  const search=document.getElementById("recipeStarterSearch");
  if(!search)return;
  search.closest("details").open=true;
  search.focus({preventScroll:true});
  search.scrollIntoView({block:"center"});
});
function recipesPanel() {
  const organic=typeof orbitOrganic==="function"&&orbitOrganic();
  const intro=organic?`<button type="button" class="summit-kitchen" data-action="summit-recipes"><small>Идеи для блюд · ${num(recipeStarters.length)}</small><strong>Что приготовить?</strong><span>Выбрать рецепт ${icon("right")}</span></button>`:"";
  return `<section class="card evo-section${organic?" organic-kitchen":""}" id="food-recipes" tabindex="-1">${intro}<div class="row between"><h2>Мои рецепты</h2><button class="btn secondary" data-action="recipe-new">Создать</button></div>
    ${S.recipes?.length?`<label>Найти рецепт или ингредиент<input type="search" id="recipeLibrarySearch" value="${esc(recipesFilter.query)}"></label><button class="btn secondary" data-action="recipe-stars-only" aria-pressed="${recipesFilter.favorites}">Только избранное</button><div id="recipeLibraryCards">${recipeCards()}</div>`:'<p class="notice">Сохраните состав блюда и вес после приготовления.</p>'}${recipeIngredientFinder()}${recipeStarterCards()}</section>`;
}
function scaleRecipeDraft(form) {
  const original=recipeData();
  const servings=Number(form.elements.batchServings.value);
  if (!validRecipe(original) || !Number.isInteger(servings) || !finite(servings,1,1000)) {
    notify("Укажите ингредиенты, готовый вес, исходное и новое число порций."); return;
  }
  const factor=servings/original.servings;
  const cooked=Math.round(original.cooked*factor*10)/10;
  const items=original.items.map(({product,grams})=>({product,grams:Math.round(grams*factor*1000)/1000}));
  if (!validRecipe({...original,cooked,servings,items})) {
    notify("Готовый вес или количество ингредиента вышли за пределы формы."); return;
  }
  recipeDraft=items;
  recipeReplacement();
  form.elements.cooked.value=String(cooked);
  form.elements.servings.value=String(servings);
  form.querySelector("#recipeYieldNote").textContent="Расчётный вес после масштабирования: "+num(cooked,1)+" г. После приготовления сверьте его с фактическим весом.";
  form.elements.batchServings.value="";
  drawRecipe();
}
function refreshRecipeStarterGroups(){
  const host=$("#recipeStarterGroups");if(!host)return;
  host.innerHTML=recipeStarterGroups($("#recipeStarterSearch")?.value||"",$("#recipeStarterCategory")?.value||"",!!$("#recipeStarterGuided")?.checked);
}
document.addEventListener("change",event=>{if(["recipeStarterCategory","recipeStarterGuided"].includes(event.target.id))refreshRecipeStarterGroups();});
document.addEventListener("input",event=>{
  if(event.target.id==="recipeStarterSearch"){
    refreshRecipeStarterGroups();
    return;
  }
  if(event.target.id!=="recipeLibrarySearch")return;
  recipesFilter.query=event.target.value;
  $("#recipeLibraryCards").innerHTML=recipeCards();
});
document.addEventListener("click",async event=>{
  const button=event.target.closest("button");
  const action=button?.dataset.action;
  if(action==="recipe-starter"){
    const starter=recipeStarters[Number(button.dataset.index)];
    if(!starter)return;
    const request=++recipeStarterRequest;
    const ingredients=new Map(C.products.map(product=>[product.sourceId,product]));
    if(starter.items.some(([id])=>!ingredients.has(id))){
      try{
        const archive=await SytoArchive.load();
        for(const product of archive)ingredients.set(product.sourceId,product);
      }catch{
        if(request===recipeStarterRequest&&button.isConnected)notify("Не удалось загрузить справочник ингредиентов. Попробуйте ещё раз.");
        return;
      }
    }
    if(request!==recipeStarterRequest||!button.isConnected)return;
    const items=starter.items.map(([id,grams])=>({product:ingredients.get(id),grams}));
    if(items.some(item=>!item.product)){notify("Справочная позиция недоступна.");return;}
    recipeForm({name:starter.name,servings:1,items:items.map(item=>({...item,product:C.snapshot(item.product)}))},false,Plan.kitchenGuide(starter.name));
  }
  if(action==="recipe-scale"&&button.form?.id==="recipeForm")scaleRecipeDraft(button.form);
  if(action==="recipe-stars-only"){
    recipesFilter.favorites=!recipesFilter.favorites;
    button.setAttribute("aria-pressed",String(recipesFilter.favorites));
    $("#recipeLibraryCards").innerHTML=recipeCards();
  }
  if(action==="recipe-star"&&S.recipes?.some(recipe=>recipe.id===button.dataset.id)){
    const id=button.dataset.id;
    if(await change(state=>{
      state.favorites=state.favorites.includes(id)? state.favorites.filter(value=>value!==id) : [...state.favorites,id];
    })){
      const cards=$("#recipeLibraryCards");
      if(!cards)return;
      cards.innerHTML=recipeCards();
      cards.querySelectorAll('[data-action="recipe-star"]').forEach(control=>{if(control.dataset.id===id)control.focus({preventScroll:true});});
    }
  }
  if(action==="recipe-plan"&&S.recipes?.some(recipe=>recipe.id===button.dataset.id)){
    recipePlanId=button.dataset.id;
    openSheet("Добавить рецепт в план", `<form id="recipePlanForm">
      <label>Дата<input name="date" type="date" min="${today()}" value="${day>=today()?day:today()}" required></label>
      ${mealSelect(mealGuess())}<button class="btn full">Открыть приём пищи</button></form>`);
  }
});
document.addEventListener("submit",event=>{
  const form=event.target;
  if(form.id!=="recipePlanForm")return;
  event.preventDefault();
  const {date,meal}=Object.fromEntries(new FormData(form));
  const product=S.custom.find(item=>item.id===recipePlanId&&item.source==="Мой рецепт");
  if(!product||!validDate(date)||date<today()||!MEALS.includes(meal))return;
  const slot=planState().slots.find(item=>item.id===Plan.slotId(date,meal));
  if(slot?.logged){notify("Этот план уже внесён в дневник. Выберите другой приём.");return;}
  foodPicker(meal,product,false,{date,meal,slot});
  if(slot){
    cart.push(newFoodItem(product));
    renderCart();
  }
});

document.addEventListener("click",async event=>{
  const button=event.target.closest('[data-action="load-brand-extra"]');
  if(!button||button.disabled)return;
  const form=button.closest("form");
  button.disabled=true;
  button.textContent="Подключаем дополнительные этикетки…";
  try{
    const rows=await SytoBrands.loadUsdaExtra();
    if(!form.isConnected)return;
    button.textContent="Подключено "+num(rows.length)+" этикеток рынка США";
    if(form.id==="batchForm")filterFood(form.querySelector("#foodSearch").value);
    if(form.id==="recipeForm")recipeSearch(form.querySelector("#recipeSearch").value);
  }catch{
    button.disabled=false;
    button.textContent="Дополнительные этикетки USDA · США";
    if(form.isConnected)notify("Дополнительный пакет пока недоступен.");
  }
});

const archiveAttempts=new WeakSet();
function primaryCatalogReady(){
  return SytoArchive.current().length>0&&SytoFoodPacks.ready()&&SytoBrands.ready();
}
function updateArchiveButton(){
  const button=document.querySelector('#batchForm [data-action="load-archive"],#recipeForm [data-action="load-archive"]');
  if(!button)return;
  if(primaryCatalogReady()&&SytoBrands.usdaReady()){
    button.disabled=true;button.hidden=true;
    button.title="Основные локальные справочники подключены";
  }
}
function refreshCatalogForm(form){
  if(!form.isConnected)return;
  if(form.id==="batchForm")filterFood(form.querySelector("#foodSearch").value);
  if(form.id==="recipeForm")recipeSearch(form.querySelector("#recipeSearch").value);
}
async function loadArchiveForForm(form,manual){
  if(!form||(primaryCatalogReady()&&SytoBrands.usdaReady())||(!manual&&archiveAttempts.has(form)))return;
  const button=form.querySelector('[data-action="load-archive"]');
  if(!button||button.disabled)return;
  archiveAttempts.add(form);
  button.hidden=false;button.disabled=true;button.textContent="Загружаем локальный каталог…";
  try{
    // Regional retail and general food references become searchable independently
    // of the much larger imported retail collection.
    const publish=promise=>Promise.resolve(promise).then(value=>{refreshCatalogForm(form);return value;});
    const primary=await Promise.allSettled([publish(SytoBrands.load()),publish(SytoArchive.load()),publish(SytoFoodPacks.load())]);
    if(!form.isConnected)return;
    button.textContent="Подключаем остальные справочники…";
    const international=await Promise.allSettled([SytoBrands.loadUsda()]);
    if(!form.isConnected)return;
    refreshCatalogForm(form);
    if([...primary,...international].some(r=>r.status==="rejected"))throw Error("incomplete catalog");
    updateArchiveButton();
  }catch{
    if(!form.isConnected)return;
    button.hidden=false;button.disabled=false;button.textContent="Повторить загрузку каталога";
    if(manual)notify("Часть каталога недоступна. Повторите после первого запуска с интернетом.");
  }
}
document.addEventListener("click",event=>{
  const button=event.target.closest('button[data-action="load-archive"]');
  if(button)loadArchiveForForm(button.closest("form"),true);
});


document.addEventListener("click",event=>{
  const action=event.target.closest("#batchForm button")?.dataset.action;
  if(action==="allfoodfilter"||action==="resetfoodfilter"||action==="resetfoodempty"){
    foodMode="all";
    if(action==="resetfoodfilter"||action==="resetfoodempty"){
      foodCategory23="all";
      $("#foodCategory23").value="all";
      $("#foodSearch").value="";
    }
    filterFood($("#foodSearch").value);
  }
  if(action==="food-show-more"){
    const results=$("#foodList").searchResults;
    if(results){mealSearchLimit+=12;renderFoodSearch($("#foodSearch").value,results);}
  }
  if(action==="cart-review"){
    if($("#batchForm").dataset.stage==="review"){
      $("#batchForm [data-diary-search]").click();return;
    }
    diaryStage("review");
    const heading=$("#cartHeading");
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start",behavior:"auto"});
  }
});

document.addEventListener("change", (event) => {
  if (event.target.name !== "meal" || event.target.form?.id !== "batchForm") return;
  cartTotals();
});


function recipeReplacement(index=-1){
  recipeReplaceIndex=Number.isInteger(index)&&recipeDraft[index]?index:-1;
  const hint=$("#recipeReplaceHint");
  if(!hint)return;
  hint.hidden=recipeReplaceIndex<0;
  if(recipeReplaceIndex>=0){
    hint.querySelector("span").textContent="Заменить: "+recipeDraft[recipeReplaceIndex].product.name+". Выберите новый ингредиент.";
    $("#recipeSearch").value="";
    recipeSearch("");
    $("#recipeSearch").focus();
    $("#recipeSearch").scrollIntoView({block:"center",behavior:"auto"});
  }else if($("#recipeSearch")){recipeSearch($("#recipeSearch").value);}
}
function selectRecipeIngredient(product){
  if(!product||product.source==="Мой рецепт")return;
  if(recipeReplaceIndex>=0){
    const old=recipeDraft[recipeReplaceIndex];
    if(!old){recipeReplacement();return;}
    const next=newFoodItem(product);
    const sameUnit=Food.baseUnit(old.product)===Food.baseUnit(product);
    // Retain base amount only when units are comparable; do not infer density.
    next.grams=sameUnit&&finite(old.grams,1,5000)?old.grams:0;
    recipeDraft[recipeReplaceIndex]=next;
    recipeReplacement();
    drawRecipe();
    if(!next.grams)notify("Укажите количество нового ингредиента.");
  }else if(recipeDraft.length<100){
    recipeDraft.push(newFoodItem(product));
    drawRecipe();
  }
}
function recipeStillCurrent(){
  return !recipeId||Plan.sameSlot(recipeOriginal,(S.recipes||[]).find(r=>r.id===recipeId));
}

// Swipe is a shortcut to the existing portion editor, never a delete or save action.
let atelierFoodSwipe=null,atelierOpenFoodRow=null,atelierFoodClickBlock=null;
function atelierSetFoodRow(row,open){
  if(!row)return;
  row.style.removeProperty("--atelier-swipe-x");
  row.classList.remove("is-food-dragging");
  row.classList.toggle("is-food-open",open);
  const reveal=row.querySelector(".atelier-food-reveal");
  const button=reveal?.querySelector("button");
  if(reveal)reveal.inert=!open;
  if(button)button.tabIndex=open?0:-1;
  if(open)atelierOpenFoodRow=row;
  else if(atelierOpenFoodRow===row)atelierOpenFoodRow=null;
}
function atelierFoodSwipeResult(dx,dy,wasOpen){
  if(Math.abs(dx)<40||Math.abs(dx)<Math.abs(dy)*1.5)return wasOpen;
  return dx<0;
}
document.addEventListener("pointerdown",e=>{
  const face=e.target.closest(".atelier-food-face");
  if(!face||!e.isPrimary||e.pointerType==="mouse"||e.button!==0)return;
  const row=face.closest("[data-food-swipe]");
  if(atelierOpenFoodRow&&atelierOpenFoodRow!==row)atelierSetFoodRow(atelierOpenFoodRow,false);
  atelierFoodSwipe={id:e.pointerId,row,face,x:e.clientX,y:e.clientY,open:row.classList.contains("is-food-open"),drag:false};
});
document.addEventListener("pointermove",e=>{
  const g=atelierFoodSwipe;if(!g||g.id!==e.pointerId||!g.row.isConnected)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(!g.drag&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){atelierFoodSwipe=null;return;}
  if(!g.drag&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.5){
    g.drag=true;g.face.setPointerCapture?.(e.pointerId);g.row.classList.add("is-food-dragging");
  }
  if(g.drag)g.row.style.setProperty("--atelier-swipe-x",Math.max(-84,Math.min(0,(g.open?-84:0)+dx))+"px");
});
function atelierEndFoodSwipe(e,commit){
  const g=atelierFoodSwipe;if(!g||g.id!==e.pointerId)return;
  atelierFoodSwipe=null;
  if(!g.row.isConnected)return;
  if(g.drag){
    atelierSetFoodRow(g.row,commit?atelierFoodSwipeResult(e.clientX-g.x,e.clientY-g.y,g.open):g.open);
    if(commit)atelierFoodClickBlock={row:g.row,until:performance.now()+400};
  }
}
document.addEventListener("pointerup",e=>atelierEndFoodSwipe(e,true));
document.addEventListener("pointercancel",e=>atelierEndFoodSwipe(e,false));
document.addEventListener("click",e=>{
  if(atelierFoodClickBlock&&performance.now()<atelierFoodClickBlock.until&&e.target.closest(".atelier-food-face")?.closest("[data-food-swipe]")===atelierFoodClickBlock.row){
    atelierFoodClickBlock=null;e.preventDefault();e.stopImmediatePropagation();return;
  }
  if(atelierOpenFoodRow&&!e.target.closest("[data-food-swipe]")?.isSameNode(atelierOpenFoodRow))atelierSetFoodRow(atelierOpenFoodRow,false);
},true);
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&atelierOpenFoodRow){
    const row=atelierOpenFoodRow;atelierSetFoodRow(row,false);
    row.querySelector(".atelier-food-face")?.focus({preventScroll:true});
  }
});

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-atelier-portion]");if(!b||!singleFood||b.closest("#portionForm")===null)return;
  const editor=b.closest("#portionForm").querySelector('[data-measure-field="single"]');
  const input=editor?.querySelector("input"),select=editor?.querySelector("select");
  if(!input)return;
  const value=Number(b.dataset.atelierPortion);
  if(![50,100,150,200].includes(value))return;
  if(select)select.value=Food.baseUnit(singleFood.product);
  input.value=String(value);input.dispatchEvent(new Event("input",{bubbles:true}));
});

// Base units move in 10 g/ml increments; household units in one unit increments.
// Never silently convert or save a draft: the existing form remains the only commit path.
function atelierStepAmount(value,step,unit,base,factor){
  if(!Number.isFinite(value)||!Number.isFinite(factor)||factor<=0||![1,-1].includes(step))return null;
  const delta=unit===base?10:1, result=Math.round((value+step*delta)*1e6)/1e6;
  return result>0&&result*factor>=1&&result*factor<=5000&&result<=5000?result:null;
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-atelier-cart-step]");if(!b||!b.closest("#batchForm"))return;
  const row=cart[Number(b.dataset.cartIndex)],editor=b.closest(".atelier-cart-row")?.querySelector("[data-measure-field]");
  const input=editor?.querySelector("input");if(!row||!input)return;
  const base=Food.baseUnit(row.product),unit=editor.querySelector("select")?.value||base;
  const factor=Food.units(row.product).find(x=>x.id===unit)?.factor;
  if(!input.value.trim())return;
  const next=atelierStepAmount(Number(input.value),Number(b.dataset.atelierCartStep),unit,base,factor);
  if(next===null)return;
  input.value=String(next);input.dispatchEvent(new Event("input",{bubbles:true}));
});

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-history-portion]");if(!b||!b.closest("#batchForm"))return;
  const index=Number(b.dataset.cartIndex),row=cart[index],grams=Number(b.dataset.historyPortion);
  if(!row||!historicalPortions(S,row.product,cartDay,today()).includes(grams))return;
  row.grams=grams;delete row.quantity;
  const editor=b.closest(".atelier-cart-row")?.querySelector("[data-measure-field]");
  if(!editor)return;
  const unit=editor.querySelector("select"),input=editor.querySelector("input");
  if(unit)unit.value=Food.baseUnit(row.product);
  input.value=String(grams);
  input.setCustomValidity("");
  syncMealQuantity(index,editor);
  cartTotals();rememberScanDraft();
});

document.addEventListener("click",e=>{if(e.target.closest('#batchForm [data-action="undo-meal-replacement"]'))undoMealReplacement();});

/* Presets always set an explicit base unit (g or ml); no density conversion. */
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-cart-preset]");if(!b||!b.closest("#batchForm"))return;
  const row=cart[Number(b.dataset.cartIndex)],value=Number(b.dataset.cartPreset);
  const editor=b.closest(".atelier-cart-row")?.querySelector('[data-measure-field="cart"]');
  const input=editor?.querySelector("input"),select=editor?.querySelector("select");
  if(!row||!input||![50,100,150,200].includes(value))return;
  if(select)select.value=Food.baseUnit(row.product);
  input.value=String(value);
  input.dispatchEvent(new Event("input",{bubbles:true}));
  rememberScanDraft();
});
