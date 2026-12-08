"use strict";

const Food = window.SytoFoodDetail;
const Search = window.SytoSearch;
let searchState;
const cachedFoodCatalog = Search.catalogCache(product => category23(product));

function foodSearchState() {
  const archive = SytoArchive.current(), packs=SytoFoodPacks.current(), brands=SytoBrands.current(), usda=SytoBrands.usda();
  const asOf=today();
  if (searchState?.state === S && searchState.archive === archive && searchState.packs===packs && searchState.brands===brands && searchState.usda===usda && searchState.asOf===asOf)
    return searchState;
  const catalog = cachedFoodCatalog(S.custom, FOODS, archive, packs, brands, usda);
  const recent = Search.recentEntries(S.food,asOf);
  searchState = {
    state: S,
    archive,
    packs,
    brands,
    usda,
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
function foodSearchResults(query, options = {}) {
  const { catalog, ...context } = foodSearchState();
  return Search.searchDetailed(catalog, query, { ...context, ...options });
}

let repeatMealState;
function recentMealDates() {
  if (repeatMealState?.state === S && repeatMealState.date === cartDay) return repeatMealState.meals;
  const meals = new Map(MEALS.map((meal) => [meal, ""]));
  for (const item of S.food) {
    if (item.date < cartDay && item.date > meals.get(item.meal)) meals.set(item.meal, item.date);
  }
  repeatMealState = { state: S, date: cartDay, meals };
  return meals;
}

function updateMealShortcut() {
  const shortcut = $("#repeatMealShortcut");
  if (!shortcut) return;
  const meal = $("#batchForm").elements.meal.value;
  const date = recentMealDates().get(meal);
  shortcut.hidden = !date;
  if (!date) return;
  const count = dayFood(date).filter(item => item.meal === meal).length;
  shortcut.querySelector("small").textContent = dateLabel(date) + " · позиций: " + count;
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
    `<form id="batchForm"><p class="signature-meal-date" id="cartDate"></p>${mealSelect(cartMeal)}${plan ? "" : '<details id="mealVisualReference" hidden><summary>Посмотреть фото блюда</summary><img alt="Фото блюда для ручного ввода состава"><p class="muted">Укажите продукты и размеры порций по фото или по памяти.</p></details>'}<button type="button" class="evo-meal-repeat" data-action="repeat-meal" id="repeatMealShortcut" hidden><span>Повторить прошлый приём</span><small></small>${icon("right")}</button><div class="signature-cart-overview"><p id="cartOverview" role="status">Продукты пока не выбраны</p><button type="button" class="btn plain" id="cartReview" data-action="cart-review">К выбранным</button></div><label>Найти продукт<input id="foodSearch" type="search" autocomplete="off" placeholder="Гречка, кофе, хлеб…"></label><div class="food-filters signature-filters" role="group" aria-label="Фильтр продуктов"><button type="button" class="btn secondary" data-action="allfoodfilter" aria-pressed="true">Все</button><button type="button" class="btn secondary" data-action="favfilter" aria-pressed="false">Избранное</button><button type="button" class="btn secondary" data-action="recentfilter" aria-pressed="false">Недавние</button><button type="button" class="btn secondary" data-action="frequentfilter" aria-pressed="false">Частые</button></div><label>Категория<select id="foodCategory23">${Object.entries(
      catLabels23,
    )
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join(
        "",
      )}</select></label><div class="row between wrap signature-search-status"><p class="muted" id="foodResultCount" role="status"></p><button type="button" class="btn plain" data-action="resetfoodfilter" hidden>Сбросить поиск</button></div><div class="composer-results" id="foodList"></div><button type="button" class="btn plain full" data-action="load-archive">Расширенная библиотека продуктов</button><div class="row wrap"><button type="button" class="btn secondary" data-action="label-food">С этикетки</button><button type="button" class="btn secondary" data-action="scan-food">По штрихкоду</button><button type="button" class="btn plain" data-action="ocr-open">Сканировать этикетку</button>${!plan ? '<button type="button" class="btn plain" data-action="food-photo-cart">Фото блюда</button>' : ""}</div><h3 id="cartHeading" tabindex="-1">Выбранные продукты</h3><div id="cartRows"></div><p class="advice" id="cartTotals"></p><details><summary>Выбрать дату или шаблон</summary><label>Дата для копирования<input type="date" name="copyFrom"></label><button type="button" class="btn secondary" data-action="copy-meal">Загрузить с даты</button><label>Название шаблона (необязательно)<input name="template" maxlength="120" placeholder="Мой обычный завтрак"></label>${S.templates.length ? `<label>Загрузить шаблон<select id="templatePick"><option value="">Выберите</option>${S.templates.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}</details><div class="meal-save"><p class="signature-save-summary muted" id="cartSaveSummary"></p><button class="btn full" type="submit">${plan ? "Сохранить план" : "Сохранить приём пищи"}</button></div>${plan?.slot ? '<button type="button" class="btn plain full" data-action="delete-plan-meal">Убрать из плана</button>' : ""}</form>`,
  );
  filterFood("");
  renderCart();
}
let foodMode = "all",
  foodCategory23 = "all";
function filterFood(q) {
  if (!$("#foodList")) return;
  const {items: a, approximate} = foodSearchResults(q, {
    category: foodCategory23,
    mode: foodMode,
    limit: 40,
  });
  const modes={allfoodfilter:"all",favfilter:"fav",recentfilter:"recent",frequentfilter:"frequent"};
  for(const [action,mode] of Object.entries(modes)){
    const b=$('#batchForm [data-action="'+action+'"]');
    b?.setAttribute("aria-pressed",String(foodMode===mode));
  }
  $("#foodResultCount").textContent=a.length?(approximate?"Возможные совпадения: ":"Показано продуктов: ")+a.length:"Нет совпадений";
  $('#batchForm [data-action="resetfoodfilter"]').hidden=!q.trim()&&foodMode==="all"&&foodCategory23==="all";
  updateArchiveButton();
  $("#foodList").innerHTML =
    a
      .slice(0, 60)
      .map(
        (f) =>
          `<div class="entry evo-food-result"><div class="row"><button class="foodchoice grow" type="button" data-action="cartadd" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><span class="muted">${fmt(f.k)} ккал / 100 ${Food.labels[Food.baseUnit(f)]} · ${esc(f.source || "Мой продукт")}</span></button><button class="iconbtn" type="button" data-action="cartfav" data-id="${esc(f.id)}" aria-label="${esc("Избранное: "+f.name)}" aria-pressed="${S.favorites.includes(f.id)}">${S.favorites.includes(f.id) ? "★" : "☆"}</button></div><details><summary aria-label="${esc("Состав: " + f.name)}">Состав</summary><p class="muted">${f.archiveName?"Исходное название USDA: "+esc(f.archiveName)+" · № "+esc(f.sourceId)+". ":""}На 100 ${Food.labels[Food.baseUnit(f)]}: белки ${fmt(f.p,1)} · жиры ${fmt(f.f,1)} · углеводы ${fmt(f.c,1)} · клетчатка ${fmt(f.fib,1)} г. Тире означает, что показатель не указан.</p></details></div>`,
      )
      .join("") || '<p class="empty">Нет подходящих продуктов. Попробуйте другое название, сбросьте фильтры или откройте расширенный каталог.</p>';
  if((foodMode==="all"&&q.trim().length>=3)||foodMode==="fav"||foodMode==="recent"||foodMode==="frequent")loadArchiveForForm($("#batchForm"),false);
}
function renderCart() {
  const r = $("#cartRows");
  if (!r) return;
  r.innerHTML =
    cart
      .map(
        (x, i) =>
          `<div class="entry food-edit-row"><div class="signature-cart-product"><b>${esc(x.product.name)}</b><small class="muted" data-cart-energy="${i}"></small></div>${quantityControls(x, "cart", i)}<button type="button" class="iconbtn" data-action="cartdel" data-index="${i}" aria-label="Удалить ${esc(x.product.name)}">×</button></div>`,
      )
      .join("") || '<p class="empty">Выберите продукты из списка.</p>';
  cartTotals();
}
function cartTotals() {
  if (!$("#cartTotals")) return;
  updateMealShortcut();
  updateMealVisualReference();
  const invalid=cart.some(x=>!finite(x.grams,1,5000));
  const t = invalid?null:E.sum(cart);
  const energy=invalid?"Проверьте количество":!cart.length?"Нет продуктов":t.k===null?"Калорийность неполная":num(t.k)+" ккал";
  $("#cartDate").textContent=dateLabel(cartDay)+(cartPlan?" · План питания":" · Дневник питания");
  $("#cartOverview").textContent=cart.length?"Выбрано: "+cart.length+" · "+energy:"Продукты пока не выбраны";
  $("#cartReview").disabled=!cart.length;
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
    `<form id="recipeForm"><label>Название блюда<input name="title" required maxlength="120" value="${esc(copying ? (r.name + " — копия").slice(0, 120) : r?.name || "")}"></label><label>Найти ингредиент<input id="recipeSearch" type="search" autocomplete="off" placeholder="Курица, рис, масло…"></label><div id="recipeReplaceHint" class="notice" hidden><span></span><button type="button" class="btn plain" data-action="recipe-replace-cancel">Отмена замены</button></div><div class="composer-results" id="recipeResults"></div><button type="button" class="btn plain full" data-action="load-archive">Расширенная библиотека продуктов</button><h3>Ингредиенты</h3><div id="recipeRows"></div><div class="grid"><label>Вес готового блюда, г<input name="cooked" type="number" min="1" max="50000" step="0.1" required value="${r?.cooked ?? ""}"></label><label>Количество порций<input name="servings" type="number" min="1" max="1000" required value="${r?.servings || 1}"></label></div><p class="notice">Введите фактический вес готового блюда. Расчёт учитывает изменение веса при приготовлении, но не потери нутриентов.</p><p class="advice" id="recipeTotal"></p><button class="btn full">Сохранить рецепт</button>${r && !copying ? '<button class="btn danger full" type="button" data-action="recipe-delete" style="margin-top:8px">Удалить рецепт</button>' : ""}</form>`,
  );
  recipeSearch("");
  drawRecipe();
}
function recipeSearch(q) {
  const root = $("#recipeResults");
  if (!root) return;
  const matches=findFoods(q,{exclude:recipeId,limit:40}).filter(x=>x.source!=="Мой рецепт").slice(0,25);
  updateArchiveButton();
  root.innerHTML =
    matches
      .map(
        (x) =>
          `<button type="button" class="foodchoice" data-action="recipe-add" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><span class="muted">${fmt(x.k)} ккал / 100 ${Food.labels[Food.baseUnit(x)]}</span></button>`,
      )
      .join("") || '<p class="empty">Ничего не найдено</p>';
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
function recipesPanel() {
  return `<section class="card evo-section" id="food-recipes" tabindex="-1"><div class="row between"><h2>Мои рецепты</h2><button class="btn secondary" data-action="recipe-new">Создать</button></div>${(S.recipes || []).map((r) => `<div class="entry row"><div class="grow"><b>${esc(r.name)}</b><p class="muted">${fmt(recipeCalc(r).product.k, 1)} ккал/100 г · порция ${num(r.cooked / r.servings, 1)} г</p></div><button class="iconbtn" data-action="recipe-duplicate" data-id="${esc(r.id)}" aria-label="Копировать рецепт">⧉</button><button class="iconbtn" data-action="recipe-edit" data-id="${esc(r.id)}" aria-label="Редактировать">${icon("edit")}</button><button class="iconbtn" data-action="addcustom" data-id="${esc(r.id)}" aria-label="Добавить в дневник">+</button></div>`).join("") || '<p class="notice">Сохраните состав блюда и вес после приготовления.</p>'}</section>`;
}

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
  if(!form||(SytoArchive.current().length&&SytoFoodPacks.ready()&&SytoBrands.ready()&&SytoBrands.usdaReady())||(!manual&&archiveAttempts.has(form)))return;
  const button=form.querySelector('[data-action="load-archive"]');
  if(!button||button.disabled)return;
  archiveAttempts.add(form);
  button.disabled=true;button.textContent="Загружаем локальный каталог…";
  try{
    const results = await Promise.allSettled([SytoArchive.load(),SytoFoodPacks.load(),SytoBrands.load(),SytoBrands.loadUsda()]);
    if(!form.isConnected)return;
    updateArchiveButton();
    if(form.id==="batchForm")filterFood(form.querySelector("#foodSearch").value);
    if(form.id==="recipeForm")recipeSearch(form.querySelector("#recipeSearch").value);
    if(results.some(r=>r.status==="rejected"))throw Error("incomplete catalog");
  }catch{
    if(!form.isConnected)return;
    button.disabled=false;button.textContent="Расширенная библиотека продуктов";
    if(manual)notify("Каталог не загрузился. Повторите после первого запуска с интернетом.");
  }
}
document.addEventListener("click",event=>{
  const button=event.target.closest('button[data-action="load-archive"]');
  if(button)loadArchiveForForm(button.closest("form"),true);
});


document.addEventListener("click",event=>{
  const action=event.target.closest("#batchForm button")?.dataset.action;
  if(action==="allfoodfilter"||action==="resetfoodfilter"){
    foodMode="all";
    if(action==="resetfoodfilter"){
      foodCategory23="all";
      $("#foodCategory23").value="all";
      $("#foodSearch").value="";
    }
    filterFood($("#foodSearch").value);
  }
  if(action==="cart-review"){
    const heading=$("#cartHeading");
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start",behavior:"auto"});
  }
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
