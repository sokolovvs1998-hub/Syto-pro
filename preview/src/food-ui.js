"use strict";

const Food = window.SytoFoodDetail;
const Search = window.SytoSearch;
let searchState;
let exactBarcodeRows = [];
const exactBarcodeRequests = new WeakMap();
const cachedFoodCatalog = Search.catalogCache(product => category23(product));

function foodSearchState() {
  const archive = SytoArchive.current(), packs=SytoFoodPacks.current(), brands=SytoBrands.current(), local=SytoBrands.local(), usda=SytoBrands.usda(), international=SytoBrands.extra();
  const asOf=today();
  if (searchState?.state === S && searchState.archive === archive && searchState.packs===packs && searchState.brands===brands && searchState.local===local && searchState.usda===usda && searchState.international===international && searchState.exactBarcodeRows===exactBarcodeRows && searchState.asOf===asOf)
    return searchState;
  const catalog = cachedFoodCatalog(S.custom, FOODS, archive, packs, brands, local, usda, international, exactBarcodeRows);
  const recent = Search.recentEntries(S.food,asOf);
  searchState = {
    state: S,
    archive,
    packs,
    brands,
    local,
    usda,
    international,
    exactBarcodeRows,
    asOf,
    catalog,
    recent,
    frequency: C.frequent(S.food),
    favorite: new Set(S.favorites),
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

let repeatMealState;
function recentMealDates() {
  if (repeatMealState?.state === S && repeatMealState.date === cartDay) return repeatMealState.meals;
  const meals = new Map(MEALS.map(meal => [meal, ""]));
  for (const item of S.food) {
    if (item.date < cartDay && item.date > meals.get(item.meal)) meals.set(item.meal, item.date);
  }
  repeatMealState = {state:S,date:cartDay,meals};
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
    const count = dayFood(date).filter(item => item.meal === meal).length;
    shortcut.querySelector("small").textContent = dateLabel(date) + " · позиций: " + count;
  }
  const recurring=$("#recurringMealShortcut");
  const combination=date ? recurringMeal(meal) : null;
  recurring.hidden=!combination;
  if(combination)recurring.querySelector("small").textContent="Повторялось в разные дни: "+combination.days+" · порции от "+dateLabel(combination.date);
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
  return foodSearchState().catalog.byId.get(id);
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

function quantityControls(row, field, index = 0) {
  const { product, grams, quantity } = row;
  const available = Food.units(product);
  const base = Food.baseUnit(product);
  const selected = quantity?.unit || base;
  return `<div class="food-quantity" data-measure-field="${field}" data-index="${index}">
      <input type="number" step="any" min="0.001" max="5000" required inputmode="decimal"
        data-${field}="${index}" aria-label="Количество ${esc(product.name)}" value="${quantity?.value ?? grams}">
      ${
        available.length > 1
          ? `<select aria-label="Единица для ${esc(product.name)}" data-measure-unit>
        ${available.map(({ id, label, factor }) => `<option value="${id}" ${id === selected ? "selected" : ""}>${esc(label)}${factor === 1 ? "" : ` (${num(factor, 2)} ${Food.labels[base]})`}</option>`).join("")}</select>`
          : `<span class="muted">${Food.labels[base]}</span>`
      }
    </div>`;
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
    input.value = row.grams>0 ? String(Number((row.grams / factor).toFixed(6))) : "";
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
  if (measureField === "cart") {
    readMeasure(cart[Number(index)], editor, changedUnit);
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
  return `<details class="food-details"><summary>Сколько в штуке, упаковке или ложке</summary>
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
  return `<details class="card nutrient-table"><summary>Нутриенты и полнота данных</summary>
    <p class="muted">Указано, сколько записей содержит значение. В частичный итог входят известные значения.</p>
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
function foodPicker(m, f, editing = false, plan = null) {
  returnToMeal = null;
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
      ? [newFoodItem(f)]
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
        : "Собрать приём пищи",
    `<form id="batchForm"><div class="ux-meal-header"><p class="signature-meal-date" id="cartDate"></p>${mealSelect(cartMeal)}</div><div id="uxSearchPane"><label class="ux-food-search">Поиск продукта или бренда<input id="foodSearch" type="search" autocomplete="off" placeholder="Например, гречка Мистраль"></label><div class="ux-food-tools"><button type="button" class="btn secondary" data-action="scan-food">Штрихкод</button><button type="button" class="btn secondary" data-action="label-food">Свой продукт</button>${!plan ? '<button type="button" class="btn secondary" data-action="food-photo-cart">Фото блюда</button>' : ""}</div>${plan ? "" : '<details id="mealVisualReference" hidden><summary>Посмотреть фото блюда</summary><img alt="Фото блюда для ручного ввода состава"><p class="muted">Укажите продукты и размеры порций по фото или по памяти.</p></details>'}<button type="button" class="evo-meal-repeat" data-action="repeat-meal" id="repeatMealShortcut" hidden><span>Повторить прошлый приём</span><small></small>${icon("right")}</button><button type="button" class="evo-meal-repeat" data-action="repeat-combination" id="recurringMealShortcut" hidden><span>Привычное сочетание</span><small></small>${icon("right")}</button><div class="signature-cart-overview"><p id="cartOverview" role="status">Продукты пока не выбраны</p><button type="button" class="btn plain" id="cartReview" data-action="cart-review">К выбранным</button></div><div class="food-filters signature-filters" role="group" aria-label="Фильтр продуктов"><button type="button" class="btn secondary" data-action="allfoodfilter" aria-pressed="true">Все</button><button type="button" class="btn secondary" data-action="favfilter" aria-pressed="false">Избранное</button><button type="button" class="btn secondary" data-action="recentfilter" aria-pressed="false">Недавние</button><button type="button" class="btn secondary" data-action="frequentfilter" aria-pressed="false">Частые</button></div><details class="ux-food-filters"><summary>Категории и фильтры</summary><label>Категория<select id="foodCategory23">${Object.entries(
      catLabels23,
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join(
        "",
      )}</select></label><label>Источник<select id="uxFoodSource"><option value="local-default">Россия, СНГ и справочник</option><option value="regional">Региональный каталог</option><option value="branded">Региональные бренды</option><option value="reference">Справочные продукты</option><option value="international">Международный архив</option></select></label></details><div class="row between wrap signature-search-status"><p class="muted" id="foodResultCount" role="status"></p><button type="button" class="btn plain" data-action="resetfoodfilter" hidden>Сбросить поиск</button></div><div class="composer-results" id="foodList"></div><p class="muted ux-catalog-state" role="status" data-catalog-state></p><details class="ux-food-more"><summary>Другие способы добавления</summary><button type="button" class="btn plain full" data-action="ocr-open">Сканировать этикетку</button></details></div><div id="uxCartPane" hidden><button type="button" class="btn plain full" data-action="cart-search">← К поиску продуктов</button><h3 id="cartHeading" tabindex="-1">Выбранные продукты</h3><div id="cartRows"></div><p class="advice" id="cartTotals"></p><details><summary>Выбрать дату или шаблон</summary><label>Дата для копирования<input type="date" name="copyFrom"></label><button type="button" class="btn secondary" data-action="copy-meal">Загрузить с даты</button><label>Название шаблона (необязательно)<input name="template" maxlength="120" placeholder="Мой обычный завтрак"></label>${S.templates.length ? `<label>Загрузить шаблон<select id="templatePick"><option value="">Выберите</option>${S.templates.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}</details></div><div class="meal-save"><p class="signature-save-summary muted" id="cartSaveSummary"></p><button class="btn full" type="button" data-action="cart-review" id="uxReviewSave">Проверить порции</button><button class="btn full" type="submit" id="uxCommitSave" hidden>${plan ? "Сохранить план" : "Сохранить приём пищи"}</button></div>${plan?.slot ? '<button type="button" class="btn plain full" data-action="delete-plan-meal">Убрать из плана</button>' : ""}</form>`,
  );
  filterFood("");
  renderCart();
  // Existing meals and preselected scan results open directly at portion review.
  if(editing || f || plan?.slot) setMealReview(true);
}
let foodMode = "all",
  foodCategory23 = "all";
function filterFood(q) {
  if (!$("#foodList")) return;
  const {items: a, approximate} = foodSearchResults(q, {
    category: foodCategory23,
    mode: foodMode,
    limit: 40,
    sourceFilter:$("#uxFoodSource")?.value||"local-default",
  });
  const modes={allfoodfilter:"all",favfilter:"fav",recentfilter:"recent",frequentfilter:"frequent"};
  for(const [action,mode] of Object.entries(modes)){
    const b=$('#batchForm [data-action="'+action+'"]');
    b?.setAttribute("aria-pressed",String(foodMode===mode));
  }
  $("#foodResultCount").textContent=a.length?(approximate?"Возможные совпадения: ":"Показано продуктов: ")+a.length:"Нет совпадений";
  $('#batchForm [data-action="resetfoodfilter"]').hidden=!q.trim()&&foodMode==="all"&&foodCategory23==="all"&&($("#uxFoodSource")?.value||"local-default")==="local-default";
  updateArchiveButton();
  $("#foodList").innerHTML =
    a
      .slice(0, 60)
      .map(
        (f) =>
          `<div class="entry evo-food-result"><div class="row">${adaptiveFoodGlyph(f)}<button class="foodchoice grow" type="button" data-action="cartadd" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><span class="muted">${f.brand&&!C.normalize(f.name).includes(C.normalize(f.brand))?esc(f.brand)+" · ":""}${fmt(f.k)} ккал / 100 ${Food.labels[Food.baseUnit(f)]}</span><span class="adaptive-food-macros">Б ${fmt(f.p,1)} · Ж ${fmt(f.f,1)} · У ${fmt(f.c,1)} г</span><span class="premium-selected-portion" data-selected-portion hidden></span></button><button class="iconbtn" type="button" data-action="cartfav" data-id="${esc(f.id)}" aria-label="${esc("Избранное: "+f.name)}" aria-pressed="${S.favorites.includes(f.id)}">${S.favorites.includes(f.id) ? "★" : "☆"}</button></div><details><summary aria-label="${esc("Состав: " + f.name)}">Состав</summary><p class="muted">${f.archiveName?"Исходное название USDA: "+esc(f.archiveName)+" · № "+esc(f.sourceId)+". ":""}На 100 ${Food.labels[Food.baseUnit(f)]}: белки ${fmt(f.p,1)} · жиры ${fmt(f.f,1)} · углеводы ${fmt(f.c,1)} · клетчатка ${fmt(f.fib,1)} г. Тире означает, что показатель не указан.</p>${foodProvenance(f)}</details></div>`,
      )
      .join("") || '<p class="empty">Нет подходящих продуктов. Уточните название или бренд либо добавьте продукт с этикетки.</p>';
  updateCartSelection();
  const form=$("#batchForm");
  loadArchiveForForm(form,false);
  const code=SytoScan.canonical(q.trim());
  if(code&&($("#uxFoodSource")?.value||"local-default")==="local-default"&&foodCategory23==="all"&&foodMode==="all"&&!a.some(p=>SytoScan.equivalent(p.barcode,code))&&exactBarcodeRequests.get(form)!==code){
    exactBarcodeRequests.set(form,code);
    (async()=>{
      await Promise.allSettled([SytoBrands.load(),SytoBrands.loadLocal()]);
      if(!form.isConnected||form.querySelector("#foodSearch").value.trim()!==q.trim())return;
      const local=S.custom.find(p=>SytoScan.equivalent(p.barcode,code))||SytoBrands.lookup(code);
      const hit=local||await SytoBrands.lookupUsda(code);
      if(!form.isConnected||form.querySelector("#foodSearch").value.trim()!==q.trim())return;
      if(hit&&!exactBarcodeRows.some(p=>p.id===hit.id))exactBarcodeRows=[...exactBarcodeRows.slice(-79),hit];
      filterFood(q);
    })().catch(()=>{if(exactBarcodeRequests.get(form)===code)exactBarcodeRequests.delete(form);});
  }else if(!code)exactBarcodeRequests.delete(form);
}
// Offer observed portions only for the same product and base unit; never
// silently replace the standard portion with an inferred or future value.
function lastMealPortion(product){
  let last=null;
  for(let i=S.food.length-1;i>=0;i--){
    const entry=S.food[i];
    if(entry.date>cartDay||entry.product.id!==product.id||Food.baseUnit(entry.product)!==Food.baseUnit(product)||!finite(entry.grams,1,5000))continue;
    if(!last||entry.date>last.date)last=entry;
  }
  return last?.grams??null;
}
function cartPortionShortcuts(row,index){
  const base=Food.baseUnit(row.product),label=Food.labels[base],last=lastMealPortion(row.product);
  const values=[50,100,150,200];
  const options=values.map(v=>[v,num(v)+" "+label]);
  if(last!==null)options.push([last,"Прошлая: "+num(last,3)+" "+label]);
  return '<div class="premium-portion-shortcuts" role="group" aria-label="Быстрая порция: '+esc(row.product.name)+'">'+options.map(([v,title])=>'<button type="button" class="btn plain" data-action="cart-portion" data-index="'+index+'" data-amount="'+v+'" aria-pressed="'+(row.grams===v)+'">'+esc(title)+'</button>').join("")+'</div>';
}
function updateCartSelection(){
  const selected=new Map();
  for(const row of cart){
    const total=selected.get(row.product.id)||0;
    selected.set(row.product.id,total+(Number.isFinite(row.grams)?row.grams:0));
  }
  for(const button of document.querySelectorAll("#foodList [data-action=cartadd]")){
    const status=button.querySelector("[data-selected-portion]");
    if(!status)continue;
    const included=selected.has(button.dataset.id), amount=selected.get(button.dataset.id);
    const product=included?cart.find(row=>row.product.id===button.dataset.id)?.product:null;
    status.hidden=!included;
    status.textContent=included?(amount>0?"Выбрано: "+num(amount,3)+" "+Food.labels[Food.baseUnit(product)]:"Выбрано · уточните порцию"):"";
    button.closest(".evo-food-result")?.classList.toggle("is-selected",included);
  }
  for(const b of document.querySelectorAll("#cartRows [data-action=cart-portion]")){
    b.setAttribute("aria-pressed",String(cart[Number(b.dataset.index)]?.grams===Number(b.dataset.amount)));
  }
}
function renderCart() {
  const r = $("#cartRows");
  if (!r) return;
  r.innerHTML =
    cart
      .map(
        (x, i) =>
          `<div class="entry food-edit-row"><div class="signature-cart-product"><b>${esc(x.product.name)}</b><small class="muted" data-cart-energy="${i}"></small></div>${quantityControls(x, "cart", i)}<button type="button" class="iconbtn" data-action="cartdel" data-index="${i}" aria-label="Удалить ${esc(x.product.name)}">×</button>${cartPortionShortcuts(x,i)}</div>`,
      )
      .join("") || '<p class="empty">Выберите продукты из списка.</p>';
  cartTotals();
}
function cartTotals() {
  if (!$("#cartTotals")) return;
  updateCartSelection();
  updateMealShortcut();
  updateMealVisualReference();
  const invalid=cart.some(x=>!finite(x.grams,1,5000));
  const t = invalid?null:E.sum(cart);
  const energy=invalid?"Проверьте количество":!cart.length?"Нет продуктов":t.k===null?"Калорийность неполная":num(t.k)+" ккал";
  $("#cartDate").textContent=dateLabel(cartDay)+(cartPlan?" · План питания":" · Дневник питания");
  $("#cartOverview").textContent=cart.length?"Выбрано: "+cart.length+" · "+energy:"Продукты пока не выбраны";
  $("#cartReview").disabled=!cart.length&&!editedMeal;$("#uxReviewSave").disabled=!cart.length&&!editedMeal;
  const emptyNew=!cart.length&&!editedMeal;
  const footer=$("#batchForm .meal-save");
  footer.dataset.empty=String(emptyNew);
  footer.querySelector('button[type="submit"]').disabled=emptyNew||invalid;
  $("#cartSaveSummary").textContent=cart.length?"Позиций: "+cart.length+" · "+energy:"Нет выбранных продуктов";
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
function recipeForm(r, copying = false) {
  recipeId = copying ? null : r?.id || null;
  recipeOriginal = recipeId ? structuredClone(r) : null;
  recipeReplaceIndex = -1;
  recipeDraft = clone21(r?.items || []);
  openSheet(
    copying ? "Копировать рецепт" : r ? "Изменить рецепт" : "Создать рецепт",
    `<form id="recipeForm"><label>Название блюда<input name="title" required maxlength="120" value="${esc(copying ? (r.name + " — копия").slice(0, 120) : r?.name || "")}"></label><label>Найти ингредиент<input id="recipeSearch" type="search" autocomplete="off" placeholder="Курица, рис, масло…"></label><div id="recipeReplaceHint" class="notice" hidden><span></span><button type="button" class="btn plain" data-action="recipe-replace-cancel">Отмена замены</button></div><div class="composer-results" id="recipeResults"></div><p class="muted ux-catalog-state" role="status" data-catalog-state></p><h3>Ингредиенты</h3><div id="recipeRows"></div><div class="grid"><label>Вес готового блюда, г<input name="cooked" type="number" min="1" max="50000" step="0.1" required value="${r?.cooked ?? ""}"></label><label>Количество порций<input name="servings" type="number" min="1" max="1000" required value="${r?.servings || 1}"></label></div><details class="food-details"><summary>Пересчитать на другое число порций</summary><label>Новое число порций<input name="batchServings" type="number" min="1" max="1000" step="1" inputmode="numeric"></label><button type="button" class="btn secondary" data-action="recipe-scale">Пересчитать ингредиенты</button></details><p class="notice">Введите фактический вес готового блюда. Расчёт учитывает изменение веса при приготовлении, но не потери нутриентов.</p><p class="advice" id="recipeTotal"></p><button class="btn full">Сохранить рецепт</button>${r && !copying ? '<button class="btn danger full" type="button" data-action="recipe-delete" style="margin-top:8px">Удалить рецепт</button>' : ""}</form>`,
  );
  recipeSearch("");
  drawRecipe();
}
function recipeSearch(q) {
  const root = $("#recipeResults");
  if (!root) return;
  const matches=findFoods(q,{exclude:recipeId,limit:40,sourceFilter:"local-default"}).filter(x=>x.source!=="Мой рецепт").slice(0,25);
  updateArchiveButton();
  root.innerHTML =
    matches
      .map(
        (x) =>
          `<button type="button" class="foodchoice" data-action="recipe-add" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><span class="muted">${x.brand?esc(x.brand)+" · ":""}${fmt(x.k)} ккал / 100 ${Food.labels[Food.baseUnit(x)]}</span></button>`,
      )
      .join("") || '<p class="empty">Ничего не найдено</p>';
  loadArchiveForForm($("#recipeForm"),false);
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
  };
}
function recipeTotals() {
  if (!$("#recipeForm")) return;
  const r = recipeData();
  if (!finite(r.cooked,1,50000) || !Number.isInteger(r.servings) || !finite(r.servings,1,1000) || !r.items.length || r.items.some(x=>!finite(x.grams,1,5000)||!Food.validQuantity(x))) {
    $("#recipeTotal").textContent =
      "Проверьте количество ингредиентов, готовый вес и число порций.";
    return;
  }
  const z = recipeCalc(r);
  $("#recipeTotal").textContent =
    `Всё блюдо: ${fmt(z.total.k)} ккал · на 100 г: ${fmt(z.product.k, 1)} ккал, Б ${fmt(z.product.p, 1)} / Ж ${fmt(z.product.f, 1)} / У ${fmt(z.product.c, 1)} г · порция ${num(z.portion, 1)} г ≈ ${fmt(z.total.k === null ? null : z.total.k / r.servings)} ккал.`;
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
  {"name":"Овсянка с грушей и грецкими орехами","group":"Завтрак","items":[["08121",180],["09252",100],["12155",15]]},
  {"name":"Гречка с тунцом и огурцом","group":"Горячее","items":[["20010",180],["15121",100],["11205",100],["04053",5]]},
  {"name":"Рис с треской и брокколи","group":"Горячее","items":[["20445",180],["15016",130],["11091",100],["04053",5]]},
  {"name":"Макароны с тунцом и томатами","group":"Горячее","items":[["20121",180],["15121",100],["11529",100],["04053",5]]},
  {"name":"Картофель с яйцом и зеленью","group":"Горячее","items":[["11367",200],["01129",100],["02045",5],["04053",7]]},
  {"name":"Перловка с курицей и шампиньонами","group":"Горячее","items":[["20006",180],["05065",130],["11260",100],["04053",5]]},
  {"name":"Чечевица с курицей и помидорами","group":"Горячее","items":[["16070",170],["05065",120],["11529",100],["04053",5]]},
  {"name":"Нут с баклажаном и чесноком","group":"Горячее","items":[["16057",170],["11209",150],["11215",5],["04053",8]]},
  {"name":"Капуста с фасолью и томатами","group":"Горячее","items":[["11109",200],["16050",120],["11529",100],["04053",8]]},
  {"name":"Салат с тунцом и фасолью","group":"Салаты","items":[["15121",100],["16050",120],["11529",100],["11282",25],["04053",5]]},
  {"name":"Салат с курицей, капустой и огурцом","group":"Салаты","items":[["05064",120],["11109",150],["11205",100],["01116",40]]},
  {"name":"Салат из свёклы с яблоком","group":"Салаты","items":[["11081",150],["09003",100],["12155",10]]},
  {"name":"Ржаной бутерброд с тунцом и огурцом","group":"Перекус","items":[["18060",60],["15121",70],["11205",60]]},
  {"name":"Ржаной бутерброд с курицей и помидором","group":"Перекус","items":[["18060",60],["05064",80],["11529",60]]},
  {"name":"Йогурт с яблоком и миндалём","group":"Перекус","items":[["01287",180],["09003",100],["12061",15]]},
  {"name":"Творог с бананом и миндалём","group":"Перекус","items":[["01015",170],["09040",80],["12061",15]]},
  {"name":"Творог с вишней","group":"Перекус","items":[["01015",170],["09063",100]]},
  {"name":"Омлет с брокколи и фетой","group":"Завтрак","items":[["01123",100],["11091",80],["01019",40],["04053",5]]},
  {"name":"Яичница с шампиньонами и луком","group":"Завтрак","items":[["01123",100],["11260",100],["11282",30],["04053",5]]},
  {"name":"Овсянка с черносливом и молоком","group":"Завтрак","items":[["08121",180],["09291",25],["01077",100]]},
  {"name":"Молочный коктейль с черникой","group":"Напитки","items":[["01077",250],["09050",100]]},
  {"name":"Куриный суп с перловкой","group":"Супы","items":[["05062",160],["20005",50],["11352",150],["11124",60],["11282",40]]},
  {"name":"Суп-пюре из тыквы с молоком","group":"Супы","items":[["11422",300],["11352",100],["01077",150],["11282",40],["01001",8]]},
  {"name":"Суп из белой фасоли с курицей","group":"Супы","items":[["16050",150],["05062",150],["11124",70],["11282",40],["11352",120]]},
  {"name":"Домашняя уха из трески с рисом","group":"Супы","items":[["15015",180],["20444",45],["11352",120],["11124",50],["11282",40],["02045",5]]},
  {"name":"Щи с грибами и свежей капустой — постный вариант","group":"Супы","items":[["11109",200],["11260",160],["11352",120],["11124",60],["11282",40],["04053",8]]},
  {"name":"Куриные котлеты с грибами — заготовка","group":"Горячее","items":[["05062",250],["11260",100],["01123",50],["18079",30],["11282",50],["04053",10]]},
  {"name":"Картофельные зразы с говядиной — вариант","group":"Горячее","items":[["11367",300],["23562",150],["11282",50],["01123",50],["18079",25],["04053",10]]},
  {"name":"Запеканка из макарон с яйцом и фетой","group":"Горячее","items":[["20121",250],["01123",100],["01019",70],["01077",70]]},
  {"name":"Запеканка из цветной капусты с курицей","group":"Горячее","items":[["11136",260],["05064",160],["01123",100],["01077",80]]},
  {"name":"Рис с индейкой и сладким перцем","group":"Горячее","items":[["20445",170],["05665",150],["11821",100],["11282",35],["04053",6]]},
  {"name":"Гречка с печёной тыквой и луком","group":"Горячее","items":[["20010",180],["11422",150],["11282",40],["04053",8]]},
  {"name":"Макароны со шпинатом и фетой","group":"Горячее","items":[["20121",180],["11457",100],["01019",50],["04053",5]]},
  {"name":"Скумбрия с гречкой и морковью","group":"Горячее","items":[["83110",100],["20010",180],["11125",80]]},
  {"name":"Куриная грудка с картофельным пюре на молоке","group":"Горячее","items":[["05064",150],["11367",220],["01077",60],["01001",8]]},
  {"name":"Тушёная индейка с кабачками и томатами","group":"Горячее","items":[["05665",170],["11477",180],["11529",120],["11282",45],["04053",7]]},
  {"name":"Салат с курицей, яблоком и йогуртом","group":"Салаты","items":[["05064",120],["09003",100],["11205",80],["01287",50]]},
  {"name":"Салат с фасолью, свёклой и солёным огурцом","group":"Салаты","items":[["16028",120],["11081",150],["11941",70],["04053",7]]},
  {"name":"Салат из огурцов с йогуртом и укропом","group":"Салаты","items":[["11205",180],["01116",60],["02045",5]]},
  {"name":"Салат с нутом, фетой и огурцом","group":"Салаты","items":[["16057",120],["01019",45],["11205",120],["11529",100],["04053",5]]},
  {"name":"Овсяноблин с творогом и ягодами","group":"Завтрак","items":[["08120",50],["01123",50],["01015",100],["09050",60],["04053",5]]},
  {"name":"Пшённая каша с черносливом и молоком","group":"Завтрак","items":[["20032",180],["09291",30],["01077",120]]},
  {"name":"Омлет с курицей и сладким перцем","group":"Завтрак","items":[["01123",100],["05064",75],["11821",80],["04053",5]]},
  {"name":"Печёная груша с творогом и орехом","group":"Десерты","items":[["09252",180],["01015",100],["12155",15],["19296",5]]},
  {"name":"Творожная запеканка с вишней и манкой","group":"Десерты","items":[["01015",250],["01123",100],["09063",120],["20066",35],["19335",15]]},
  {"name":"Кефирный коктейль с грушей и овсяными хлопьями","group":"Напитки","items":[["01289",250],["09252",100],["08120",20]]},
  {"name":"Куриный суп с пшеном","group":"Супы","items":[["05062",160],["20031",45],["11352",150],["11124",60],["11282",40]]},
  {"name":"Суп с индейкой и гречкой","group":"Супы","items":[["05665",150],["20009",45],["11352",120],["11124",60],["11282",40]]},
  {"name":"Суп-пюре из брокколи с картофелем","group":"Супы","items":[["11091",250],["11367",150],["01077",150],["01001",8]]},
  {"name":"Суп с лососем и цветной капустой","group":"Супы","items":[["15236",150],["11135",150],["11352",120],["11124",60],["11282",40]]},
  {"name":"Суп с нутом и тыквой","group":"Супы","items":[["16057",150],["11422",220],["11282",50],["11124",70],["04053",8]]},
  {"name":"Грибной суп с гречкой","group":"Супы","items":[["11260",170],["20009",45],["11352",150],["11124",60],["11282",40]]},
  {"name":"Запечённая треска с тыквой и луком","group":"Горячее","items":[["15015",180],["11422",220],["11282",50],["04053",8]]},
  {"name":"Говяжьи котлеты с гречкой — вариант","group":"Горячее","items":[["23562",250],["20010",140],["01123",50],["11282",50],["04053",10]]},
  {"name":"Рыбные котлеты с овсяными хлопьями","group":"Горячее","items":[["15015",250],["08120",35],["01123",50],["11282",40],["04053",10]]},
  {"name":"Ленивые голубцы с курицей — вариант","group":"Горячее","items":[["05062",220],["11109",250],["20445",130],["11282",50],["11549",100],["04053",8]]},
  {"name":"Запечённый картофель с фетой и укропом","group":"Горячее","items":[["11352",280],["01019",70],["02045",6],["04053",8]]},
  {"name":"Булгур с говядиной и сладким перцем","group":"Горячее","items":[["20013",180],["13364",120],["11821",100],["11282",40]]},
  {"name":"Пшено с курицей и шампиньонами","group":"Горячее","items":[["20032",180],["05064",130],["11260",100],["04053",5]]},
  {"name":"Рис с яйцом и зелёным горошком","group":"Горячее","items":[["20445",180],["01123",100],["11813",80],["04053",6]]},
  {"name":"Картофельная запеканка с индейкой","group":"Горячее","items":[["11367",350],["05665",200],["11282",60],["01077",60],["01123",50]]},
  {"name":"Тушёная капуста с грибами и фасолью","group":"Горячее","items":[["11109",220],["11260",100],["16050",120],["11282",40],["04053",8]]},
  {"name":"Баклажаны с нутом и фетой","group":"Горячее","items":[["11209",200],["16057",120],["01019",60],["04053",8]]},
  {"name":"Котлеты из чечевицы с морковью","group":"Горячее","items":[["16070",220],["11125",70],["01123",50],["18079",30],["04053",10]]},
  {"name":"Макароны с сардинами и помидорами","group":"Горячее","items":[["20121",180],["15088",90],["11529",100]]},
  {"name":"Перловка с тыквой и морковью","group":"Горячее","items":[["20006",180],["11422",150],["11125",80],["04053",6]]},
  {"name":"Салат с яйцом, горошком и огурцом","group":"Салаты","items":[["01129",100],["11813",80],["11205",100],["01116",40]]},
  {"name":"Салат с индейкой, яблоком и капустой","group":"Салаты","items":[["05665",120],["09003",100],["11109",140],["01287",40]]},
  {"name":"Салат из моркови и свёклы с йогуртом","group":"Салаты","items":[["11125",120],["11081",150],["01116",50]]},
  {"name":"Салат из печёной тыквы с фетой","group":"Салаты","items":[["11422",200],["01019",50],["12155",15],["04053",5]]},
  {"name":"Салат из красной капусты с грушей","group":"Салаты","items":[["11112",160],["09252",100],["12155",15],["04053",6]]},
  {"name":"Творожная намазка с чесноком и укропом","group":"Закуски","items":[["01015",180],["11215",4],["02045",6]]},
  {"name":"Паштет из нута и печёной моркови","group":"Закуски","items":[["16057",220],["11125",100],["11215",5],["04053",12]]},
  {"name":"Рулетики из баклажана с творогом","group":"Закуски","items":[["11209",220],["01015",120],["11215",5],["04053",10]]},
  {"name":"Ржаные гренки с яйцом и молоком","group":"Завтрак","items":[["18060",100],["01123",100],["01077",60],["04053",7]]},
  {"name":"Омлет с цветной капустой","group":"Завтрак","items":[["01123",100],["11136",120],["01077",30],["04053",5]]},
  {"name":"Овсянка с тыквой и молоком","group":"Завтрак","items":[["08121",180],["11422",100],["01077",100]]},
  {"name":"Рисовая каша с грушей и молоком","group":"Завтрак","items":[["20445",180],["09252",100],["01077",100]]},
  {"name":"Оладьи из кабачка с овсяными хлопьями","group":"Завтрак","items":[["11477",250],["08120",60],["01123",50],["04053",10]]},
  {"name":"Творог с яблоком и грецким орехом","group":"Перекус","items":[["01015",170],["09003",100],["12155",15]]},
  {"name":"Ржаной бутерброд с сардинами и томатом","group":"Перекус","items":[["18060",60],["15088",70],["11529",60]]},
  {"name":"Йогурт с вишней и овсяными хлопьями","group":"Перекус","items":[["01287",180],["09063",80],["08120",20]]},
  {"name":"Запечённые яблоки с овсянкой и черносливом","group":"Десерты","items":[["09003",300],["08120",50],["09291",40],["01001",8]]},
  {"name":"Рисовый пудинг с грушей","group":"Десерты","items":[["20445",220],["09252",150],["01077",100],["01123",50]]},
  {"name":"Кефирный коктейль с вишней","group":"Напитки","items":[["01289",250],["09063",100]]},
  {"name":"Молочный коктейль с бананом и овсянкой","group":"Напитки","items":[["01077",250],["09040",100],["08120",25]]},
];
function recipeStarterGroups(query="") {
  const words=C.normalize(query).split(/\s+/).filter(Boolean);
  const groups=new Map();
  recipeStarters.forEach((starter,index)=>{
    const name=C.normalize(starter.name);
    if(!words.every(word=>name.includes(word)))return;
    if(!groups.has(starter.group))groups.set(starter.group,[]);
    groups.get(starter.group).push({starter,index});
  });
  if(!groups.size)return '<p class="notice">Подходящих заготовок нет.</p>';
  return [...groups].map(([group,entries])=>`<details ${words.length?"open":""}><summary>${esc(group)} · ${entries.length}</summary>${entries.map(({starter,index})=>`<button class="btn secondary full" data-action="recipe-starter" data-index="${index}">${esc(starter.name)}</button>`).join("")}</details>`).join("");
}
function recipeStarterCards() {
  return `<section class="ux-recipe-library"><h3>Библиотека рецептов · ${recipeStarters.length}</h3>
    <p class="muted">Редактируемые идеи, не эталонные рецептуры. Проверьте состояние ингредиентов (сырые или готовые), добавьте недостающие продукты, воду и соль по своему рецепту. Укажите фактический готовый вес.</p>
    <label>Найти заготовку<input type="search" id="recipeStarterSearch" placeholder="Например, борщ или драники"></label>
    <div id="recipeStarterGroups">${recipeStarterGroups()}</div></section>`;
}
let recipesFilter={query:"",favorites:false};
let recipePlanId=null;
let recipeStarterRequest=0;
function recipeCards() {
  const query=C.normalize(recipesFilter.query);
  const recipes=(S.recipes||[]).filter(recipe=>
    (!recipesFilter.favorites||S.favorites.includes(recipe.id))&&
    (!query||C.normalize(recipe.name).includes(query)||recipe.items.some(item=>C.normalize(item.product.name).includes(query))));
  if(!recipes.length)return '<p class="notice">Подходящих рецептов пока нет.</p>';
  const datesByRecipe=new Map(recipes.map(recipe=>[recipe.id,new Set()]));
  for(const {date,product} of S.food)datesByRecipe.get(product.id)?.add(date);
  return recipes.map(recipe=>{
    const favorite=S.favorites.includes(recipe.id);
    const dates=datesByRecipe.get(recipe.id);
    const last=[...dates].reduce((latest,date)=>date>latest?date:latest,"");
    const product=recipeCalc(recipe).product;
    return `<article class="entry"><div class="row between wrap"><div class="grow"><b>${esc(recipe.name)}</b>
      <p class="muted">${fmt(product.k,1)} ккал/100 г · порция ${num(product.portion,1)} г</p>
      ${last?`<p class="muted">В дневнике: ${dates.size} дн. · последний раз ${dateLabel(last)}</p>`:""}</div>
      <button class="iconbtn" data-action="recipe-star" data-id="${esc(recipe.id)}" aria-label="В избранном: ${esc(recipe.name)}" aria-pressed="${favorite}">${favorite?"★":"☆"}</button></div>
      <div class="row wrap"><button class="btn plain" data-action="recipe-duplicate" data-id="${esc(recipe.id)}" aria-label="Копировать рецепт">Копия</button><button class="btn plain" data-action="recipe-edit" data-id="${esc(recipe.id)}" aria-label="Редактировать">Изменить</button>
      <button class="btn secondary" data-action="addcustom" data-id="${esc(recipe.id)}" aria-label="Добавить в дневник">В дневник</button><button class="btn secondary" data-action="recipe-plan" data-id="${esc(recipe.id)}">В план</button></div></article>`;
  }).join("");
}
function recipesPanel() {
  return `<section class="card evo-section" id="food-recipes" tabindex="-1"><div class="row between"><h2>Рецепты</h2><button class="btn secondary" data-action="recipe-new">Создать</button></div>
    ${recipeStarterCards()}
    <section class="ux-recipe-reference"><h3>Рецепты народов мира</h3><p class="muted">501 рецепт с инструкциями. Сначала Россия и соседние страны.</p><button type="button" class="btn secondary full" data-action="reference-recipes">Открыть справочник рецептов</button></section><h3>Мои рецепты</h3>${S.recipes?.length?`<label>Найти рецепт или ингредиент<input type="search" id="recipeLibrarySearch" value="${esc(recipesFilter.query)}"></label><button class="btn secondary" data-action="recipe-stars-only" aria-pressed="${recipesFilter.favorites}">Только избранное</button><div id="recipeLibraryCards">${recipeCards()}</div>`:'<p class="notice">Сохраните состав блюда и вес после приготовления.</p>'}</section>`;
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
  form.elements.batchServings.value="";
  drawRecipe();
}
document.addEventListener("input",event=>{
  if(event.target.id==="recipeStarterSearch"){
    $("#recipeStarterGroups").innerHTML=recipeStarterGroups(event.target.value);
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
    recipeForm({name:starter.name,servings:1,items:items.map(item=>({...item,product:C.snapshot(item.product)}))});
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
function updateArchiveButton(){
  const button=document.querySelector('#batchForm [data-action="load-archive"],#recipeForm [data-action="load-archive"]');
  if(button&&SytoArchive.current().length&&SytoFoodPacks.ready()&&SytoBrands.ready()&&SytoBrands.usdaReady()){
    button.disabled=true;
    button.textContent="Расширенный каталог подключён";
    button.title="Доступно "+num(SytoArchive.current().length+SytoFoodPacks.current().length+SytoBrands.current().length+SytoBrands.usda().length)+" дополнительных позиций · USDA и Open Food Facts (ODbL). Проверяйте брендовые данные по упаковке.";
  }
}
async function loadArchiveForForm(form,manual){
  if(!form||(!manual&&archiveAttempts.has(form)))return;
  archiveAttempts.add(form);
  const status=form.querySelector("[data-catalog-state]");
  if(status)status.textContent="Подключаем каталог…";
  const refresh=()=>{
    if(!form.isConnected)return;
    if(form.id==="batchForm")filterFood(form.querySelector("#foodSearch").value);
    if(form.id==="recipeForm")recipeSearch(form.querySelector("#recipeSearch").value);
  };
  const primary=await Promise.allSettled([SytoArchive.load(),SytoFoodPacks.load(),SytoBrands.load(),SytoBrands.loadLocal()]);
  refresh();
  if(status&&form.isConnected){
    status.textContent="";
    if(primary.some(r=>r.status==="rejected")){
      status.append(document.createTextNode("Часть каталога недоступна. Доступные продукты показаны в поиске. "));
      const retry=document.createElement("button");
      retry.type="button";retry.className="btn plain";retry.dataset.action="load-archive";retry.textContent="Повторить загрузку";
      status.append(retry);
    }
  }
}

document.addEventListener("click",event=>{
  const button=event.target.closest('button[data-action="load-archive"]');
  if(button)loadArchiveForForm(button.closest("form"),true);
});


function setMealReview(review){
  if(!$("#batchForm") || (review&&!cart.length&&!editedMeal))return;
  $("#uxSearchPane").hidden=review;
  $("#uxCartPane").hidden=!review;
  $("#uxReviewSave").hidden=review;
  $("#uxCommitSave").hidden=!review;
  $("#sheetbody").scrollTop=0;
  $(review?"#cartHeading":"#foodSearch").focus({preventScroll:true});
}
document.addEventListener("click",event=>{
  const action=event.target.closest("#batchForm button")?.dataset.action;
  if(action==="allfoodfilter"||action==="resetfoodfilter"){
    foodMode="all";
    if(action==="resetfoodfilter"){
      foodCategory23="all";
      $("#foodCategory23").value="all";if($("#uxFoodSource"))$("#uxFoodSource").value="local-default";
      $("#foodSearch").value="";
    }
    filterFood($("#foodSearch").value);
  }
  if(action==="cart-portion"){
    const button=event.target.closest("[data-action=cart-portion]");
    const index=Number(button.dataset.index),amount=Number(button.dataset.amount),row=cart[index];
    if(!row||!finite(amount,1,5000))return;
    const editor=document.querySelector('#cartRows [data-measure-field="cart"][data-index="'+index+'"]');
    if(!editor)return;
    const unit=editor.querySelector("select");
    if(unit)unit.value=Food.baseUnit(row.product);
    editor.querySelector("input").value=String(amount);
    readMeasure(row,editor,false);
    cartTotals();
    rememberScanDraft();
  }
  if(action==="cart-search")setMealReview(false);
  if(action==="cart-review")setMealReview(true);
});

document.addEventListener("change", (event) => {
  if (event.target.name !== "meal" || event.target.form?.id !== "batchForm") return;
  updateMealShortcut();
  updateMealVisualReference();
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
  }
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

document.addEventListener("change",async event=>{if(event.target.id!=="uxFoodSource")return;const form=event.target.form;filterFood($("#foodSearch").value);if(event.target.value!=="international")return;const status=form.querySelector("[data-catalog-state]");if(status)status.textContent="Подключаем международный архив…";const results=await Promise.allSettled([SytoBrands.loadUsda(),SytoBrands.loadUsdaExtra()]);if(!form.isConnected)return;filterFood(form.querySelector("#foodSearch").value);if(status)status.textContent=results.some(r=>r.status==="rejected")?"Часть международного архива недоступна.":"";});

let referenceRecipePack, referenceRecipeRequest;
const referenceRecipeRegions=new Set(["RU","BY","UA","KZ","AM","GE","UZ","AZ","KG","TJ","MD","TM"]);
const referenceRecipeUnits={g:"г",kg:"кг",ml:"мл",l:"л",piece:"шт.",tbsp:"ст. л.",tsp:"ч. л.",clove:"зубч.",toTaste:"по вкусу",pinch:"щепотка",bunch:"пучок",cup:"чашка",slice:"ломтик"};
async function loadReferenceRecipes(){
 if(referenceRecipePack)return referenceRecipePack;
 referenceRecipeRequest??=fetch("./catalog/unitools-recipes-ru.json").then(async response=>{
  if(!response.ok)throw Error("recipes");
  const pack=await response.json();
  if(pack.version!==1||pack.license!=="CC BY-SA 4.0"||!Array.isArray(pack.recipes)||pack.recipes.length!==501)throw Error("recipe format");
  return referenceRecipePack=pack;
 }).catch(e=>{referenceRecipeRequest=null;throw e;});
 return referenceRecipeRequest;
}
function referenceRecipeList(){
 const root=$("#referenceRecipeResults");if(!root||!referenceRecipePack)return;
 const query=C.normalize($("#referenceRecipeQuery").value),region=$("#referenceRecipeRegion").value;
 const pack=referenceRecipePack,countries=new Map(pack.countries.map(c=>[c.code,c.name]));
 const recipes=pack.recipes.filter(r=>(region==="all"||referenceRecipeRegions.has(r.country))&&query.split(/\s+/).filter(Boolean).every(word=>C.normalize(r.name+" "+countries.get(r.country)+" "+r.ingredients.map(i=>i.name).join(" ")).includes(word)));
 $("#referenceRecipeCount").textContent="Найдено: "+recipes.length;
 root.innerHTML=recipes.map(r=>'<button type="button" class="foodchoice full" data-action="reference-recipe-detail" data-slug="'+esc(r.slug)+'"><b>'+esc(r.name)+'</b><span class="muted"> '+esc(countries.get(r.country)||r.country)+' · '+r.servings+' порц.</span></button>').join("")||'<p class="empty">Нет совпадений.</p>';
}
async function openReferenceRecipes(){
 openSheet("Библиотека рецептов",'<label>Поиск блюда или ингредиента<input id="referenceRecipeQuery" type="search" placeholder="Борщ, плов, курица…"></label><label>Кухня<select id="referenceRecipeRegion"><option value="regional">Россия и соседние страны</option><option value="all">Все страны</option></select></label><p id="referenceRecipeCount" role="status">Загружаем рецепты…</p><div id="referenceRecipeResults"></div><p class="muted">Источник: UniTools — theunitools.com · CC BY-SA 4.0. Русская версия, без фотографий.</p>');
 const root=$("#referenceRecipeResults");try{await loadReferenceRecipes();if(root.isConnected)referenceRecipeList();}catch{if(root.isConnected)$("#referenceRecipeCount").textContent="Не удалось открыть справочник. Попробуйте снова.";}
}
function referenceRecipeDetail(slug){
 const r=referenceRecipePack?.recipes.find(x=>x.slug===slug);if(!r)return;const n=r.nutritionPerServing||{};
 openSheet(esc(r.name),'<button class="btn plain" type="button" data-action="reference-recipes">← Все рецепты</button><p>'+esc(r.summary)+'</p><p class="muted">Порций: '+r.servings+' · Подготовка '+r.prepMinutes+' мин · Приготовление '+r.cookMinutes+' мин</p><p class="notice">Оценка источника на порцию: '+esc(String(n.calories??"—"))+' ккал · Б '+esc(String(n.protein??"—"))+' · Ж '+esc(String(n.fat??"—"))+' · У '+esc(String(n.carbs??"—"))+' г. Не значение на 100 г.</p><h3>Ингредиенты</h3>'+r.ingredients.map(i=>'<p>'+esc(i.name)+' · '+esc(i.quantity==null?(referenceRecipeUnits[i.unit]||i.unit):String(i.quantity)+" "+(referenceRecipeUnits[i.unit]||i.unit))+(i.note?' · '+esc(i.note):"")+'</p>').join("")+'<h3>Приготовление</h3><ol>'+r.steps.map(s=>'<li>'+esc(s.text)+'</li>').join("")+'</ol><button type="button" class="btn secondary full" data-action="reference-recipe-create" data-slug="'+esc(r.slug)+'">Создать свой рецепт по этому блюду</button><p class="muted">UniTools — theunitools.com · CC BY-SA 4.0. Для записи в дневник подтвердите ингредиенты и фактический вес готового блюда.</p>');
}
document.addEventListener("input",e=>{if(e.target.id==="referenceRecipeQuery")referenceRecipeList();});
document.addEventListener("change",e=>{if(e.target.id==="referenceRecipeRegion")referenceRecipeList();});
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.action==="reference-recipes")openReferenceRecipes();if(b.dataset.action==="reference-recipe-detail")referenceRecipeDetail(b.dataset.slug);if(b.dataset.action==="reference-recipe-create"){const r=referenceRecipePack?.recipes.find(x=>x.slug===b.dataset.slug);if(r)recipeForm({name:r.name,servings:r.servings,items:[]});}});

function foodProvenance(f){
 const source=esc(f.source||"Мой продукт");
 const retailer=f.retailer?" · "+esc(f.retailer):"";
 const link=typeof f.sourceUrl==="string"&&/^https:\/\//i.test(f.sourceUrl)?'<a href="'+esc(f.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Карточка источника</a>':"";
 return '<p class="muted">Источник: '+source+retailer+(f.barcode?" · Штрихкод: "+esc(f.barcode):"")+'</p>'+link;
}
