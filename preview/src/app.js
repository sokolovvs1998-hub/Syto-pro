"use strict";
const E = window.SytoEngine,
  P = window.SytoPersonal,
  C = window.SytoCatalog,
  Sport = window.SytoSport;
const Store = window.SytoStorage,
  $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  num = (v, d = 0) =>
    Number(v).toLocaleString("ru-RU", { maximumFractionDigits: d }),
  id = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + Math.random().toString(36).slice(2),
  dateKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
  today = () => dateKey(new Date()),
  shift = (s, n) => {
    let d = new Date(s + "T12:00:00");
    d.setDate(d.getDate() + n);
    return dateKey(d);
  },
  dateLabel = (s) =>
    new Date(s + "T12:00:00").toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "short",
    }),
  validDate = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(new Date(s + "T12:00:00").getTime()) &&
    dateKey(new Date(s + "T12:00:00")) === s;
const ICON = {
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  food: '<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M17 3c-3 3-4 7-4 10h5v8M18 3v10"/>',
  sport: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>',
  chart: '<path d="M4 20V4M4 20h17M8 16l4-5 4 2 5-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  watch:'<rect x="5" y="5" width="14" height="14" rx="5"/><path d="m8 5 1-3h6l1 3M8 19l1 3h6l1-3M8 12h2l1-3 2 6 1-3h2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>',
  backup:'<path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 3v13m-5-5 5 5 5-5"/>',
  modules:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  sunrise:'<path d="M2 18h20M6 18a6 6 0 1 1 12 0M2 11l2 1m18-1-2 1M12 8V2m-3 3 3-3 3 3"/>',
  moon:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  snack:'<path d="M12 8c-9-5-11 6-6 12 2 2 4 0 6 0s4 2 6 0c5-6 3-17-6-12Zm0 0q0-5 5-6-1 5-5 6Z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4z"/>',
  water: '<path d="M12 3s7 8 7 12a7 7 0 1 1-14 0c0-4 7-12 7-12z"/>',
};
const icon = (k) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ""}</svg>`;
const MEALS = ["Завтрак", "Обед", "Ужин", "Перекус"];
// Illustrative reference values, not verified brand-specific data. Per 100 g.
const blankV1 = () => ({
  version: 1,
  profile: { name: "", k: 0, p: 0, f: 0, c: 0, fib: 0, water: 0 },
  food: [],
  sport: [],
  water: {},
  weights: [],
  custom: [],
});
const finite = (x, min, max) =>
  typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
const str = (x, max = 120) =>
  typeof x === "string" && x.length <= max && x.trim().length > 0;
const nutrient = (o) =>
  o &&
  str(o.name) &&
  SytoFoodDetail.validExtras(o.extras) &&
  SytoFoodDetail.validMeasures(o.portions) &&
  ["k", "p", "f", "c", "fib"].every(
    (k) => o[k] === null || finite(o[k], 0, k === "k" ? 1000 : 100),
  );
const validV1 = (s) => {
  if (
    !s ||
    s.version !== 1 ||
    !s.profile ||
    typeof s.profile.name !== "string" ||
    s.profile.name.length > 80 ||
    !["k", "p", "f", "c", "fib", "water"].every((k) =>
      finite(s.profile[k], 0, k === "water" ? 10000 : k === "k" ? 10000 : 1000),
    )
  )
    return false;
  if (
    !["food", "sport", "weights", "custom"].every(
      (k) => Array.isArray(s[k]) && s[k].length <= 50000,
    ) ||
    !s.water ||
    typeof s.water !== "object" ||
    Array.isArray(s.water)
  )
    return false;
  return (
    s.food.every(
      (x) =>
        x &&
        str(x.id) &&
        validDate(x.date) &&
        MEALS.includes(x.meal) &&
        finite(x.grams, 1, 5000) &&
        nutrient(x.product) &&
        SytoFoodDetail.validQuantity(x),
    ) &&
    s.sport.every(
      (x) =>
        x &&
        str(x.id) &&
        validDate(x.date) &&
        str(x.name) &&
        finite(x.minutes, 1, 1440) &&
        finite(x.sets, 0, 100) &&
        finite(x.reps, 0, 1000) &&
        finite(x.load, 0, 1000),
    ) &&
    s.weights.every((x) => x && validDate(x.date) && finite(x.kg, 15, 500)) &&
    s.custom.every((x) => x && str(x.id) && nutrient(x)) &&
    Object.entries(s.water).every(
      ([d, v]) => validDate(d) && finite(v, 0, 20000),
    ) &&
    ["food", "sport", "custom"].every(
      (k) => new Set(s[k].map((x) => x.id)).size === s[k].length,
    ) &&
    new Set(s.weights.map((x) => x.date)).size === s.weights.length
  );
};
const blank = () => ({
  ...blankV1(),
  person: E.emptyProfile(),
  goalHistory: [],
  supps: [],
  templates: [],
  favorites: [],
});
const targetKeys = ["k", "p", "f", "c", "fib", "water"];
function valid(s) {
  return (
    validV1(s) &&
    P.profileValid(s.person) &&
    Array.isArray(s.goalHistory) &&
    s.goalHistory.every(
      (x) =>
        x &&
        validDate(x.from) &&
        x.targets &&
        (x.source === undefined || ["manual","estimated","adaptive"].includes(x.source)) &&
        (x.basis === undefined || str(x.basis,300)) &&
        (x.recommendationId === undefined || (x.source==="adaptive" && str(x.recommendationId))) &&
        (x.targets.weight === undefined || finite(x.targets.weight, 25, 400)) &&
        targetKeys.every((k) =>
          finite(
            x.targets[k],
            0,
            k === "water" ? 10000 : k === "k" ? 10000 : 1000,
          ),
        ),
    ) &&
    new Set(s.goalHistory.map((x) => x.from)).size === s.goalHistory.length &&
    Array.isArray(s.supps) &&
    s.supps.every(
      (x) =>
        x &&
        str(x.id) &&
        validDate(x.date) &&
        str(x.name) &&
        str(x.category) &&
        str(x.unit) &&
        finite(x.amount, 0.01, 10000) &&
        SytoFoodDetail.validExtras(x.extras, 10) &&
        ["k", "p", "f", "c", "fib", "caffeine"].every(
          (k) =>
            x[k] === null ||
            finite(x[k], 0, k === "k" ? 10000 : k === "caffeine" ? 2000 : 1000),
        ),
    ) &&
    s.supps.every(
      (x) =>
        (x.maker === undefined ||
          (typeof x.maker === "string" && x.maker.length <= 120)) &&
        (x.ingredients === undefined ||
          (typeof x.ingredients === "string" && x.ingredients.length <= 500)) &&
        (x.time === undefined ||
          /^(?:|(?:[01]\d|2[0-3]):[0-5]\d)$/.test(x.time)),
    ) &&
    new Set(s.supps.map((x) => x.id)).size === s.supps.length &&
    Array.isArray(s.templates) &&
    s.templates.every(
      (t) =>
        t &&
        str(t.id) &&
        str(t.name) &&
        MEALS.includes(t.meal) &&
        Array.isArray(t.items) &&
        t.items.length > 0 &&
        t.items.every(
          (i) =>
            i &&
            finite(i.grams, 1, 5000) &&
            nutrient(i.product) &&
            SytoFoodDetail.validQuantity(i),
        ),
    ) &&
    Array.isArray(s.favorites) &&
    s.favorites.every((x) => str(x)) &&
    s.sport.every((x) => x.energy === undefined || E.validEnergy(x.energy)) &&
    s.sport.every(Sport.validDetails) &&
    s.sport.every(SytoAthlete.validSession) &&
    SytoAthlete.validState(s, validDate) &&
    validExtras(s) &&
    validAnalytics(s) &&
    valid23(s) &&
    SytoRecommendation.valid(s.recommendations) &&
    SytoHealthData.valid(s.healthData) &&
    validFoodPhotos(s.foodPhotos) &&
    Plan.validPlan(s.nutritionPlan, validDate, MEALS, nutrient) &&
    (s.view === undefined ||
      (s.view &&
        ["system", "light", "dark"].includes(s.view.theme) &&
        typeof s.view.dense === "boolean" &&
        Array.isArray(s.view.hidden) &&
        s.view.hidden.every((k) =>
          ["water", "sport", "coach", "recovery"].includes(k),
        )))
  );
}
function migrate(x) {
  if (!validV1(x)) throw Error("invalid legacy");
  const v = {
    ...blank(),
    ...JSON.parse(JSON.stringify(x)),
    person: E.emptyProfile(),
    goalHistory: [],
    supps: [],
    templates: [],
    favorites: [],
  };
  if (targetKeys.some((k) => x.profile[k] > 0))
    v.goalHistory.push({
      from: today(),
      targets: Object.fromEntries(targetKeys.map((k) => [k, x.profile[k]])),
    });
  return v;
}
let storageProblem = "",
  S = blank(),
  db,
  revision = 0,
  busy = false;
let appUpdateInProgress=false;
let page = "home",
  day = today(),
  timer;
function notify(message) {
  const toast=$("#toast"),sheet=$("#sheet");
  (sheet.open?sheet:document.body).append(toast);
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(timer);
  timer = setTimeout(() => $("#toast").classList.add("hidden"), 4200);
}
function accept(snapshot) {
  if (
    snapshot?.schema !== 3 ||
    !Number.isSafeInteger(snapshot.revision) ||
    !valid(snapshot.data)
  ) {
    throw new Error("Invalid snapshot");
  }
  S = snapshot.data;
  revision = snapshot.revision;
  dateIndex = null;
}
async function start() {
  try {
    db = await Store.open(indexedDB);
    const snapshot = await Store.initialize(db, () =>
      Store.legacySnapshot(localStorage, valid, migrate, blank),
    );
    revision = snapshot.revision;
    accept(snapshot);
  } catch {
    storageProblem =
      "Не удалось открыть дневник. Можно восстановить данные из резервной копии в настройках.";
  }
  render();
  if(typeof atelierForegroundHealthSync==="function")atelierForegroundHealthSync();
}
async function replaceData(next, keepPrevious, expectedRevision=revision) {
  if(appUpdateInProgress){notify("Идёт обновление приложения.");return false;}
  if (!db || busy) return false;
  if(expectedRevision!==revision){notify("Дневник изменился. Повторите действие.");return false;}
  busy = true;
  try {
    const snapshot = await Store.put(db, expectedRevision, next, keepPrevious);
    accept(snapshot);
    storageProblem = "";
    return true;
  } catch (error) {
    if (error.name === "RevisionConflict") {
      try {
        accept(await Store.read(db));
        closeSheet();
        render();
        notify("Дневник изменился в другой вкладке. Откройте форму заново.");
      } catch {
        notify("Обновите страницу для чтения последней версии дневника.");
      }
    } else {
      notify("Не удалось сохранить данные.");
    }
    return false;
  } finally {
    busy = false;
  }
}
// Serialise repeated water taps; capture the day at the time of the tap.
let waterWrites=Promise.resolve();
function queueWater(date,delta){
  if(!validDate(date)||date>today()||!Number.isSafeInteger(delta)||Math.abs(delta)>20000)return Promise.resolve(false);
  const operation=waterWrites.then(async()=>{
    if(busy){notify("Идёт сохранение другой записи. Повторите действие.");return false;}
    const saved=await change(s=>{s.water[date]=Math.max(0,Math.min(20000,(s.water[date]||0)+delta));});
    if(saved)render();
    return saved;
  });
  // A failed action must not poison the following taps.
  waterWrites=operation.catch(()=>{notify("Не удалось записать количество воды. Попробуйте ещё раз.");return false;});
  return waterWrites;
}
async function change(fn) {
  if(appUpdateInProgress){notify("Идёт обновление приложения.");return false;}
  if (storageProblem) {
    notify(storageProblem);
    return false;
  }
  if (busy) return false;
  const next = structuredClone(S);
  fn(next);
  if (next.completedDays?.length) {
    const confirmedDates=new Set(next.completedDays.map(row=>row.date));
    const before = nutritionByDate(S,confirmedDates),
      after = nutritionByDate(next,confirmedDates);
    next.completedDays = next.completedDays.filter(
      ({ date }) =>
        JSON.stringify(before.get(date)) === JSON.stringify(after.get(date)),
    );
  }
  if (!valid(next)) {
    notify("Проверьте введённые данные");
    return false;
  }
  return replaceData(next, false);
}
function nutritionByDate(state,dates=null) {
  const values = new Map();
  for (const entries of [state.food,state.supps]) for(const entry of entries) {
    if(dates&&!dates.has(entry.date))continue;
    if (!values.has(entry.date)) values.set(entry.date, []);
    values.get(entry.date).push(entry);
  }
  return values;
}
let dateIndex;
function byDate(collection, date) {
  dateIndex ??= new Map();
  if (!dateIndex.has(collection)) {
    const index = new Map();
    for (const entry of S[collection] || []) {
      if (!index.has(entry.date)) index.set(entry.date, []);
      index.get(entry.date).push(entry);
    }
    dateIndex.set(collection, index);
  }
  return dateIndex.get(collection).get(date) || [];
}
const dayFood = (d) => byDate("food", d),
  daySport = (d) => byDate("sport", d),
  daySupp = (d) => byDate("supps", d);
// Derived values belong to one immutable committed diary snapshot only.
function familySnapshotCache(limit){
 let owner,values=new Map();
 return (snapshot,key,compute)=>{
   if(owner!==snapshot){owner=snapshot;values=new Map();}
   if(values.has(key))return values.get(key);
   const value=compute();
   if(values.size>=limit)values.delete(values.keys().next().value);
   values.set(key,value);
   return value;
 };
}
const dailyTotalsCache=familySnapshotCache(800);
const totals = (d) => dailyTotalsCache(S,d,()=>Object.freeze(E.sum(dayFood(d), daySupp(d))));
// A committed diary snapshot is immutable; index its target history once.
let goalIndexSnapshot, goalIndex=[];
function indexedTargetAt(history,date){
  if(goalIndexSnapshot!==history){
    goalIndexSnapshot=history;
    goalIndex=[...history].sort((a,b)=>a.from.localeCompare(b.from));
  }
  let low=0,high=goalIndex.length;
  while(low<high){
    const mid=(low+high)>>>1;
    if(goalIndex[mid].from<=date)low=mid+1;else high=mid;
  }
  return low?goalIndex[low-1].targets:null;
}
const baseGoalsAt = (d) =>
  indexedTargetAt(S.goalHistory,d) ||
  Object.fromEntries(targetKeys.map((k) => [k, 0]));
const goalsAt = (d) => {
  const b = baseGoalsAt(d),
    x = dayPlan23(d);
  return x ? { ...b, ...x.targets } : b;
};
const fmt = (x, d = 0) => (x == null ? "—" : num(x, d));
const recorded = (d) => dayFood(d).length + daySupp(d).length > 0;
function energyDay(d) {
  let a = daySport(d),
    known = a.filter((x) => x.energy);
  return {
    net: known.reduce((s, x) => s + x.energy.net, 0),
    unknown: a.length - known.length,
    count: a.length,
  };
}
function advice(d) {
  const t = totals(d),
    p = goalsAt(d);
  if (d !== today())
    return "Исторический день: показаны записи и действовавшие тогда ориентиры.";
  if (!eligible22())
    return "Режим наблюдения: автоматические советы отключены.";
  if (!recorded(d))
    return "Добавьте первый приём пищи. Помощник будет анализировать только реальные записи, а не угадывать ваш рацион.";
  if (!p.k && !p.p && !p.fib)
    return "Питание записано. В настройках можно задать личные ориентиры, чтобы сравнивать с ними записи.";
  const out = [];
  if (p.k && t.k !== null && t.k > p.k)
    out.push(
      `Записанная калорийность выше вашего ориентира на ${num(t.k - p.k)} ккал. Не нужно компенсировать это голоданием или тренировкой.`,
    );
  if (p.p && t.p !== null && t.p < p.p && d === today() && !completeDay(d))
    out.push(
      `До выбранного ориентира по белку осталось ${num(p.p - t.p, 1)} г. Если планируете ещё есть, можно рассмотреть подходящий вам белковый продукт.`,
    );
  if (
    p.fib &&
    t.fib !== null &&
    t.fib < p.fib &&
    d === today() &&
    !completeDay(d)
  )
    out.push(
      `Клетчатка пока ${num(t.fib, 1)} из ${num(p.fib)} г. Учитывайте личную переносимость и ограничения.`,
    );
  if (!out.length)
    out.push(
      "Записи сопоставлены с вашими ориентирами. Оценивать питание полезнее по нескольким дням, а не по одному приёму пищи.",
    );
  return out.join(" ");
}
function datebar() {
  return `<div class="date"><button class="iconbtn" data-action="prev" aria-label="Предыдущий день">${icon("left")}</button><label class="date-field"><span aria-hidden="true">${day.split("-").reverse().join(".")}</span><input id="dateInput" type="date" value="${day}" aria-label="Дата"></label><button class="iconbtn" data-action="next" aria-label="Следующий день">${icon("right")}</button>${day !== today() ? '<button class="btn secondary" data-action="today">Сегодня</button>' : ""}</div>`;
}
function metric(k, label, color, t) {
  let v = t[k],
    g = goalsAt(day)[k];
  return `<div class="macro"><div class="row between"><span>${label}</span><b>${fmt(v, 1)}${g ? " / " + num(g) : ""} г</b></div><div class="track"><div class="fill" style="width:${g && v !== null ? Math.min(100, (v / g) * 100) : 0}%;background:${color}"></div></div></div>`;
}
function heading(title, sub) {
  return `<h1>${title}</h1><p class="muted">${sub}</p>`;
}
function summary() {
  if(orbitEnabled())return orbitFoodSummary();
  const t=recorded(day)?totals(day):null,g=goalsAt(day),k=t?.k??null;
  const ratio=g.k>0&&Number.isFinite(k)?Math.max(0,Math.min(100,k/g.k*100)):0;
  const note=g.k>0&&k!==null?(k>g.k?"Сверх ориентира ":"Осталось ")+num(Math.abs(g.k-k))+" ккал":!t?"Нет записей":k===null?"Неполные данные":"Ориентир не задан";
  const macros=[["p","Белки"],["f","Жиры"],["c","Углеводы"],["fib","Клетчатка"]].map(([key,label])=>`<div><small>${label}</small><strong>${fmt(t?.[key],1)} <small>г</small></strong>${g[key]>0?`<span class="atelier-diary-target">из ${num(g[key])} г</span>`:""}</div>`).join("");
  return `<section class="card atelier-diary-summary"><div class="atelier-diary-energy"><div><small>Записано за день</small><div><strong>${fmt(k)}</strong> <span>ккал</span></div></div><span class="atelier-diary-note">${note}</span></div>${g.k>0?`<div class="atelier-diary-meter" role="img" aria-label="${k===null?"Нет данных":num(k)+" из "+num(g.k)+" ккал"}"><i style="width:${ratio}%"></i></div>`:""}<div class="atelier-diary-macros">${macros}</div></section>`;
}
function foodRows(m,list=dayFood(day).filter(x=>x.meal===m)) {
  return list.length?list.slice(0,100).map(e=>{
    const energy=Number.isFinite(e.product.k)?fmt(e.product.k*e.grams/100):"—";
    const name=esc(e.product.name),key=esc(e.id);
    return `<div class="atelier-food-row" data-food-swipe><div class="atelier-food-reveal" inert><button type="button" data-action="editfood" data-id="${key}" tabindex="-1" aria-label="Изменить порцию: ${name}">Порция</button></div><button class="atelier-food-face" type="button" data-action="editfood" data-id="${key}" aria-label="Изменить запись: ${name}"><span class="atelier-food-name"><b>${name}</b><small>${amountLabel(e)}</small></span><span class="atelier-food-energy"><b>${energy}</b><small>ккал</small></span>${icon("right")}</button></div>`;
  }).join("")+(list.length>100?`<p class="muted">Показано 100 из ${num(list.length)} записей. Полный список доступен через редактирование приёма.</p>`:""):'<p class="atelier-meal-empty">Пока ничего не записано</p>';
}
function meals() {
  const groups=new Map(MEALS.map(m=>[m,[]]));
  for(const entry of dayFood(day))groups.get(entry.meal)?.push(entry);
  return MEALS.map(m=>{
    const list=groups.get(m),energy=list.length?E.sum(list).k:null;
    const photo=S.foodPhotos?.find(x=>x.date===day&&x.meal===m);
    return `<section class="card atelier-meal-card"><div class="atelier-meal-header"><div><h2>${m}</h2><small>${list.length?num(list.length)+" поз. · "+fmt(energy)+" ккал":"Нет записей"}</small></div><div class="atelier-meal-controls">${list.length?`<button class="iconbtn" data-action="edit-meal" data-meal="${m}" aria-label="Изменить приём пищи: ${m}">${icon("edit")}</button>`:""}<button class="iconbtn atelier-meal-add" data-action="addfood" data-meal="${m}" aria-label="Добавить продукты: ${m}">${icon("plus")}</button></div></div>
    ${photo?`<button class="atelier-meal-photo" type="button" data-action="food-photo" data-date="${day}" data-meal="${m}" aria-label="Открыть фото: ${m}"><img src="${esc(photo.image)}" alt="" loading="lazy" decoding="async"><span>Фото блюда</span></button>`:""}
    <div class="atelier-meal-entries">${foodRows(m,list)}</div>${photo?"":`<div class="atelier-meal-photo-action">${mealPhotoButton(day,m)}</div>`}</section>`;
  }).join("");
}
function foodPage() {
  return (
    `<div class="evo-day-heading"><h1>${familyHasModule("nutrition")?"Питание":"Кухня"}</h1>${datebar()}</div>` +
    `<nav class="atelier-section-tabs" data-atelier-group="food" aria-label="Разделы питания">
      <button class="btn secondary" data-signature-target="food-journal">Записи</button>
      <button class="btn secondary" data-signature-target="food-recipes">Рецепты</button>
      <button class="btn secondary" data-signature-target="food-nutrients">Нутриенты</button>
      <button class="btn secondary" data-action="open-planner">План питания</button>
    </nav>` +
    resumeDraftPanel() +
    `<div id="food-journal" class="evo-section" tabindex="-1">${summary()}<section class="atelier-diary-actions" aria-label="Действия с дневником"><button class="btn" data-action="addfood">${icon("plus")} Записать еду</button><button class="btn secondary" data-action="scan-direct">Штрихкод</button><details><summary>Другие действия</summary><div class="row wrap"><button class="btn secondary" data-action="ocr-open">Этикетка</button><button class="btn plain" data-action="copy-day">Скопировать рацион</button></div></details></section>` +
    (orbitEnabled()?orbitMealList():meals()) + completion22() + `</div>` +
    `<div class="evo-section" id="food-nutrients" tabindex="-1">${nutritionDetails(day)}${trainingPlan23()}${suppPanel()}${sportsPlanPanel()}</div>` +
    recipesPanel() +
    `<section class="card" data-atelier-companion="food-recipes"><div class="row between wrap"><h2>Мои продукты</h2><button class="btn secondary" data-action="newproduct">Свой продукт</button></div>${
      S.custom.some((x) => x.source !== "Мой рецепт")
        ? S.custom
            .filter((x) => x.source !== "Мой рецепт")
            .slice(0, 40)
            .map(
              (f) =>
                `<div class="entry row"><div class="grow"><b>${esc(f.name)}</b><div class="muted">${fmt(f.k)} ккал / 100 ${Food.labels[Food.baseUnit(f)]}</div></div><button class="iconbtn" data-action="edit-product" data-id="${esc(f.id)}" aria-label="Редактировать продукт">${icon("edit")}</button><button class="iconbtn" data-action="addcustom" data-id="${esc(f.id)}" aria-label="Добавить">${icon("plus")}</button></div>`,
            )
            .join("")
        : '<p class="notice">Сохраните данные с упаковки, чтобы быстро добавлять любимые продукты.</p>'
    }</section>`
  );
}
const reminderKinds=[["nutrition","Дневник питания","20:00"],["water","Вода","12:00"],["training","Тренировки","18:00"],["recovery","Восстановление","22:00"]];
function reminderTime(value){
  if(typeof value!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return null;
  const [h,m]=value.split(":").map(Number);return h*60+m;
}
function reminderClock(minutes){
  return Number.isInteger(minutes)&&minutes>=0&&minutes<1440?String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0"):null;
}
function reminderSettingsCard(){
  return '<section class="card" id="localReminderSettings"><h2>Напоминания</h2><p class="muted">Ежедневные напоминания по вашему расписанию. Работают на устройстве и по умолчанию выключены.</p>'+
    (SytoPlatform.capabilities().notifications?'<button type="button" class="btn secondary full" data-action="reminders-open">Настроить напоминания</button>':'<p class="muted">Системные напоминания недоступны в этой сборке.</p>')+'</section>';
}
let reminderOperation=false;
function reminderPanel(result){
  const rows=new Map((Array.isArray(result?.reminders)?result.reminders:[]).filter(x=>reminderClock(x.minutes)!==null).map(x=>[x.kind,x.minutes]));
  const allowed=result?.allowed===true;
  return '<p class="notice">'+(allowed?"Системные уведомления разрешены.":"Нет разрешения на уведомления. Запросите доступ или проверьте системные настройки.")+'</p>'+
    (!allowed?'<button class="btn secondary full" type="button" data-action="reminders-permission">Запросить разрешение</button>':"")+
    reminderKinds.map(([kind,label,initial])=>'<form class="entry" data-reminder-kind="'+kind+'"><h3>'+esc(label)+'</h3><p class="muted">'+(rows.has(kind)?"Расписание сохранено · "+reminderClock(rows.get(kind)):"Не настроено")+'</p><label>Ежедневное время<input required name="time" type="time" value="'+(reminderClock(rows.get(kind))||initial)+'"></label><div class="row wrap"><button type="submit" class="btn secondary" '+(allowed?"":"disabled")+'>Сохранить напоминание</button>'+(rows.has(kind)?'<button type="button" class="btn plain" data-action="reminders-cancel" data-kind="'+kind+'">Отключить</button>':"")+'</div></form>').join("")+
    '<p class="muted">Доставка зависит от системных разрешений, режима фокусирования и энергосбережения. Настройки хранятся на этом устройстве и не входят в резервную копию дневника. На Android после принудительной остановки откройте приложение снова.</p>';
}
async function reminderRun(method,params){
  if(reminderOperation||!SytoPlatform.capabilities().notifications)return;
  reminderOperation=true;
  const host=document.getElementById("localReminderPanel");
  const controls=host?[...host.querySelectorAll("button,input")]:[];
  const disabled=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
  try{
    const result=await SytoPlatform[method](params);
    if(host?.isConnected&&document.getElementById("sheet")?.open)host.innerHTML=reminderPanel(result);
    if(method==="scheduleReminder")notify("Расписание сохранено");
    if(method==="cancelReminder")notify("Напоминание отключено");
  }catch{
    if(host?.isConnected){controls.forEach((el,i)=>el.disabled=disabled[i]);if(method==="reminderStatus")host.textContent="Не удалось получить состояние уведомлений.";}
    notify("Не удалось выполнить действие. Проверьте системные настройки.");
  }finally{reminderOperation=false;}
}
document.addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(button?.dataset.action==="reminders-open"&&!reminderOperation){
    if(!SytoPlatform.capabilities().notifications)return;
    openSheet("Напоминания",'<div id="localReminderPanel"><p class="muted">Проверка разрешений…</p></div>');
    reminderRun("reminderStatus");
  }else if(button?.dataset.action==="reminders-permission")reminderRun("reminderPermission");
  else if(button?.dataset.action==="reminders-cancel"&&reminderKinds.some(x=>x[0]===button.dataset.kind))reminderRun("cancelReminder",button.dataset.kind);
});
document.addEventListener("submit",event=>{
  const form=event.target,kind=form.dataset.reminderKind;
  if(!kind||!form.closest("#localReminderPanel"))return;
  event.preventDefault();
  const minutes=reminderTime(form.elements.time.value);
  if(minutes===null||!reminderKinds.some(x=>x[0]===kind))return;
  reminderRun("scheduleReminder",{kind,minutes});
});
function privacySettingsCard(){
  const available=SytoPlatform.capabilities().biometric;
  return '<section class="card"><h2>Защита доступа</h2><p class="muted">Блокировка дневника при выходе из приложения. По умолчанию выключена.</p>'+
    (available?'<button type="button" class="btn secondary full" data-action="privacy-open">Настроить защиту</button>':'<p class="muted">Системная блокировка приложения недоступна в этой сборке.</p>')+'</section>';
}
function privacyPanel(status){
  const enabled=status?.enabled===true,available=status?.available===true;
  return '<p><b>'+(enabled?"Защита включена":"Защита выключена")+'</b></p>'+
    (available?'<p class="muted">Для изменения настройки подтвердите личность через системный экран. Доступны Face ID, Touch ID, отпечаток пальца или код блокировки устройства — в зависимости от телефона.</p><button class="btn full" type="button" data-action="privacy-toggle" data-enabled="'+(!enabled)+'">'+(enabled?"Отключить защиту":"Включить защиту")+'</button>':'<p class="notice">Защита недоступна. Проверьте версию системы и настройте блокировку экрана телефона.</p>')+
    '<p class="muted">При включённой защите содержимое закрывается при сворачивании. На Android блокируются скриншоты; на iOS обычные скриншоты не блокируются. База данных и экспортируемая резервная копия дополнительно не шифруются. Не удаляйте приложение для восстановления доступа: это может удалить дневник.</p>';
}
let privacyOperation=false;
async function privacyRun(next){
  if(privacyOperation||!SytoPlatform.capabilities().biometric)return;
  const host=document.getElementById("privacyPanel");
  if(!host)return;
  privacyOperation=true;
  const controls=[...host.querySelectorAll("button")];controls.forEach(b=>b.disabled=true);
  try{
    const status=next===undefined?await SytoPlatform.privacyStatus():await SytoPlatform.privacySet(next);
    if(host.isConnected&&document.getElementById("sheet")?.open)host.innerHTML=privacyPanel(status);
    if(next!==undefined)notify(status.enabled?"Защита включена":"Защита выключена");
  }catch{
    if(host.isConnected){controls.forEach(b=>b.disabled=false);if(next===undefined)host.textContent="Не удалось проверить доступность системной защиты.";}
    if(next!==undefined)notify("Настройка не изменена. Подтвердите личность и повторите попытку.");
  }finally{privacyOperation=false;}
}
document.addEventListener("click",event=>{
  const b=event.target.closest("button");
  if(b?.dataset.action==="privacy-open"&&!privacyOperation&&SytoPlatform.capabilities().biometric){
    openSheet("Защита доступа",'<div id="privacyPanel"><p class="muted">Проверка системной защиты…</p></div>');
    privacyRun();
  }else if(b?.dataset.action==="privacy-toggle"&&b.closest("#privacyPanel")&&["true","false"].includes(b.dataset.enabled))privacyRun(b.dataset.enabled==="true");
});
function settings() {
  const p = S.person,
    g = baseGoalsAt(effectiveDate()),
    calc = P.estimate(p),
    macro = P.macros(p);
  const options = (o, v) =>
    '<option value="">Выберите</option>' +
    Object.entries(o)
      .map(
        ([k, a]) =>
          `<option value="${k}" ${k === v ? "selected" : ""}>${esc(a[0])}</option>`,
      )
      .join("");
  const field = (k, l, min, max, step = 1) =>
    `<label>${l}<input name="${k}" type="number" min="${min}" max="${max}" step="${step}" value="${p[k] ?? ""}"></label>`;
  return (
    (orbitOrganic()?"<h1>Профиль</h1>":heading(
      orbitEnabled()?"Настройки":"Мой профиль",
      "Цели, оформление, здоровье и хранение данных.",
    )) +
    signatureSettingsIndex() + familyModuleSettings() +
    `<section class="card signature-section" id="settings-profile" tabindex="-1"><h2>Личные данные и цели</h2><form id="personForm"><p class="muted">Изменение профиля не затрагивает прошлые записи и не меняет цель по калориям без вашего подтверждения.</p><label>Имя<input name="name" maxlength="80" value="${esc(S.profile.name)}"></label><label>Пол (для расчёта обмена веществ)<select name="sex">${options({ m: ["Мужской"], f: ["Женский"] }, p.sex)}</select></label><div class="grid">${field("age", "Возраст, лет", 13, 100)}${field("height", "Рост, см", 100, 250)}${field("weight", "Вес, кг", 25, 400, 0.1)}</div><label>Цель<select name="goal">${options(E.G, p.goal)}</select></label><div class="family-profile-target">${field("targetWeight", "Желаемый вес, кг", 25, 400, 0.1)}<small class="muted">Необязательное поле. Действует с ${dateLabel(effectiveDate())}. Очищение поля убирает цель веса с этой даты.</small></div><label>Бытовая активность (без тренировок)<select name="pal">${options(E.PAL, p.pal)}</select></label><details><summary>Тренировки, замеры и предпочтения</summary><div class="grid">${field("bodyFat", "Доля жира, %", 3, 70, 0.1)}${field("steps", "Обычное число шагов за день", 0, 100000)}${field("sessionMinutes", "Обычная длительность занятия, мин", 5, 720)}${field("trainFreq", "Тренировок в неделю", 0, 14)}</div><label>Опыт тренировок<select name="experience">${options({ new: ["Начинаю"], regular: ["Тренируюсь регулярно"], advanced: ["Опытный спортсмен"] }, p.experience)}</select></label><label>Рацион<select name="preference">${options({ any: ["Без ограничений"], vegetarian: ["Вегетарианский"], vegan: ["Растительный"] }, p.preference)}</select></label><label>Виды спорта<input name="sports" maxlength="200" value="${esc(p.sports)}"></label><label>Предпочтения<input name="prefs" maxlength="200" value="${esc(p.prefs)}"></label><label>Аллергии и ограничения питания<input name="allergies" maxlength="200" value="${esc(p.allergies)}"></label></details>${atelierSwitch("restricted","Режим наблюдения","Отключить автоматические ориентиры при особых состояниях или ограничениях",!!p.restricted)}<p class="notice">Автоматические оценки только для здоровых взрослых 19–78 лет. При беременности, кормлении, медицинских ограничениях или восстановлении включите режим наблюдения.</p><button class="btn full">Сохранить профиль</button></form></section><div class="signature-section" id="settings-energy" tabindex="-1"><section class="card"><h2>Расчёт энергии</h2>${calc ? `<div class="grid"><div><p class="muted">Обмен в покое</p><div class="big">${num(calc.bmr)}</div></div><div><p class="muted">Расход без спорта</p><div class="big">${num(calc.base)}</div></div></div><p class="notice">Расчёт Миффлина — Сан Жеора и выбранный уровень бытовой активности. Шаги отдельно не прибавляются. Тренировки считаются отдельно.${p.steps ? ` Обычная активность — ${num(p.steps)} шагов в день.` : ""}</p>${calc.target !== null ? `<p>Стартовый ориентир: <b>${num(calc.target)} ккал</b> без тренировок.</p>${macro ? `<p>Б ${macro.p} · Ж ${macro.f} · У ${macro.c} г; клетчатка ${macro.fib} г.</p><p class="muted">Справочный ориентир общей воды — ${num(macro.totalWater / 1000, 1)} л в сутки вместе с пищей и напитками. Цель для питьевой воды задаётся отдельно.</p><p class="notice">Стартовая оценка: белок ${macro.rate} г/кг расчётной массы ${macro.ref} кг, жиры ${macro.fatShare * 100}% калорий, остальное — углеводы. Это не индивидуальное медицинское назначение.</p>` : ""}<button class="btn secondary full" data-action="applyestimate">Применить с ${dateLabel(effectiveDate())}</button>` : "<p>Калорийная цель не назначается.</p>"}` : '<p class="notice">Заполните профиль или используйте режим наблюдения.</p>'}</section>${observedEnergyPanel()}${adaptationPanel()}${recommendationHistoryPanel()}</div><section class="card signature-section" id="settings-targets" tabindex="-1"><h2>Ручные ориентиры</h2><form id="profileForm"><input type="hidden" name="name" value="${esc(S.profile.name)}"><p class="notice">Ноль — нет цели для показателя. Значения действуют с ${dateLabel(effectiveDate())}. Прошлые дни сохраняют прежние ориентиры.</p><div class="grid">${[
      ["k", "Калории, ккал", 10000],
      ["p", "Белки, г", 1000],
      ["f", "Жиры, г", 1000],
      ["c", "Углеводы, г", 1000],
      ["fib", "Клетчатка, г", 1000],
      ["water", "Вода, мл", 10000],
    ]
      .map(
        ([k, l, m]) =>
          `<label>${l}<input name="${k}" type="number" min="0" max="${m}" step="1" required value="${g[k]}"></label>`,
      )
      .join(
        "",
      )}</div><button class="btn full">Сохранить ориентиры</button></form></section><div class="signature-section" id="settings-view" tabindex="-1">${viewOptions()}${reminderSettingsCard()}${privacySettingsCard()}</div><div class="signature-section" id="settings-health" tabindex="-1">${healthSettingsCard()}</div><section class="card signature-section" id="settings-backup" tabindex="-1"><h2>Данные и резервные копии</h2>${signatureBackupSummary(S)}<p class="notice">Дневник хранится на этом устройстве. Удаление приложения или данных браузера может удалить записи. Резервная копия JSON содержит личные данные и не зашифрована. Храните её в защищённом месте.</p><button class="btn secondary full" data-action="export">Скачать резервную копию</button><button class="btn plain full" style="margin-top:8px" data-action="import">Восстановить из копии</button><p class="muted">Перед заменой дневника приложение проверит файл и покажет количество записей. Незавершённые локальные черновики не входят в копию.</p><details><summary>Предыдущие версии</summary><p class="muted">Копия дневника, сделанная перед последним восстановлением, хранится отдельно. Его можно скачать без замены текущего дневника.</p><button class="btn secondary full" data-action="export-previous">Скачать предыдущую копию</button><button class="btn plain full" data-action="undo-import">Восстановить предыдущую копию</button><button class="btn plain full" data-action="export-v1">Скачать данные 0.1</button><button class="btn plain full" data-action="export-v2">Скачать данные 0.2.3</button></details></section>`
  );
}
function effectiveDate() {
  return completeDay(today()) ? shift(today(), 1) : today();
}
function setTargets(s, t, source = "manual", from = effectiveDate(), recommendationId) {
  const targets = Object.fromEntries(targetKeys.map((k) => [k, t[k]]));
  if (s.person.targetWeight != null) targets.weight = s.person.targetWeight;
  s.profile = {
    ...s.profile,
    ...Object.fromEntries(targetKeys.map((k) => [k, targets[k]])),
  };
  s.goalHistory = s.goalHistory.filter((x) => x.from !== from);
  s.goalHistory.push({ from, targets, source, basis: SytoIntelligence.basis(s.person), ...(recommendationId ? {recommendationId} : {}) });
}
let atelierPreviousPage=null;
function render() {
  if(!familyModulePageAllowed(page))page="home";
  if(adaptiveFocus==="recover"&&!familyHasModule("recovery"))adaptiveFocus="fuel";
  const previous=atelierPreviousPage;
  const view=page==="home"&&adaptiveFocus==="recover"?"recovery":page;
  const restoreDetails=orbitEnabled()&&document.documentElement.dataset.orbitPage===view
    ? [...document.querySelectorAll("#main details[data-orbit-remember][open]")].map(el=>el.dataset.orbitRemember):[];
  atelierPreviousPage=page;
  document.documentElement.dataset.theme = S.view?.theme || "system";
  document.documentElement.dataset.dense = String(Boolean(S.view?.dense));
  applyAdaptiveAccent();
  orbitApply();
  document.documentElement.dataset.orbitPage=view;
  syncSignatureTheme();
  const nav = [
    ["home", "Главная", "home"],
    ...(familyHasModule("nutrition")||familyHasModule("kitchen")?[["food",familyHasModule("nutrition")?"Питание":"Кухня","food"]]:[]),
    ...(familyHasModule("athlete")?[["sport","Спорт","sport"]]:[]),
    ...(familyModulePageAllowed("progress")?[["progress","Прогресс","chart"]]:[]),
    ...(orbitEnabled()?[["settings","Профиль","user"]]:[]),
  ];
  $("#nav").style.setProperty("--family-nav-count",String(nav.length));
  $("#nav").innerHTML = nav
    .map(
      ([p, n, i], index) =>
        `<button data-action="nav" data-page="${p}" class="${page === p || (page === "planner" && p === "food") ? "on" : ""}" ${page === p || (page === "planner" && p === "food") ? 'aria-current="page"' : ""}>${icon(i)}${orbitEnabled()?`<span class="orbit-nav-label">${n}</span>`:n}</button>${index === 1 && !orbitEnabled() && familyHasModule("nutrition") ? `<button class="adaptive-fab" data-action="addfood" aria-label="Быстро добавить питание">${icon("plus")}</button>` : ""}`,
    )
    .join("");
  $("#settingsIcon").innerHTML = icon(orbitOrganic()?"user":"gear");
  $("#watchLink")?.remove();
  if(orbitOrganic()&&view==="home"){
    const link=document.createElement("button");
    link.type="button";link.id="watchLink";
    link.dataset.action="nav";link.dataset.page="settings";link.dataset.section="settings-health";
    link.innerHTML=icon("watch")+"Часы";
    $("#settingsIcon").before(link);
  }
  $("#main").innerHTML =
    (storageProblem
      ? `<section class="card err">${esc(storageProblem)}</section>`
      : "") +
    (
      {
        home,
        food: foodPage,
        planner: plannerPage,
        sport: sportPage,
        progress: progress22,
        settings,
      }[page] || home
    )();
  familyFilterWorkspace();
  atelierRestoreSections();
  if(orbitEnabled()){
    for(const el of document.querySelectorAll("#main details[data-orbit-remember]"))if(restoreDetails.includes(el.dataset.orbitRemember))el.open=true;
    orbitRestoreNight();
  }
  if(previous!==null&&previous!==page)atelierMotion($("#main"));
}
let sheetTrigger, sheetTriggerKey;
function openSheet(title, html) {
  stopLiveScan();
  if (!$("#sheet").open) {
    sheetTrigger = document.activeElement;
    const d=sheetTrigger?.dataset||{};
    sheetTriggerKey={id:sheetTrigger?.id||"",action:d.action||"",page:d.page||"",meal:d.meal||"",key:d.id||""};
  }
  // Old messages must not cover the next form.
  $("#toast").classList.add("hidden");
  $("#sheetbody").innerHTML =
    `<div class="row between sheethead"><h2 id="sheetTitle">${title}</h2><button autofocus class="iconbtn" data-action="close" aria-label="Закрыть">${icon("close")}</button></div>${html}`;
  const opening=!$("#sheet").open;
  if (opening) $("#sheet").showModal();
  if(orbitEnabled()&&orbitEffects&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&opening)$("#sheet").animate?.([{opacity:0,transform:"translateY(18px)"},{opacity:1,transform:"translateY(0)"}],{duration:220,easing:"cubic-bezier(.2,.75,.25,1)"});
  $("#sheetbody").querySelector('[data-action="close"]').focus({preventScroll:true});
  $("#sheetbody").scrollTop = 0;
}
function closeSheet() {
  if ($("#sheet").open) $("#sheet").close();
}
function dismissSheet(){
  if(!$("#sheet").open)return false;
  if(busy){notify("Дождитесь сохранения записи.");return true;}
  if(!rememberScanDraft()){notify("Не удалось сохранить черновик. Сохраните запись перед закрытием.");return true;}
  closeSheet();refreshDraftResume();return true;
}
function familyBackDestination({sheet,writing,section,view,screen}){
 if(writing)return "stay";
 if(sheet)return "sheet";
 if(screen==="settings"&&section)return "settings";
 if(screen==="home"&&view==="recover")return "home";
 if(screen==="planner")return "food";
 if(screen!=="home")return "home";
 return "background";
}
function familyHandleBack(){
 const action=familyBackDestination({sheet:$("#sheet").open,writing:busy,section:orbitEnabled()&&orbitSettingsOpen,view:adaptiveFocus,screen:page});
 if(action==="stay"){notify("Дождитесь сохранения записи.");return true;}
 if(action==="sheet")return dismissSheet();
 if(action==="settings"){orbitSettingsView(false);window.scrollTo(0,0);document.querySelector(".orbit-settings-index button")?.focus({preventScroll:true});return true;}
 if(action==="background")return false;
 page=action;if(page==="home")adaptiveFocus="fuel";
 render();window.scrollTo(0,0);return true;
}
window.SytoHandleBack=familyHandleBack;
$("#sheet").addEventListener("cancel",e=>{e.preventDefault();dismissSheet();});
$("#sheet").addEventListener("close", () => {
  const toast=$("#toast");
  if(toast.parentElement!==document.body)document.body.append(toast);
  if($("#sheet").open)return;
  if (sheetTrigger?.isConnected) {sheetTrigger.focus({ preventScroll: true });return;}
  const k=sheetTriggerKey;
  if(!k)return;
  const target=(k.id&&document.getElementById(k.id))||[...document.querySelectorAll("button[data-action]")].find(b=>k.action&&b.dataset.action===k.action&&(b.dataset.page||"")===k.page&&(b.dataset.meal||"")===k.meal&&(b.dataset.id||"")===k.key);
  target?.focus({preventScroll:true});
});
function done(msg) {
  if ($("#batchForm,#recipeForm,#productForm,#scanForm")) clearScanDraft();
  closeSheet();
  render();
  notify(msg);
}
const mealGuess = () => {
  let h = new Date().getHours();
  return h < 11 ? MEALS[0] : h < 16 ? MEALS[1] : h < 21 ? MEALS[2] : MEALS[3];
};
const mealSelect = (m) =>
  `<label>Приём пищи<select name="meal">${MEALS.map((x) => `<option ${x === m ? "selected" : ""}>${x}</option>`).join("")}</select></label>`;
let pendingMeal = "Обед",
  editingId = null,
  singleFood = null;
function portion(f, m, e) {
  editingId = e?.id || null;
  singleFood = e ? structuredClone(storedFoodItem(e)) : newFoodItem(f);
  openSheet(
    e ? "Изменить запись" : "Размер порции",
    `<form id="portionForm"><h3>${esc(f.name)}</h3><p class="muted">${fmt(f.k)} ккал / 100 ${f.unit === "ml" ? "мл" : "г"}</p>${mealSelect(m)}${quantityControls(singleFood, "single")}<p id="portionPreview" class="advice"></p><button class="btn full">${e ? "Сохранить изменения" : "Добавить в дневник"}</button>${e ? '<button type="button" class="btn danger full" style="margin-top:8px" data-action="deletefood">Удалить запись</button>' : ""}</form>`,
  );
  preview();
}
function preview() {
  if (!singleFood || !$("#portionPreview")) return;
  const t = E.sum([singleFood]);
  $("#portionPreview").textContent =
    `${fmt(t.k)} ккал · Б ${fmt(t.p, 1)} · Ж ${fmt(t.f, 1)} · У ${fmt(t.c, 1)} г`;
}
let returnToMeal = null;
function saveMealDraft() {
  const form = $("#batchForm");
  if (form)
    returnToMeal = {
      meal: form.elements.meal.value,
      items: structuredClone(cart),
      editing: editedMeal,
      ids: [...editedProducts],
      day: cartDay,
      plan: cartPlan,
      template: form.elements.template?.value || "",
      search: mealSearchContext(),
    };
}
function scannedMealIndex(items,product){
  if(!product)return -1;
  return items.findIndex(({product:p})=>
    (p.id && p.id===product.id) || SytoScan.equivalent(p.barcode,product.barcode)
  );
}
function restoreMealDraft(product, corrected=false) {
  const draft = returnToMeal;
  returnToMeal = null;
  foodPicker(
    draft?.meal || mealGuess(),
    draft ? null : product,
    false,
    draft?.plan,
  );
  if (!draft) return;
  cart = draft.items;
  cartDay = draft.day;
  editedMeal = draft.editing;
  editedProducts = draft.ids;
  const form=$("#batchForm");
  if(form.elements.template && typeof draft.template==="string")form.elements.template.value=draft.template.slice(0,120);
  const existing=scannedMealIndex(cart,product);
  if(product && existing<0)cart.push(mealDraftFoodItem(product,cartDay,!cartPlan));
  if(existing>=0 && corrected){
    const row=cart[existing];
    const sameUnit=Food.baseUnit(row.product)===Food.baseUnit(product);
    row.product=C.snapshot(product);
    if(!sameUnit)row.grams=0;
    if(!sameUnit || !Food.validQuantity(row))delete row.quantity;
  }
  restoreMealSearchContext(draft.search);
  renderCart();
  if(product)rememberScanDraft();
  if(existing>=0){
    focusCartPortion(existing);
    notify(corrected?"Этикетка обновлена. Проверьте количество.":"Продукт уже выбран. Можно изменить количество.");
  }
}
function productForm(product, barcode, confirmOCR = false) {
  openSheet(
    product?.id ? "Изменить продукт" : "Данные с этикетки",
    `<form id="productForm" data-ocr="${confirmOCR ? 1 : 0}">
  <input type="hidden" name="recordId" value="${esc(product?.id || "")}">
  <input type="hidden" name="barcode" value="${esc(barcode || product?.barcode || "")}">
  <label>Название<input name="name" required maxlength="120" value="${esc(product?.name || "")}" placeholder="Название с упаковки"></label>
  <label>Единицы на этикетке<select name="unit"><option value="g">На 100 г</option><option value="ml" ${product?.unit === "ml" ? "selected" : ""}>На 100 мл</option></select></label>
  <label>Категория<select name="category">${Object.entries(catLabels23)
    .filter(([key]) => key !== "all")
    .map(
      ([key, label]) =>
        `<option value="${key}" ${key === (product?.category23 || "custom") ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("")}</select></label>
  <p class="notice">Оставьте неизвестные значения пустыми. Ноль нужен только если он указан на упаковке.</p>
  <div class="grid">${[
    ["k", "Калории, ккал", 1000],
    ["p", "Белки, г", 100],
    ["f", "Жиры, г", 100],
    ["c", "Углеводы, г", 100],
    ["fib", "Клетчатка, г", 100],
  ]
    .map(
      ([k, label, max]) =>
        `<label>${label}<input name="${k}" type="number" min="0" max="${max}" step="any" value="${product?.[k] ?? ""}"></label>`,
    )
    .join("")}</div>
  ${extraFields(product?.extras)}${portionFields(product)}
  ${confirmOCR ? '<label class="check"><input type="checkbox" name="verifiedOCR" required>Я сверил название, единицы и значения с этикеткой</label>' : ""}
  <button class="btn full">Сохранить продукт</button>
  ${returnToMeal ? '<button type="button" class="btn plain full" data-action="back-to-meal">Вернуться к приёму пищи</button>' : ""}</form>`,
  );
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { action, meal, id } = button.dataset;
  if (action === "edit-meal") foodPicker(meal, null, true);
  if (action === "label-food") {
    saveMealDraft();
    productForm();
  }
  if (action === "edit-product") {
    returnToMeal = null;
    productForm(S.custom.find((x) => x.id === id));
  }
  if (action === "back-to-meal") restoreMealDraft();
  if (!["repeat-meal", "repeat-combination", "copy-meal"].includes(action)) return;
  const form = $("#batchForm");
  if(!form||!$("#sheet").open)return;
  const selected = form.elements.meal.value;
  const previous =
    action === "copy-meal"
      ? form.elements.copyFrom.value
      : action === "repeat-combination" ? recurringMeal(selected)?.date : recentMealDates().get(selected);
  if(!validDate(previous)||previous>today()){notify("Выберите дату с сохранённым приёмом пищи.");return;}
  const items = dayFood(previous).filter((x) => x.meal === selected);
  if (!items.length) {
    notify("На выбранную дату нет записей для этого приёма пищи.");
    return;
  }
  if (cart.length && !confirm("Заменить выбранные продукты этим приёмом пищи?"))
    return;
  replaceMealCart(items,selected);
});
let editingSport = null;
function weightForm() {
  const date = day <= today() ? day : today();
  const existing = byDate("weights", date)[0];
  const prior=S.weights.filter(x=>x.date<date&&Number.isFinite(x.kg)).reduce((last,x)=>!last||x.date>last.date?x:last,null);
  openSheet(
    "Записать вес",
    `<form id="weightForm"><label>Вес, кг<input name="kg" type="number" inputmode="decimal" min="15" max="500" step="0.1" required value="${existing?.kg ?? ""}" placeholder="Например, 80,5"></label>${!existing&&prior?`<p class="muted" id="weightPreviousHint">Предыдущий замер: ${num(prior.kg,1)} кг · ${dateLabel(prior.date)}</p>`:""}<label>Дата<input name="date" type="date" required max="${today()}" value="${date}"></label><p class="muted" id="weightDateHint">${existing ? "Сохранение обновит измерение за выбранную дату." : "За выбранную дату ещё нет измерения."}</p><button class="btn full">Сохранить</button></form>`,
  );
}
function downloadFile(contents, name) {
  return SytoPlatform.saveBackup(name, contents);
}
async function downloadBackup(previous=false) {
  try {
    const saved = await Store.read(db);
    const data=previous?saved?.previous:saved?.data;
    if(!data&&previous){notify("Предыдущая копия отсутствует.");return;}
    if (!data || !valid(data)) throw new Error("Invalid snapshot");
    await downloadFile(
      await Store.encode(data),
      `syto-backup-${previous?"previous-":""}${today()}.json`,
    );
  } catch {
    notify("Не удалось подготовить копию дневника.");
  }
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action,
    i = b.dataset.id;
  switch (a) {
    case "orbit-sleep":
      if(orbitEnabled())orbitNavigateSleep();
      break;
    case "orbit-analytics-day":
      if(orbitEnabled())orbitOpenAnalyticsDay(b.dataset.date);
      break;
    case "orbit-sleep-tab":
      orbitSelectSleepTab(b.dataset.orbitSleepTab);
      break;
    case "orbit-theme":
      orbitSelectTheme(b.dataset.orbitTheme);
      break;
    case "orbit-accent":
      orbitSelectAccent(b.dataset.orbitAccent);
      break;
    case "orbit-settings-back":
      orbitSettingsView(false);window.scrollTo(0,0);document.querySelector(".orbit-settings-index button")?.focus({preventScroll:true});
      break;
    case "orbit-back":
      if(orbitEnabled())orbitNavigateHome();
      break;
    case "family-recovery":
      if(familyHasModule("recovery")){adaptiveFocus="recover";if(orbitEnabled())orbitNavigateSleep();else{page="home";render();}}
      break;
    case "week-digest-detail": {
      const target=familySectionRoute("progress",b.dataset.section),end=b.dataset.end;
      if(!target||!validDate(end)||end>=today())break;
      day=end;page="progress";periodDays22=7;customPeriod=null;atelierSelected.progress=target;
      render();window.scrollTo(0,0);break;
    }
    case "nav":
      if(!familyModulePageAllowed(b.dataset.page)){notify("Раздел отключён в настройках.");break;}
      page = b.dataset.page;
      if(page==="home"&&orbitEnabled())adaptiveFocus="fuel";
      {
        const section=familySectionRoute(page,b.dataset.section);
        if(section)atelierSelected[page]=section;
        if(page==="settings")orbitSettingsOpen=Boolean(section);
      }
      render();
      window.scrollTo(0, 0);
      break;
    case "settings":
      page = "settings";
      orbitSettingsOpen=false;
      render();
      window.scrollTo(0, 0);
      break;
    case "prev":
      day = shift(day, -1);
      if (page === "progress") customPeriod = null;
      render();
      break;
    case "next":
      day = shift(day, 1);
      if (page === "progress") customPeriod = null;
      render();
      break;
    case "today":
      day = today();
      if (page === "progress") customPeriod = null;
      render();
      break;
    case "close":
      dismissSheet();
      break;
    case "orbit-favorites":
      foodPicker();
      document.querySelector('#batchForm [data-action="favfilter"]')?.click();
      break;
    case "orbit-meal-add":
      if(MEALS.includes(b.dataset.meal))foodPicker(b.dataset.meal);
      break;
    case "orbit-repeat-meal": {
      const meal=b.dataset.meal,source=b.dataset.date;
      if(!MEALS.includes(meal)||dayFood(day).some(x=>x.meal===meal)||!validDate(source)||source>=day||source>today()||previousMealDates(S.food,day,today(),MEALS).get(meal)!==source){notify("Дневник изменился. Выберите приём пищи заново.");render();break;}
      const items=dayFood(source).filter(x=>x.meal===meal);
      if(!items.length)break;
      foodPicker(meal);
      replaceMealCart(items,meal);
      break;
    }
    case "addfood":
      foodPicker(b.dataset.meal);
      break;
    case "choosefood":
    case "addcustom": {
      let f = [...S.custom, ...FOODS].find((x) => x.id === i);
      if (f) foodPicker(a === "choosefood" ? pendingMeal : mealGuess(), f);
      break;
    }
    case "editfood": {
      let e = S.food.find((x) => x.id === i);
      if (e) portion(e.product, e.meal, e);
      break;
    }
    case "newproduct":
      returnToMeal = null;
      productForm();
      break;
    case "deletefood":
      if (
        confirm("Удалить запись?") &&
        (await change(
          (s) => (s.food = s.food.filter((x) => x.id !== editingId)),
        ))
      )
        done("Запись удалена");
      break;
    case "water":
      await queueWater(day,Number(b.dataset.delta));
      break;
    case "addsport":
      sportForm();
      break;
    case "editsport": {
      let e = S.sport.find((x) => x.id === i);
      if (e) sportForm(e);
      break;
    }
    case "deletesport":
      if (
        confirm("Удалить активность?") &&
        (await change(
          (s) => (s.sport = s.sport.filter((x) => x.id !== editingSport)),
        ))
      )
        done("Запись удалена");
      break;
    case "weight":
      weightForm();
      break;
    case "delweight":
      if (
        confirm("Удалить измерение?") &&
        (await change(
          (s) =>
            (s.weights = s.weights.filter((x) => x.date !== b.dataset.date)),
        ))
      )
        render();
      break;
    case "export":
      downloadBackup();
      break;
    case "import":
      $("#importFile").click();
      break;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "foodSearch") filterFood(e.target.value);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "dateInput" && validDate(e.target.value)) {
    day = e.target.value;
    if (page === "progress") customPeriod = null;
    render();
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (!f.reportValidity()) return;
  const d = Object.fromEntries(new FormData(f)),
    n = (k) => Number(d[k]);
  switch (f.id) {
    case "profileForm":
      if (
        await change((s) =>
          setTargets(s, Object.fromEntries(targetKeys.map((k) => [k, n(k)]))),
        )
      ) {
        render();
        notify("Ориентиры сохранены");
      }
      break;
    case "portionForm": {
      const item = {
        id: editingId || id(),
        date: day,
        meal: d.meal,
        ...storedFoodItem(singleFood),
      };
      if (
        await change((s) => {
          let i = s.food.findIndex((x) => x.id === item.id);
          if (i < 0) s.food.push(item);
          else s.food[i] = { ...item, date: s.food[i].date };
        })
      )
        done("Питание сохранено");
      break;
    }
    case "productForm": {
      const prev = S.custom.find((x) => x.id === d.recordId);
      const p = {
        ...prev,
        id: prev?.id || (d.barcode ? "barcode-" + d.barcode : "custom-" + id()),
        name: d.name.trim(),
        unit: d.unit,
        source: "Этикетка",
        category23:
          Object.hasOwn(catLabels23, d.category) && d.category !== "all"
            ? d.category
            : "custom",
        extras: readExtraFields(d),
        portions: readPortions(d),
        ...Object.fromEntries(
          C.keys.map((k) => [k, d[k] === "" ? null : n(k)]),
        ),
      };
      if (d.barcode && SytoScan.validBarcode(d.barcode)) p.barcode = d.barcode;
      if (C.keys.every((k) => p[k] === null) && !Object.keys(p.extras).length) {
        notify("Укажите хотя бы один показатель с этикетки.");
        return;
      }
      if (
        await change((s) => {
          s.custom = s.custom.filter((x) => x.id !== p.id);
          s.custom.push(p);
        })
      ) {
        if (returnToMeal) {
          clearScanDraft();
          restoreMealDraft(p,true);
        } else done("Продукт сохранён");
      }
      break;
    }
    case "sportForm": {
      const old = S.sport.find((x) => x.id === editingSport);
      if (d.type === "hockey" && n("ice") > n("minutes")) {
        notify("Время на льду не может превышать длительность занятия.");
        return;
      }
      if (d.type==="hockey" && !n("ice")) {
        notify("Укажите фактическое время на льду.");
        return;
      }
      const x = {
        id: editingSport || id(),
        date: old?.date || day,
        name: d.name.trim(),
        minutes: n("minutes"),
        sets: n("sets"),
        reps: n("reps"),
        load: n("load"),
        energy: Sport.snapshot(old, d, S.person.restricted ? null : S.person.age),
        details: Sport.activityDetails(d),
      };
      if (
        await change((s) => {
          let i = s.sport.findIndex((y) => y.id === x.id);
          if (i < 0) s.sport.push(x);
          else s.sport[i] = { ...x, date: s.sport[i].date };
        })
      )
        done("Активность сохранена");
      break;
    }
    case "weightForm":
      if (
        validDate(d.date) && d.date <= today() &&
        (await change((s) => {
          s.weights = s.weights.filter((x) => x.date !== d.date);
          s.weights.push({ date: d.date, kg: n("kg") });
        }))
      )
        done("Вес сохранён");
      break;
  }
});
let backupImportGeneration=0;
$("#importFile").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const startingRevision=revision,generation=++backupImportGeneration;
  try {
    if (file.size > 100_000_000) throw new Error("File too large");
    const next = await Store.decode(await file.text(), valid, migrate);
    if(generation!==backupImportGeneration)return;
    if(startingRevision!==revision||busy){
      notify("Дневник изменился во время чтения файла. Выберите копию повторно.");
      return;
    }
    if (
      confirm(
        "Заменить дневник данными из файла?\n\nТекущий дневник: "+signatureBackupText(S)+"\nКопия: "+signatureBackupText(next)+"\n\nПредыдущую версию можно восстановить в настройках. Проверьте незавершённые черновики отдельно.",
      ) &&
      (await replaceData(next, true, startingRevision))
    ) {
      render();
      notify("Копия восстановлена");
    }
  } catch {
    if(generation===backupImportGeneration)notify("Файл повреждён или несовместим с дневником.");
  }
});
document.addEventListener("click", async (event) => {
  const action = event.target.closest("button")?.dataset.action;
  if (action === "export-v1" || action === "export-v2") {
    try {
      const older = action === "export-v1";
      const text = localStorage.getItem(Store.sources[older ? 1 : 0]);
      if (text === null) {
        notify("В этом браузере нет данных этой версии.");
        return;
      }
      await downloadFile(text, `syto-${older ? "01" : "023"}-${today()}.json`);
    } catch {
      notify("Браузер не открыл данные предыдущей версии.");
    }
  }
  if(action==="export-previous"){await downloadBackup(true);return;}
  if (action === "undo-import") {
    const startingRevision=revision;
    try {
      const snapshot = await Store.read(db);
      if(!snapshot||snapshot.revision!==startingRevision||revision!==startingRevision||busy){
        notify("Дневник изменился. Повторите действие.");return;
      }
      const previous=snapshot.previous;
      if (!previous||!valid(previous)) {
        notify("Предыдущая копия отсутствует или повреждена.");
        return;
      }
      if (
        confirm("Заменить текущий дневник предыдущим снимком?\n\nТекущий: "+signatureBackupText(snapshot.data)+"\nПредыдущий: "+signatureBackupText(previous)+"\n\nТекущий дневник станет предыдущим снимком.") &&
        (await replaceData(previous, true, startingRevision))
      ) {
        render();
        notify("Предыдущая копия восстановлена");
      }
    } catch {
      notify("Не удалось прочитать предыдущую копию.");
    }
  }
});
function sportPage() {
  const list = daySport(day),
    e = energyDay(day),
    p = P.estimate(S.person);
  return (
    (orbitOrganic()?"<h1>Тренировки</h1>":heading(orbitEnabled()?"Тренировки":"Спорт", "Энергозатраты и тренировки")) +
    datebar() +
    `<nav class="atelier-section-tabs" data-atelier-group="sport" aria-label="Разделы спорта"><button data-signature-target="sport-today">Сегодня</button><button data-signature-target="sport-history">${orbitOrganic()?"История":"История и расход"}</button><button data-signature-target="sport-plans">${orbitOrganic()?"Планы":"Планирование"}</button></nav>` +
    `<div id="sport-today" tabindex="-1">${athletePanel()}</div>` +
    `<div id="sport-history" tabindex="-1">${atelierDeviceSummary(day,"activity")}` +
    `<section class="card"><p class="muted">Активные калории · приблизительно</p><div class="big">${list.length > e.unknown ? num(e.net) + " ккал" : "—"}</div><p class="notice">${e.unknown ? e.unknown + " записей без расчёта. " : ""}Расход сверх покоя, не измерение. Ориентир питания тренировочного дня можно изменить отдельно на главной.</p>${p && day === today() ? `<p class="notice">Расход без спорта ≈ ${num(p.base)} ккал. Не складываем автоматически с бытовой активностью.</p>` : ""}<button class="btn full" data-action="addsport">Добавить тренировку</button></section><section class="card"><h2>История дня</h2>${list.map((x) => `<div class="entry row"><div class="grow"><b>${esc(x.name)}</b><div class="muted">${x.minutes} мин${x.details?.ice ? " · на льду " + num(x.details.ice) + " мин" : ""}${x.details?.distance ? " · " + num(x.details.distance, 2) + " км" : ""}${athletePerformanceText(x)}${x.sets ? " · " + x.sets + " × " + x.reps + " × " + num(x.load, 1) + " кг" : ""}${x.sets ? " · объём " + num(x.sets * x.reps * x.load) + " кг·повт." : ""}</div><div class="muted">${x.energy ? "≈ " + num(x.energy.net) + " активных ккал (" + num(x.energy.low) + "–" + num(x.energy.high) + ") · " + num(x.energy.kg, 1) + " кг" : "Расход неизвестен"}</div></div><button class="iconbtn" data-action="editsport" data-id="${esc(x.id)}" aria-label="Изменить">${icon("edit")}</button></div>`).join("") || '<p class="empty">Нет записей.</p>'}</section>` +
    sessionHistory() + `</div><div id="sport-plans" tabindex="-1">${sessionPanel()}</div>`
  );
}
function sportForm(e) {
  if (e?.athlete) return athleteHistoryForm(e);
  if (e?.exercises?.length) return sessionForm(e);
  editingSport = e?.id || null;
  const type = e?.details?.type || e?.energy?.type || "other",
    date = e?.date || day;
  const weight =
    e?.energy?.kg ??
    (e
      ? null
      : ([...S.weights]
          .filter((w) => w.date <= date)
          .sort((a, b) => a.date.localeCompare(b.date))
          .at(-1)?.kg ?? (date === today() ? S.person.weight : null)));
  openSheet(
    e ? "Изменить тренировку" : "Добавить тренировку",
    `<form id="sportForm"><label>Тип активности<select name="type" id="sportType">${Object.entries(
      Sport.groups,
    )
      .map(
        ([group, types]) =>
          `<optgroup label="${group}">${types.map((k) => `<option value="${k}" ${k === type ? "selected" : ""}>${E.A[k][0]}</option>`).join("")}</optgroup>`,
      )
      .join(
        "",
      )}</select></label><label>Название<input name="name" maxlength="120" required value="${esc(e?.name || "")}" placeholder="Например, хоккей"></label><div class="grid"><label>Продолжительность, мин<input name="minutes" type="number" required min="1" max="1440" value="${e?.minutes || 30}"></label><label>Масса тела, кг<input name="kg" type="number" min="25" max="400" step="0.1" value="${weight ?? ""}"></label></div><label>Интенсивность<select name="intensity">${["Лёгкая", "Умеренная", "Высокая"].map((a, i) => `<option value="${i}" ${e?.details ? (e.details.intensity === i ? "selected" : "") : e?.energy && E.A[type][1] !== null ? (Math.abs(((e.energy.met - E.A[type][1]) / (E.A[type][2] - E.A[type][1])) * 2 - i) < 0.01 ? "selected" : "") : i === 1 ? "selected" : ""}>${a}</option>`).join("")}</select></label><div class="grid" id="sportDetails">${sportFields(e)}</div>
<details><summary>Оценка нагрузки и параметры упражнения</summary>
<label>Усилие по ощущениям, от 1 до 10<input name="rpe" type="number" min="1" max="10" value="${e?.details?.rpe ?? ""}"></label>
<p class="notice">Расход рассчитан по виду активности и активному времени. Показан ориентировочный диапазон сверх расхода в покое.</p>
<div class="grid">${[
      ["sets", "Подходы", 100],
      ["reps", "Повторения", 1000],
      ["load", "Вес снаряда, кг", 1000],
    ]
      .map(
        ([k, l, m]) =>
          `<label>${l}<input name="${k}" type="number" min="0" max="${m}" step="${k === "load" ? 0.1 : 1}" required value="${e?.[k] || 0}"></label>`,
      )
      .join(
        "",
      )}</div></details><p id="sportEstimate" class="advice"></p><button class="btn full">Сохранить</button>${e ? '<button type="button" class="btn danger full" style="margin-top:8px" data-action="deletesport">Удалить запись</button>' : ""}</form>`,
  );
  sportPreview();
}
function sportFields(
  entry,
  type = entry?.details?.type || entry?.energy?.type || "other",
) {
  const field=Sport.details[type];
  const base=field?(()=>{
    const [key,label,min,max,step]=field;
    const value=entry?.details?.[key]??(key==="ice"&&entry?.energy?.type==="hockey"?entry.energy.minutes:"");
    return `<label>${label}<input type="number" name="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
  })():"";
  const special=Object.entries(Sport.discipline[type]||{}).map(([key,field])=>{
    const value=entry?.details?.special?.[key]??(key==="kind"?"training":"");
    if (Array.isArray(field)) {
      const [label,min,max,step]=field;
      return `<label>${label}<input type="number" name="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
    }
    return `<label>${key==="kind"?"Тип занятия":"Стиль"}<select name="${key}">${athleteOptions(key==="kind"?field:{"":"Не указан",...field},value)}</select></label>`;
  }).join("");
  return base+special;
}
function sportPreview() {
  const f = $("#sportForm");
  if (!f) return;
  const d = Object.fromEntries(new FormData(f)),
    r = Sport.snapshot(
      S.sport.find((x) => x.id === editingSport),
      d,
      S.person.restricted ? null : S.person.age,
    );
  $("#sportEstimate").textContent = r
    ? `≈ ${r.net} активных ккал (${r.low}–${r.high}); общий расход ≈ ${r.gross} ккал. Оценка.`
    : "Расход не рассчитан: уточните вид, массу и возраст (19–59 лет).";
}
function sportEnergy(d) {
  return !S.person.restricted && S.person.age >= 19 && S.person.age <= 59
    ? E.athleteEnergy(d.type, Number(d.kg), Number(d.minutes), Number(d.intensity))
    : null;
}
const SUP = {
  caffeine: "Кофеин",
  protein: "Протеин",
  gainer: "Гейнер",
  creatine: "Креатин",
  pre: "Предтренировочный комплекс",
  electro: "Электролиты",
  iso: "Изотоник",
  amino: "Аминокислоты",
  vit: "Витамины / минералы",
  other: "Другое",
};
function suppPanel() {
  const a = daySupp(day),
    c = Food.coverage(dayFood(day), a).caffeine;
  return `<section class="card"><div class="row between"><h2 style="margin:0">Спортивное питание</h2><button class="btn secondary" data-action="suppnew">Добавить</button></div><p class="notice" style="margin-top:8px">Калории и БЖУ добавок входят в общий итог. Кофеин из продуктов и добавок: ${c.total === null ? "нет данных" : num(c.total) + " мг"}${c.known && !c.complete ? " (известно по " + c.known + " из " + c.count + " записей)" : ""}.</p>${a.map((x) => `<div class="entry row"><div class="grow"><b>${esc(x.name)}</b><div class="muted">${num(x.amount, 1)} ${esc(x.unit)} · ${fmt(x.k)} ккал</div></div><button class="iconbtn" data-action="suppedit" data-id="${esc(x.id)}" aria-label="Изменить">${icon("edit")}</button></div>`).join("") || '<p class="empty">Нет записей.</p>'}${a.some((x) => x.category === "creatine") ? '<p class="notice">Креатин может влиять на массу воды в мышцах. По одному взвешиванию нельзя определить причину изменения веса.</p>' : ""}</section>`;
}
function suppForm(e) {
  openSheet(
    e ? "Изменить добавку" : "Добавить спортивное питание",
    `<form id="suppForm"><input type="hidden" name="recordId" value="${esc(e?.id || "")}"><label>Категория<select name="category">${Object.entries(
      SUP,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${e?.category === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}</select></label><label>Название<input name="name" maxlength="120" required value="${esc(e?.name || "")}"></label><div class="grid"><label>Количество<input name="amount" type="number" min="0.01" max="10000" step="0.01" required value="${e?.amount ?? ""}"></label><label>Единица<input name="unit" maxlength="120" required value="${esc(e?.unit || "г")}"></label></div><div class="grid"><label>Производитель<input name="maker" maxlength="120" value="${esc(e?.maker || "")}"></label><label>Время приёма<input name="time" type="time" value="${esc(e?.time || "")}"></label></div>
<label>Состав и активные вещества по этикетке<textarea name="ingredients" maxlength="500" rows="2">${esc(e?.ingredients || "")}</textarea></label>
<p class="notice">Укажите пищевую ценность всей принятой порции по этикетке. Пустое поле = неизвестно; ноль = точно отсутствует.</p><div class="grid">${[
      ["k", "Калории, ккал", 10000],
      ["p", "Белки, г", 1000],
      ["f", "Жиры, г", 1000],
      ["c", "Углеводы, г", 1000],
      ["fib", "Клетчатка, г", 1000],
      ["caffeine", "Кофеин, мг", 2000],
    ]
      .map(
        ([k, l, m]) =>
          `<label>${l}<input name="${k}" type="number" min="0" max="${m}" step="0.1" value="${e?.[k] ?? ""}"></label>`,
      )
      .join(
        "",
      )}</div>${extraFields(e?.extras, 10, ["caffeine"])}<button class="btn full">Сохранить</button>${e ? `<button class="btn danger full" type="button" data-action="suppdel" data-id="${esc(e.id)}" style="margin-top:8px">Удалить</button>` : ""}</form>`,
  );
}
// All new actions have a single handler; old dispatcher ignores these names.
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action;
  if (a === "cartadd") {
    const index=cart.findIndex(row=>row.product.id===b.dataset.id);
    if(index!==-1){
      focusCartPortion(index);
      return;
    }
    const f=findFood(b.dataset.id);
    if(f){
      cart.push(mealDraftFoodItem(f,cartDay,!cartPlan));
      renderCart();
      b.closest("article")?.querySelector(".portion-strip")?.scrollIntoView({block:"nearest"});
    }
  } else if (a === "cartdel") {
    removeDraftPortion(Number(b.dataset.index));
  } else if (a === "cartfav") {
    if (
      await change((s) => {
        const i = s.favorites.indexOf(b.dataset.id);
        if (i < 0) s.favorites.push(b.dataset.id);
        else s.favorites.splice(i, 1);
      })
    ) {
      if ($("#foodSearch")) filterFood($("#foodSearch").value);
    }
  } else if (["favfilter", "recentfilter", "frequentfilter"].includes(a)) {
    const m = {
      favfilter: "fav",
      recentfilter: "recent",
      frequentfilter: "frequent",
    }[a];
    foodMode = foodMode === m ? "all" : m;
    filterFood($("#foodSearch").value);
  } else if (a === "suppnew") suppForm();
  else if (a === "suppedit")
    suppForm(S.supps.find((x) => x.id === b.dataset.id));
  else if (a === "suppdel") {
    if (
      confirm("Удалить запись?") &&
      (await change(
        (s) => (s.supps = s.supps.filter((x) => x.id !== b.dataset.id)),
      ))
    )
      done("Запись удалена");
  } else if (a === "applyestimate") {
    const r = P.macros(S.person);
    if (
      r &&
      (await change((s) => setTargets(s, { ...baseGoalsAt(today()), ...r }, "estimated")))
    ) {
      render();
      notify("Ориентир применён");
    }
  }
});
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.closest("#sportForm")) sportPreview();
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "templatePick") {
    const t = S.templates.find((x) => x.id === ev.target.value);
    if (t) {
      if(cart.length&&!confirm("Заменить выбранные продукты шаблоном?")){
        ev.target.value="";
        return;
      }
      replaceMealCart(t.items,t.meal);
      ev.target.value="";
    }
  }
  if (ev.target.id === "sportType") {
    const form = ev.target.form;
    $("#sportDetails").innerHTML = sportFields(null, ev.target.value);
    const input = form.elements.name;
    if (
      !input.value.trim() ||
      Object.values(E.A).some(([label]) => label === input.value)
    )
      input.value = E.A[ev.target.value][0];
  }
  if (ev.target.closest("#sportForm")) sportPreview();
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (!["batchForm", "personForm", "suppForm"].includes(f.id)) return;
  ev.preventDefault();
  if (!f.reportValidity()) return;
  const d = Object.fromEntries(new FormData(f)),
    n = (k) => (d[k] === "" || d[k] === undefined ? null : Number(d[k]));
  if (f.id === "batchForm") {
    if (
      (!cart.length && !editedMeal) ||
      cart.some((x) => !finite(x.grams, 1, 5000))
    ) {
      notify("Выберите продукты и укажите количество");
      return;
    }
    const items = structuredClone(cart);
    if (cartPlan) {
      await savePlannedMeal(cartPlan, d.meal, items);
      return;
    }
    if (!items.length && !confirm("Удалить все продукты из приёма пищи?"))
      return;
    if (
      await change((s) => {
        if (editedMeal) {
          const ids = new Set(editedProducts);
          s.food = s.food.filter((x) => !ids.has(x.id));
        }
        for (const x of items)
          s.food.push({
            id: x.recordId || id(),
            date: cartDay,
            meal: d.meal,
            ...storedFoodItem(x),
          });
        if (items.length && d.template.trim())
          s.templates.push({
            id: id(),
            name: d.template.trim(),
            meal: d.meal,
            items: items.map(storedFoodItem),
          });
      })
    )
      done("Приём пищи сохранён");
  } else if (f.id === "personForm") {
    const p = {
      sex: d.sex || null,
      age: n("age"),
      height: n("height"),
      weight: n("weight"),
      targetWeight: n("targetWeight"),
      goal: d.goal || null,
      pal: d.pal || null,
      restricted: d.restricted === "on",
      sports: d.sports.trim(),
      prefs: d.prefs.trim(),
      allergies: d.allergies.trim(),
      trainFreq: n("trainFreq"),
      bodyFat: n("bodyFat"),
      steps: n("steps"),
      sessionMinutes: n("sessionMinutes"),
      experience: d.experience || null,
      preference: d.preference || null,
    };
    if (
      await change((s) => {
        const from=effectiveDate();
        s.goalHistory=P.weightTargetHistory(s.goalHistory,from,p.targetWeight,targetKeys);
        s.person = p;
        s.profile.name = d.name.trim();
      })
    ) {
      render();
      notify("Профиль сохранён");
    }
  } else {
    const old = S.supps.find((x) => x.id === d.recordId);
    const r = {
      id: old?.id || id(),
      date: old?.date || day,
      name: d.name.trim(),
      category: d.category,
      unit: d.unit.trim(),
      amount: n("amount"),
      maker: d.maker.trim(),
      time: d.time,
      ingredients: d.ingredients.trim(),
      extras: readExtraFields(d),
      ...Object.fromEntries(
        ["k", "p", "f", "c", "fib", "caffeine"].map((k) => [k, n(k)]),
      ),
    };
    if (
      await change((s) => {
        s.supps = s.supps.filter((x) => x.id !== r.id);
        s.supps.push(r);
      })
    )
      done("Добавка сохранена");
  }
});

// 0.2.1: compatible extensions to preview storage; historical nutrition snapshots stay unchanged.
function sessionVolume(ex) {
  return (ex || []).reduce(
    (a, e) => {
      for (const s of e.sets) {
        a.sets++;
        a.reps += s.reps;
        a.volume += s.reps * s.load;
      }
      return a;
    },
    { sets: 0, reps: 0, volume: 0 },
  );
}
function validExercises(ex) {
  return (
    Array.isArray(ex) &&
    ex.length <= 50 &&
    ex.every(
      (e) =>
        e &&
        str(e.name) &&
        typeof e.muscle === "string" &&
        e.muscle.length <= 80 &&
        Array.isArray(e.sets) &&
        e.sets.length >= 1 &&
        e.sets.length <= 100 &&
        e.sets.every(
          (s) =>
            s &&
            Number.isInteger(s.reps) &&
            finite(s.reps, 1, 1000) &&
            finite(s.load, 0, 1000) &&
            (s.rest === null || finite(s.rest, 0, 3600)) &&
            (s.rir == null || finite(s.rir, 0, 10)),
        ),
    )
  );
}
const clone21 = (x) => JSON.parse(JSON.stringify(x));
function recipeCalc(r) {
  const t = E.sum(r.items),
    p = {
      name: r.name,
      unit: "g",
      source: "Мой рецепт",
      portion: r.cooked / r.servings,
      extras: Food.extraTotals(r.items, r.cooked),
      portions:
        r.cooked / r.servings >= 1 && r.cooked / r.servings <= 5000
          ? [
              {
                id: "serving",
                label: "Порция рецепта",
                factor: r.cooked / r.servings,
                origin: "Рецепт",
              },
            ]
          : [],
    };
  for (const k of ["k", "p", "f", "c", "fib"])
    p[k] =
      t[k] === null ? null : Math.round(((t[k] * 100) / r.cooked) * 100) / 100;
  return { total: t, product: p, portion: r.cooked / r.servings };
}
function validRecipe(r) {
  return (
    r &&
    str(r.id) &&
    str(r.name) &&
    (r.instructions === undefined || (typeof r.instructions === "string" && r.instructions.length <= 4000)) &&
    (r.prepMinutes === undefined || (Number.isInteger(r.prepMinutes) && finite(r.prepMinutes, 1, 1440))) &&
    finite(r.cooked, 1, 50000) &&
    Number.isInteger(r.servings) &&
    finite(r.servings, 1, 1000) &&
    Array.isArray(r.items) &&
    r.items.length >= 1 &&
    r.items.length <= 100 &&
    r.items.every(
      (x) =>
        x &&
        finite(x.grams, 1, 5000) &&
        nutrient(x.product) &&
        Food.validQuantity(x),
    ) &&
    nutrient(recipeCalc(r).product)
  );
}
function validRecipeProducts(s){
  if(s.recipes===undefined)return true;
  if(!Array.isArray(s.recipes)||s.recipes.length>1000)return false;
  const products=new Map(s.custom.map(p=>[p.id,p]));
  const seen=new Set();
  for(const r of s.recipes){
    if(!validRecipe(r)||seen.has(r.id))return false;
    seen.add(r.id);
    const p=products.get(r.id);
    if(!p)return false;
    const calculated=recipeCalc(r).product;
    if(!["name","k","p","f","c","fib"].every(k=>p[k]===calculated[k]))return false;
  }
  return true;
}
function validExtras(s) {
  return (
    s.sport.every(
      (w) => w.exercises === undefined || validExercises(w.exercises),
    ) &&
    validRecipeProducts(s) &&
    (s.workoutTemplates === undefined ||
      (Array.isArray(s.workoutTemplates) &&
        s.workoutTemplates.length <= 1000 &&
        s.workoutTemplates.every(
          (t) =>
            t &&
            str(t.id) &&
            str(t.name) &&
            str(t.title) &&
            finite(t.minutes, 1, 1440) &&
            validExercises(t.exercises) &&
            t.exercises.length > 0,
        ) &&
        new Set(s.workoutTemplates.map((t) => t.id)).size ===
          s.workoutTemplates.length))
  );
}
let sessionDraft = [],
  sessionDate,
  sessionId,
  sessionOriginal;
function sessionForm(old, template) {
  sessionOriginal = old || null;
  sessionId = old?.id || null;
  sessionDate = old?.date || day;
  sessionDraft = clone21(
    old?.exercises ||
      template?.exercises ||
      (old?.sets && old?.reps
        ? [
            {
              name: old.name,
              muscle: "",
              sets: Array.from({ length: Math.floor(old.sets) }, () => ({
                reps: old.reps,
                load: old.load,
                rest: null,
              })),
            },
          ]
        : []),
  );
  const kg =
    old?.energy?.kg ??
    (!old
      ? ([...S.weights]
          .filter((w) => w.date <= sessionDate)
          .sort((a, b) => a.date.localeCompare(b.date))
          .at(-1)?.kg ?? (sessionDate === today() ? S.person.weight : null))
      : null);
  const intensity = old?.energy?.intensity ?? (old?.energy ? Math.round(((old.energy.met - 3.5) / 2.5) * 2) : 1);
  openSheet(
    old ? "Редактировать силовую тренировку" : "Силовая тренировка",
    `<form id="sessionForm"><label>Название занятия<input name="title" maxlength="120" required value="${esc(old?.name || template?.title || "Силовая тренировка")}"></label><div class="grid"><label>Продолжительность, мин<input name="minutes" type="number" min="1" max="1440" required value="${old?.minutes || template?.minutes || 60}"></label><label>Масса тела, кг<input name="kg" type="number" min="25" max="400" step="0.1" value="${kg ?? ""}"></label></div><label>Интенсивность<select name="intensity">${["Лёгкая", "Умеренная", "Высокая"].map((x, i) => `<option value="${i}" ${intensity === i ? "selected" : ""}>${x}</option>`).join("")}</select></label><div id="sessionRows"></div><button class="btn secondary full" type="button" data-action="ex-add">+ Упражнение</button><p class="advice" id="sessionTotal"></p><details><summary>Сохранить шаблон</summary><label>Название шаблона (необязательно)<input name="template" maxlength="120"></label></details><button class="btn full">Сохранить тренировку</button>${old ? '<button class="btn danger full" style="margin-top:8px" type="button" data-action="session-delete">Удалить тренировку</button>' : ""}</form>`,
  );
  drawSession();
}
function drawSession() {
  const root = $("#sessionRows");
  if (!root) return;
  root.innerHTML =
    sessionDraft
      .map(
        (
          e,
          i,
        ) => `<section class="card compact workout-ex"><div class="row between"><h3>Упражнение ${i + 1}</h3><button type="button" class="iconbtn" data-action="ex-del" data-i="${i}" aria-label="Удалить упражнение">×</button></div><label>Название<input data-ex="${i}" data-field="name" maxlength="120" required value="${esc(e.name)}" placeholder="Жим лёжа" list="exerciseCatalog"></label>
  ${
    i === 0
      ? `<datalist id="exerciseCatalog">${Object.keys(Sport.exercises)
          .map((name) => `<option value="${esc(name)}"></option>`)
          .join("")}</datalist>`
      : ""
  }<label>Группа мышц<select data-ex="${i}" data-field="muscle">${["", "Грудь", "Спина", "Ноги", "Плечи", "Руки", "Корпус", "Всё тело"].map((m) => `<option ${m === e.muscle ? "selected" : ""} value="${m}">${m || "Не указана"}</option>`).join("")}</select></label><div class="setline muted"><span>№</span><span>Повт.</span><span>кг</span><span>Отдых</span><span>Запас</span><span></span></div>${e.sets
    .map(
      (s, j) =>
        `<div class="setline"><span>${j + 1}</span>${[
          ["reps", 1, 1000, 1],
          ["load", 0, 1000, 0.1],
          ["rest", 0, 3600, 1],
          ["rir", 0, 10, 1],
        ]
          .map(
            ([k, min, max, step]) =>
              `<input type="number" aria-label="${k === "reps" ? "Повторы" : k === "load" ? "Вес" : k === "rir" ? "Повторы в запасе" : "Отдых, секунд"}" data-ex="${i}" data-set="${j}" data-field="${k}" min="${min}" max="${max}" step="${step}" ${["rest", "rir"].includes(k) ? "" : "required"} value="${s[k] ?? ""}">`,
          )
          .join(
            "",
          )}<button type="button" class="iconbtn" data-action="set-del" data-i="${i}" data-j="${j}" aria-label="Удалить подход">×</button></div>`,
    )
    .join(
      "",
    )}<button type="button" class="btn plain full" data-action="set-add" data-i="${i}">+ Подход</button></section>`,
      )
      .join("") || '<p class="notice">Добавьте хотя бы одно упражнение.</p>';
  sessionTotals();
}
function sessionEnergy(d) {
  const old = sessionOriginal?.energy;
  if (
    old &&
    old.type === "strength" &&
    old.kg === Number(d.kg) &&
    old.minutes === Number(d.minutes) &&
    (old.intensity ?? Math.round(((old.met - 3.5) / 2.5) * 2)) === Number(d.intensity)
  )
    return old;
  return sportEnergy({ ...d, type: "strength" });
}
function sessionTotals() {
  const f = $("#sessionForm");
  if (!f) return;
  const v = sessionVolume(sessionDraft),
    e = sessionEnergy(Object.fromEntries(new FormData(f)));
  $("#sessionTotal").textContent =
    `${v.sets} подх. · ${v.reps} повт. · ${num(v.volume, 1)} кг·повт. ${e ? " · ≈ " + e.net + " активных ккал (" + e.low + "–" + e.high + ")" : " · расход неизвестен"}. Энергия по всей сессии, не по тоннажу.`;
}
function sessionPanel() {
  return `<section class="card"><h2>Силовые занятия</h2><button class="btn full" data-action="session-new">Внести прошедшую тренировку</button><button class="btn secondary full" data-action="session-repeat">Повторить прошлую</button>${(S.workoutTemplates || []).map((t) => `<div class="entry row"><button class="btn secondary grow" data-action="session-template" data-id="${esc(t.id)}">${esc(t.name)}</button><button class="iconbtn" data-action="session-template-del" data-id="${esc(t.id)}" aria-label="Удалить шаблон">×</button></div>`).join("")}<p class="notice">Несколько упражнений, отдельный вес каждого подхода и отдых.</p></section>`;
}
function sessionHistory() {
  const w = S.sport
    .filter((x) => x.exercises?.length)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 40);
  return `<section class="card"><h2>Журнал силовых занятий</h2>${
    w
      .map((x) => {
        const v = sessionVolume(x.exercises);
        return `<div class="entry row"><div class="grow"><b>${esc(x.name)}</b><p class="muted">${dateLabel(x.date)} · ${v.sets} подх. · ${num(v.volume, 1)} кг·повт.</p><p class="muted">${x.exercises.map((e) => esc(e.name)).join(" · ")}</p></div><button class="iconbtn" data-action="editsport" data-id="${esc(x.id)}" aria-label="Изменить">${icon("edit")}</button></div>`;
      })
      .join("") || '<p class="empty">Нет записей.</p>'
  }</section>`;
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action,
    i = Number(b.dataset.i),
    j = Number(b.dataset.j);
  if (a === "session-new") sessionForm();
  else if (a === "session-repeat") {
    const last = S.sport
      .filter((x) => x.date <= day && x.exercises?.length)
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1);
    if (last)
      sessionForm(null, {
        title: last.name,
        minutes: last.minutes,
        exercises: last.exercises,
      });
    else notify("Пока нет силовых тренировок для повторения.");
  } else if (a === "session-template") {
    const t = (S.workoutTemplates || []).find((x) => x.id === b.dataset.id);
    if (t) sessionForm(null, t);
  } else if (a === "session-template-del") {
    if (
      confirm("Удалить шаблон?") &&
      (await change(
        (s) =>
          (s.workoutTemplates = s.workoutTemplates.filter(
            (t) => t.id !== b.dataset.id,
          )),
      ))
    )
      render();
  } else if (a === "ex-add") {
    if (sessionDraft.length < 50) {
      sessionDraft.push({
        name: "",
        muscle: "",
        sets: [{ reps: 10, load: 0, rest: null }],
      });
      drawSession();
    }
  } else if (a === "ex-del") {
    sessionDraft.splice(i, 1);
    drawSession();
  } else if (a === "set-add") {
    const e = sessionDraft[i];
    if (e.sets.length < 100)
      e.sets.push(clone21(e.sets.at(-1) || { reps: 10, load: 0, rest: null }));
    drawSession();
  } else if (a === "set-del") {
    if (sessionDraft[i].sets.length > 1) sessionDraft[i].sets.splice(j, 1);
    drawSession();
  } else if (a === "session-delete") {
    if (
      confirm("Удалить тренировку?") &&
      (await change(
        (s) => (s.sport = s.sport.filter((x) => x.id !== sessionId)),
      ))
    )
      done("Тренировка удалена");
  } else if (a === "recipe-new") recipeForm();
  else if (a === "recipe-edit" || a === "recipe-duplicate") {
    const r = (S.recipes || []).find((x) => x.id === b.dataset.id);
    if (r) recipeForm(r, a === "recipe-duplicate");
  } else if (a === "recipe-add") {
    selectRecipeIngredient(findFood(b.dataset.id));
  } else if (a === "recipe-replace") {
    recipeReplacement(Number(b.dataset.id));
  } else if (a === "recipe-replace-cancel") {
    recipeReplacement();
  } else if (a === "recipe-remove") {
    const index=Number(b.dataset.i);
    if(Number.isInteger(index)&&index>=0&&index<recipeDraft.length){
      recipeReplacement();
      recipeDraft.splice(index,1);
      drawRecipe();
    }
  } else if (a === "recipe-delete") {
    if(!recipeStillCurrent()){notify("Рецепт изменился. Откройте его заново.");return;}
    if (
      confirm("Удалить рецепт? Старые записи останутся.") &&
      (await change((s) => {
        s.recipes = s.recipes.filter((r) => r.id !== recipeId);
        s.custom = s.custom.filter((p) => p.id !== recipeId);
        s.favorites = s.favorites.filter((x) => x !== recipeId);
      }))
    )
      done("Рецепт удалён");
  }
});
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.dataset.ex !== undefined) {
    const e = sessionDraft[Number(t.dataset.ex)];
    if (t.dataset.set !== undefined)
      e.sets[Number(t.dataset.set)][t.dataset.field] =
        t.value === "" ? null : Number(t.value);
    else e[t.dataset.field] = t.value;
  }
  if (t.closest("#sessionForm")) sessionTotals();
  if (t.id === "recipeSearch") recipeSearch(t.value);
  if (t.closest("#recipeForm")) recipeTotals();
});
document.addEventListener("change", (ev) => {
  if (ev.target.closest("#sessionForm")) sessionTotals();
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (!["sessionForm", "recipeForm"].includes(f.id)) return;
  ev.preventDefault();
  if (!f.reportValidity()) return;
  if (f.id === "sessionForm") {
    const d = Object.fromEntries(new FormData(f)),
      ex = clone21(sessionDraft);
    ex.forEach((e) => {
      e.name = e.name.trim();
      e.muscle = e.muscle || Sport.exercises[e.name] || "";
    });
    if (!ex.length || !validExercises(ex)) {
      notify("Заполните упражнения и подходы");
      return;
    }
    const w = {
      id: sessionId || id(),
      date: sessionDate,
      name: d.title.trim(),
      minutes: Number(d.minutes),
      sets: 0,
      reps: 0,
      load: 0,
      exercises: ex,
      energy: sessionEnergy(d),
    };
    if (
      await change((s) => {
        s.sport = s.sport.filter((x) => x.id !== w.id);
        s.sport.push(w);
        if (d.template.trim()) {
          (s.workoutTemplates ??= []).push({
            id: id(),
            name: d.template.trim(),
            title: w.name,
            minutes: w.minutes,
            exercises: clone21(ex),
          });
        }
      })
    )
      done("Тренировка сохранена");
  } else {
    if(recipeReplaceIndex>=0){notify("Выберите замену ингредиента или отмените замену.");return;}
    if(!recipeStillCurrent()){notify("Рецепт изменился. Откройте его заново.");return;}
    const r = recipeData();
    if (!validRecipe(r)) {
      notify("Проверьте ингредиенты и готовый вес");
      return;
    }
    const p = { id: r.id, ...recipeCalc(r).product };
    if (
      await change((s) => {
        s.recipes = (s.recipes || []).filter((x) => x.id !== r.id);
        s.recipes.push(r);
        s.custom = s.custom.filter((x) => x.id !== r.id);
        s.custom.push(p);
      })
    )
      done("Рецепт сохранён");
  }
});

// 0.2.2: local observations, explicit diary completeness and period analytics.
function validAnalytics(s) {
  const optional = (k, check) =>
    s[k] === undefined ||
    (Array.isArray(s[k]) &&
      s[k].length <= 50000 &&
      s[k].every(check) &&
      new Set(s[k].map((x) => x.date)).size === s[k].length);
  return (
    optional("completedDays", (x) => x && validDate(x.date)) &&
    optional(
      "wellbeing",
      (x) =>
        x &&
        validDate(x.date) &&
        (x.sleep === null || finite(x.sleep, 0, 24)) &&
        (x.energy === null ||
          (Number.isInteger(x.energy) && finite(x.energy, 1, 5))) &&
        (x.mood === null ||
          (Number.isInteger(x.mood) && finite(x.mood, 1, 5))) &&
        typeof x.note === "string" &&
        x.note.length <= 500,
    ) &&
    optional(
      "measurements",
      (x) =>
        x &&
        validDate(x.date) &&
        ["waist", "hips", "chest", "arm"].every(
          (k) => x[k] === null || finite(x[k], 10, 300),
        ) &&
        (x.bodyFat == null || finite(x.bodyFat, 3, 70)) &&
        ["waist", "hips", "chest", "arm", "bodyFat"].some((k) => x[k] != null),
    )
  );
}
function completeDay(d) {
  return byDate("completedDays",d).length>0;
}
function observed(d) {
  return recorded(d) ? totals(d) : null;
}
function dates22(n, end) {
  return Array.from({ length: n }, (_, i) => shift(end, i - n + 1));
}
const average22 = (a) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const familyPeriodCache=familySnapshotCache(4);
function period22(n,end){
  return familyPeriodCache(S,n+"/"+end,()=>computePeriod22(n,end));
}
function computePeriod22(n, end) {
  const ds = dates22(n, end);
  const rows = ds.map((d) => ({
    d,
    t: observed(d),
    closed: completeDay(d),
    goal: goalsAt(d),
  }));
  const confirmed = rows.filter((x) => x.closed && x.t);
  const means = {},
    counts = {},
    targets = {};
  for (const k of ["k", "p", "f", "c", "fib"]) {
    const a = confirmed.filter((x) => x.t[k] !== null);
    means[k] = average22(a.map((x) => x.t[k]));
    counts[k] = a.length;
    const paired = a.filter((x) => x.goal[k] > 0);
    targets[k] = {
      n: paired.length,
      actual: average22(paired.map((x) => x.t[k])),
      goal: average22(paired.map((x) => x.goal[k])),
    };
  }
  const dateSet=new Set(ds);
  const ws = S.sport.filter((w) => dateSet.has(w.date)),
    known = ws.filter((w) => w.energy);
  return {
    ds,
    rows,
    confirmed: confirmed.length,
    logged: rows.filter((x) => x.t).length,
    means,
    counts,
    targets,
    ws,
    net: known.length ? known.reduce((a, w) => a + w.energy.net, 0) : null,
    unknown: ws.length - known.length,
    minutes: ws.reduce((a, w) => a + w.minutes, 0),
  };
}
function trend22(end) {
  const ds = dates22(14, end),
    a = S.weights.filter((w) => ds.slice(0, 7).includes(w.date)),
    b = S.weights.filter((w) => ds.slice(7).includes(w.date));
  if (a.length < 3 || b.length < 3)
    return { ready: false, a: a.length, b: b.length };
  const prev = average22(a.map((w) => w.kg)),
    cur = average22(b.map((w) => w.kg));
  return {
    ready: true,
    a: a.length,
    b: b.length,
    prev,
    cur,
    delta: cur - prev,
  };
}
function signed22(n, d = 1) {
  return (n > 0 ? "+" : "") + num(n, d);
}
function eligible22() {
  return !!P.macros(S.person) && !S.person.restricted;
}
function coachIdeas22(d) {
  if (d !== today() || !familyHasModule("nutrition")) return [];
  const recent = S.food.filter((x) => x.date >= shift(d, -28) && x.date <= d);
  const sleep = familyHasModule("recovery")?orbitReading(d).sleep:null;
  const minutes = (familyHasModule("athlete")?daySport(d):[]).reduce(
    (total, entry) => total + entry.minutes,
    0,
  );
  return window.SytoCoach.ideas({
    profile: S.person,
    catalog: C.products,
    actual: observed(d),
    target: goalsAt(d),
    meal: mealGuess(),
    closed: completeDay(d),
    favoriteIds: S.favorites,
    recent,
    minutes,
    sleep,
  });
}
function familyAssistantFocus(d){
  const nutrition=familyHasModule("nutrition"),athlete=familyHasModule("athlete"),recovery=familyHasModule("recovery");
  const saved=nutrition?dayPlan23(d):null,base=saved?baseGoalsAt(d):null;
  const scheduled=athlete?scheduledTraining(d):[],workouts=athlete?daySport(d):[];
  const linked=new Set(workouts.map(w=>w.athlete?.slot).filter(Boolean));
  const v=recovery?orbitReading(d):null;
  const items=SytoIntelligence.assistantFocus({
    today:d===today(),past:d<today(),future:d>today(),
    active:athlete&&d===today()&&readLive()?.date===d,
    dayPlanStale:Boolean(saved&&(saved.workouts!==workoutStamp23(d)||targetKeys.some(k=>saved.base[k]!==base[k]))),
    sleepConflict:v?.sleepConflict===true,recorded:nutrition&&recorded(d),
    actual:nutrition?observed(d):null,closed:nutrition&&completeDay(d),
    scheduled:scheduled.length,linked:scheduled.filter(slot=>linked.has(slot.id)).length
  },familyEnabledModules);
  const actions={
    resumeWorkout:["Продолжить тренировку","Есть незавершённое занятие за выбранную дату.","athlete-start",""],
    reviewDayGoal:["Проверить ориентир дня","Тренировки или базовая цель изменились после сохранения ориентира.","nav",'data-page="food" data-section="food-nutrients"'],
    chooseSleepSource:["Уточнить источник сна","Несколько источников требуют выбора; значения не суммируются.","family-recovery",""],
    reviewNutrition:["Уточнить записи питания","Дневник заполнен частично или не хватает данных о калорийности.","nav",'data-page="food" data-section="food-journal"'],
    viewSchedule:["Открыть программу","Есть запланированные занятия без связанной записи о выполнении.","nav",'data-page="sport" data-section="sport-today"'],
    reviewDiary:["Проверить дневник","Если день записан полностью, его можно подтвердить для статистики.","nav",'data-page="food" data-section="food-journal"']
  };
  if(!items.length)return "";
  return '<div class="family-assistant-focus"><h3>На что обратить внимание</h3>'+items.map(({key})=>{
    const [title,detail,action,attrs]=actions[key];
    return '<button type="button" class="family-digest-row" data-action="'+action+'" '+attrs+'><span><b>'+esc(title)+'</b><small class="muted" style="display:block">'+esc(detail)+'</small></span>'+icon("right")+'</button>';
  }).join("")+'</div>';
}
function coach22() {
  const d = day, nutrition=familyHasModule("nutrition"), body=familyHasModule("body"), recovery=familyHasModule("recovery"), athlete=familyHasModule("athlete"),
    tr = body?trend22(d):null,
    p = nutrition||athlete?period22(7, d):null,
    wb = recovery?(S.wellbeing || []).find((x) => x.date === d):null,
    ideas = nutrition?coachIdeas22(d):[];
  let h = `<section class="card"><div class="row between"><h2 style="margin:0">Помощник</h2>${recovery?'<button class="btn secondary" data-action="checkin22">Самочувствие</button>':""}</div>${familyAssistantFocus(d)}${nutrition?`<p>${esc(advice(d))}</p><p class="muted">За 7 дней: ${p.logged} с записями, ${p.confirmed} подтверждены как полные.</p>`:""}`;
  if (tr?.ready)
    h += `<p>Средний вес двух недель: ${num(tr.prev, 1)} → ${num(tr.cur, 1)} кг (${signed22(tr.delta)} кг). По этим данным нельзя определить изменение жира или мышц.</p>`;
  else if(tr)
    h += `<p class="muted">Для сравнения веса нужно по 3 записи в каждой неделе. Сейчас ${tr.a} и ${tr.b}.</p>`;
  if (wb)
    h += `<p class="muted">Запись за выбранный день: сон ${wb.sleep === null ? "—" : num(wb.sleep, 1) + " ч"} · энергия ${wb.energy ?? "—"}/5 · самочувствие ${wb.mood ?? "—"}/5.</p>`;
  if (athlete && p?.ws.length && p.unknown)
    h += `<p class="muted">${p.unknown} тренировок без оценки расхода; итог неполный.</p>`;
  if (
    nutrition && d === today() &&
    eligible22() &&
    (S.person.allergies.trim() || S.person.prefs.trim())
  )
    h +=
      '<p class="notice">Подбор блюд отключён: указаны индивидуальные ограничения или предпочтения. Каталог остаётся доступен.</p>';
  if (ideas.length) {
    h +=
      '<h3>Если планируете ещё есть</h3><p class="notice">Варианты по оставшимся ориентирам, не обязательный рацион. Проверьте состав и переносимость.</p>' +
      ideas
        .map(
          (x, i) =>
            `<div class="entry row"><div class="grow"><b>${esc(x.name)}</b><div class="muted">${esc(x.reason)}</div><div class="muted">${x.items.map((y) => esc(y.product.name) + " " + num(y.grams) + " г").join(" · ")}</div><div class="muted">≈ ${num(x.t.k)} ккал · Б ${num(x.t.p, 1)} · Ж ${num(x.t.f, 1)} · У ${num(x.t.c, 1)} г</div></div><button class="btn secondary" data-action="idea22" data-index="${i}">Выбрать</button></div>`,
        )
        .join("");
  }
  return h + "</section>";
}
function completion22() {
  return `<section class="card compact"><div class="row between"><div class="grow"><b>${completeDay(day) ? "Дневник подтверждён" : "Дневник в процессе"}</b><p class="muted">${completeDay(day) ? "День включён в средние показатели. Изменение питания отменит подтверждение." : "Необязательно: отметьте полный день, чтобы он вошёл в средние показатели."}</p></div><button class="btn secondary" data-action="complete22" ${!recorded(day) || day > today() ? "disabled" : ""}>${completeDay(day) ? "Открыть" : "Готово"}</button></div></section>`;
}
function checkin22() {
  const x = (S.wellbeing || []).find((x) => x.date === day) || {};
  openSheet(
    "Сон и самочувствие",
    `<form id="well22"><p class="muted">${dateLabel(day)}</p><label>Сон, часов<input name="sleep" type="number" min="0" max="24" step="0.25" value="${x.sleep ?? ""}"></label><div class="grid"><label>Энергия, 1–5<input name="energy" type="number" min="1" max="5" value="${x.energy ?? ""}"></label><label>Самочувствие, 1–5<input name="mood" type="number" min="1" max="5" value="${x.mood ?? ""}"></label></div><label>Заметка<input name="note" maxlength="500" value="${esc(x.note || "")}"></label><p class="muted">1 — низкая оценка, 5 — высокая. Пустое поле не считается нулём.</p><button class="btn full">Сохранить</button>${x.date ? '<button type="button" class="btn danger full" data-action="well-delete22">Удалить запись</button>' : ""}</form>`,
  );
}
const measureLabels22 = {
  waist: "Талия",
  hips: "Бёдра",
  chest: "Грудь",
  arm: "Рука",
  bodyFat: "Доля жира",
};
function measure22() {
  const x = (S.measurements || []).find((x) => x.date === day) || {};
  const defaultBodyFat = day === today() ? S.person.bodyFat : null;
  openSheet(
    "Замеры тела",
    `<form id="measure22"><p class="muted">${dateLabel(day)}</p><div class="grid">${Object.entries(
      measureLabels22,
    )
      .map(
        ([k, l]) =>
          `<label>${l}, ${k === "bodyFat" ? "%" : "см"}<input name="${k}" type="number" min="${k === "bodyFat" ? 3 : 10}" max="${k === "bodyFat" ? 70 : 300}" step="0.1" value="${x[k] ?? (k === "bodyFat" ? defaultBodyFat : null) ?? ""}"></label>`,
      )
      .join(
        "",
      )}</div><button class="btn full">Сохранить</button>${x.date ? '<button type="button" class="btn danger full" data-action="measure-delete22">Удалить запись</button>' : ""}</form>`,
  );
}
let periodDays22 = 14;
function progress22() {
  const end = customPeriod?.to || (day > today() ? today() : day),
    length = customPeriod?.size || periodDays22,
    p = period22(length, end),
    tr = trend22(end),
    prev = period22(length, shift(end, -length)),
    dateSet = new Set(p.ds),
    ww = S.weights
      .filter((w) => dateSet.has(w.date))
      .sort((a, b) => b.date.localeCompare(a.date)),
    ms = (S.measurements || [])
      .filter((w) => dateSet.has(w.date))
      .sort((a, b) => a.date.localeCompare(b.date)),
    wb = (S.wellbeing || []).filter((w) => dateSet.has(w.date)),
    sleep = wb.filter((x) => x.sleep !== null).map((x) => x.sleep),
    mood = wb.filter((x) => x.mood !== null).map((x) => x.mood);
  const labs = {
    k: "Калории",
    p: "Белки",
    f: "Жиры",
    c: "Углеводы",
    fib: "Клетчатка",
  };
  const periodTabs=`<div class="atelier-period-tabs" role="group" aria-label="Длительность периода">${[7, 14, 30, 90, 365].map((n) => `<button type="button" aria-pressed="${periodDays22 === n && !customPeriod}" data-action="period22" data-n="${n}">${n === 365 ? "Год" : n + " дн."}</button>`).join("")}</div>`;
  let h =
    (orbitEnabled()?`<h1>Аналитика</h1>`:heading("Прогресс", "Питание, тело, спорт и восстановление")+datebar()) +
    `<section class="card atelier-period-card ${orbitEnabled()?"orbit-period-card":""}">${orbitEnabled()?periodTabs:""}${orbitEnabled()?"<details class=\"orbit-period-details\"><summary>Даты и полнота данных</summary>"+datebar():""}<div class="atelier-period-head"><div><small>Период анализа</small><b>${dateLabel(p.ds[0])} — ${dateLabel(end)}</b></div><button class="btn plain" data-action="custom-period" aria-pressed="${!!customPeriod}">Свой период</button></div>${orbitEnabled()?"":periodTabs}<div class="atelier-period-coverage">${familyHasModule("nutrition")?`<div><strong>${p.logged}<small> / ${length}</small></strong><span>Дней с питанием</span></div><div><strong>${p.confirmed}<small> / ${length}</small></strong><span>Подтверждено</span></div>`:""}${familyHasModule("athlete")?`<div><strong>${p.ws.length}</strong><span>Тренировок</span></div>`:""}</div>${orbitEnabled()?"</details>":""}</section>${signatureProgressIndex(p)}<div id="progress-comparison" class="signature-section" tabindex="-1">${chartsPanel(p.ds)}${orbitEnabled()&&familyHasModule("recovery")&&familyHasModule("athlete")?orbitAnalyticsOverview(p):""}${orbitOrganic()?`<details class="summit-compare" data-orbit-remember="compare"><summary>Сравнить два показателя</summary>${healthAnalyticsPanel(p.ds)}</details>`:healthAnalyticsPanel(p.ds)}</div><div id="progress-body" class="signature-section" tabindex="-1">${atelierDeviceSummary(end,"body")}${bodyCompositionPanel(p.ds)}${goalForecastPanel()}<section class="card"><div class="row between"><h2 style="margin:0">Вес</h2><button class="btn secondary" data-action="weight">Записать</button></div><p>${tr.ready ? `Среднее за 7 дней ${num(tr.cur, 1)} кг · к предыдущим 7 дням ${signed22(tr.delta)} кг.` : `Для недельного тренда недостаточно данных (${tr.a} и ${tr.b} взвешиваний).`}</p>${ww
      .slice(0, 60)
      .map(
        (w) =>
          `<div class="entry row"><div class="grow">${dateLabel(w.date)} · <b>${num(w.kg, 1)} кг</b></div><button class="iconbtn" data-action="delweight" data-date="${w.date}" aria-label="Удалить запись веса">${icon("trash")}</button></div>`,
      )
      .join(
        "",
      )}</section></div><div id="progress-nutrition" class="signature-section" tabindex="-1"><section class="card"><h2>Питание за период</h2><p class="notice">Средние только по подтверждённым дням с известными значениями. Сравнение с историческими ориентирами за те же дни.</p>${Object.keys(
      labs,
    )
      .map((k) => {
        const r = p.targets[k];
        return `<div class="entry"><div class="row between"><b>${labs[k]}</b><b>${fmt(p.means[k], k === "k" ? 0 : 1)} ${k === "k" ? "ккал" : "г"}</b></div><div class="muted">${p.counts[k]} дн. · ${r.n ? `среднее ${fmt(r.actual, 1)} / ориентир ${fmt(r.goal, 1)} (${r.n} дн.)` : "нет сопоставимых целей"}</div></div>`;
      })
      .join(
        "",
      )}<p class="muted">Предыдущий период: ${prev.confirmed} полных дней · средняя калорийность ${fmt(prev.means.k)} ккал.</p><details><summary>Записи по дням</summary>${p.rows
      .slice()
      .reverse()
      .map(
        (x) =>
          `<div class="entry row between"><span>${dateLabel(x.d)}</span><span>${x.t ? fmt(x.t.k) + " ккал · " + (x.closed ? "полный" : "не подтверждён") : "нет записей"}</span></div>`,
      )
      .join(
        "",
      )}</details></section></div><div id="progress-sport" class="signature-section" tabindex="-1"><section class="card"><h2>Тренировки</h2><div class="grid"><div><div class="big">${p.ws.length}</div><div class="muted">записано занятий</div></div><div><div class="big">${num(p.minutes)} мин</div><div class="muted">продолжительность</div></div><div><div class="big">${fmt(p.net)}</div><div class="muted">активные ккал · ${p.unknown} без оценки</div></div></div></section>${sportAnalyticsPanel(p.ws)}</div><div id="progress-measurements" class="signature-section" tabindex="-1"><section class="card"><div class="row between"><h2 style="margin:0">Замеры</h2><button class="btn secondary" data-action="measure-add22">Записать</button></div>${Object.entries(
      measureLabels22,
    )
      .map(([k, l]) => {
        const a = ms.filter((x) => x[k] != null);
        return `<div class="entry row between"><span>${l}</span><b>${a.length ? num(a.at(-1)[k], 1) + (k === "bodyFat" ? "%" : " см") + (a.length > 1 ? " · " + signed22(a.at(-1)[k] - a[0][k]) + (k === "bodyFat" ? " п. п." : " см") : "") : "—"}</b></div>`;
      })
      .join(
        "",
      )}<p class="muted">Изменение от первой до последней записи периода.</p><details><summary>История замеров (${ms.length})</summary>${ms.map((x) => `<div class="entry row between"><span>${dateLabel(x.date)}</span><button class="btn secondary" data-action="measure-edit22" data-date="${x.date}">Изменить</button></div>`).join("")}</details></section></div><div id="progress-recovery" class="signature-section" tabindex="-1">${atelierDeviceSummary(end,"recovery")}${recoveryAnalyticsPanel(p.ds)}<section class="card"><div class="row between recovery-heading"><h2 style="margin:0">Восстановление</h2><button class="btn secondary" data-action="checkin22">Записать</button></div><p>Средний сон по ручным записям: ${fmt(average22(sleep), 1)} ч (${sleep.length} записей)</p><p>Самочувствие: ${fmt(average22(mood), 1)}/5 (${mood.length} записей)</p><details><summary>История (${wb.length})</summary>${wb.map((x) => `<div class="entry row between"><span>${dateLabel(x.date)} · ${fmt(x.sleep, 1)} ч</span><button class="btn secondary" data-action="well-edit22" data-date="${x.date}">Изменить</button></div>`).join("")}</details></section></div><div id="progress-report" class="signature-section" tabindex="-1">${healthReportCard(p.ds)}</div>`;
  return h;
}
function records22(ws) {
  const rec = new Map();
  for (const w of ws) {
    for (const ex of w.exercises || []) {
      const key = ex.name.trim().toLowerCase().replaceAll("ё", "е"),
        best = Math.max(...ex.sets.map((s) => s.load));
      const r = rec.get(key);
      if (!r || best > r.best)
        rec.set(key, { name: ex.name, best, date: w.date });
    }
  }
  return rec.size
    ? "<h3>Максимальные рабочие веса за период</h3>" +
        [...rec.values()]
          .sort((a, b) => b.best - a.best)
          .map(
            (r) =>
              `<div class="entry row between"><button class="btn plain" data-action="exercise-history" data-exercise="${esc(r.name)}">${esc(r.name)}</button><b>${num(r.best, 1)} кг · ${dateLabel(r.date)}</b></div>`,
          )
          .join("")
    : '<p class="muted">Нет записей отдельных силовых упражнений.</p>';
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action;
  if (a === "complete22") {
    if (
      day <= today() &&
      recorded(day) &&
      (await change((s) => {
        const was = completeDay(day);
        s.completedDays = (s.completedDays || []).filter((x) => x.date !== day);
        if (!was) s.completedDays.push({ date: day });
      }))
    )
      render();
  } else if (a === "period22") {
    const n = Number(b.dataset.n);
    if ([7, 14, 30, 90, 365].includes(n)) {
      periodDays22 = n;
      customPeriod = null;
      render();
    }
  } else if (a === "checkin22" || a === "well-edit22") {
    if (b.dataset.date) day = b.dataset.date;
    if (day <= today()) checkin22();
    else notify("Выберите прошедший или текущий день");
  } else if (a === "measure-add22" || a === "measure-edit22") {
    if (b.dataset.date) day = b.dataset.date;
    if (day <= today()) measure22();
    else notify("Выберите прошедший или текущий день");
  } else if (a === "well-delete22" || a === "measure-delete22") {
    const k = a === "well-delete22" ? "wellbeing" : "measurements";
    if (
      confirm("Удалить запись?") &&
      (await change((s) => (s[k] = (s[k] || []).filter((x) => x.date !== day))))
    )
      done("Запись удалена");
  } else if (a === "idea22") {
    const x = coachIdeas22(day)[Number(b.dataset.index)];
    if (x) {
      foodPicker(mealGuess());
      cart = clone21(x.items);
      renderCart();
    }
  }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (!["well22", "measure22"].includes(f.id)) return;
  ev.preventDefault();
  if (!f.reportValidity() || day > today()) return;
  const d = Object.fromEntries(new FormData(f)),
    n = (k) => (d[k] === "" ? null : Number(d[k])),
    k = f.id === "well22" ? "wellbeing" : "measurements",
    r =
      k === "wellbeing"
        ? {
            date: day,
            sleep: n("sleep"),
            energy: n("energy"),
            mood: n("mood"),
            note: d.note.trim(),
          }
        : {
            date: day,
            ...Object.fromEntries(
              Object.keys(measureLabels22).map((k) => [k, n(k)]),
            ),
          };
  if (
    Object.entries(r)
      .filter(([k]) => k !== "date")
      .every(([k, v]) => v === null || v === "")
  ) {
    notify("Введите хотя бы один показатель");
    return;
  }
  if (
    await change((s) => {
      s[k] = (s[k] || []).filter((x) => x.date !== day);
      s[k].push(r);
    })
  )
    done("Запись сохранена");
});

/* 0.2.3: optional, dated sports-day targets and local catalog metadata. */
function valid23(s) {
  return (
    s.dayPlans === undefined ||
    (Array.isArray(s.dayPlans) &&
      s.dayPlans.length <= 10000 &&
      new Set(s.dayPlans.map((x) => x?.date)).size === s.dayPlans.length &&
      s.dayPlans.every(
        (x) =>
          x &&
          validDate(x.date) &&
          Number.isInteger(x.extraCarbs) &&
          finite(x.extraCarbs, 0, 500) &&
          x.base &&
          x.targets &&
          targetKeys.every(
            (k) =>
              finite(
                x.base[k],
                0,
                k === "water" ? 10000 : k === "k" ? 10000 : 1000,
              ) &&
              finite(
                x.targets[k],
                0,
                k === "water" ? 10000 : k === "k" ? 10000 : 1000,
              ),
          ) &&
          targetKeys.every(
            (k) =>
              x.targets[k] ===
              x.base[k] +
                (k === "k" ? 4 * x.extraCarbs : k === "c" ? x.extraCarbs : 0),
          ) &&
          typeof x.workouts === "string" &&
          x.workouts.length <= 100000,
      ))
  );
}
function workoutStamp23(d) {
  return JSON.stringify(
    daySport(d).map((w) => [w.id, w.minutes, w.energy || null]),
  );
}
function dayPlan23(d) {
  return byDate("dayPlans",d)[0];
}
function trainingPlan23() {
  const d = day,
    x = dayPlan23(d),
    base = baseGoalsAt(d),
    e = energyDay(d),
    can =
      d === today() &&
      eligible22() &&
      base.k > 0 &&
      base.c > 0 &&
      !completeDay(d);
  if (!x && !can) return "";
  const stale =
    x &&
    (x.workouts !== workoutStamp23(d) ||
      targetKeys.some((k) => x.base[k] !== base[k]));
  return `<section class="card compact"><h3>Питание в тренировочный день</h3>${x ? `<p><b>${num(x.targets.k)} ккал</b> · базовый ориентир ${num(x.base.k)} + ${num(x.extraCarbs * 4)} ккал</p><p class="muted">Дополнительно ${x.extraCarbs} г углеводов. Сохранено отдельно для этой даты.</p>${stale ? '<p class="notice">Тренировки или базовая цель изменились. Сохранённый ориентир не пересчитан автоматически.</p>' : ""}` : `<p class="muted">Базовый ориентир ${num(base.k)} ккал. ${e.count ? (e.unknown ? "Часть тренировок без оценки." : "Записанный расход сверх покоя ≈ " + num(e.net) + " ккал.") : "Можно запланировать питание до занятия."}</p>`}${can ? `<button class="btn secondary full" data-action="plan23">${x ? "Изменить ориентир дня" : "Настроить тренировочный день"}</button>${x ? '<button class="btn plain full" data-action="plan-reset23">Вернуть базовый ориентир</button>' : ""}` : ""}<p class="notice">Расход тренировки не равен автоматически дополнительной норме еды. Это ручное планирование, не назначение.</p></section>`;
}
function openPlan23() {
  const base = baseGoalsAt(day),
    e = energyDay(day),
    x = dayPlan23(day);
  if (
    day !== today() ||
    !eligible22() ||
    !base.k ||
    !base.c ||
    completeDay(day)
  )
    return;
  openSheet(
    "Ориентир тренировочного дня",
    `<form id="planForm23"><p class="notice">Базовая цель ${num(base.k)} ккал. ${e.count > e.unknown ? "Расход записанных занятий сверх покоя ≈ " + num(e.net) + " ккал" + (e.unknown ? " (неполный итог)" : "") + ". " : ""}Если нагрузка уже учтена в обычном расходе или согласованном рационе, оставьте прибавку нулевой.</p><label>Дополнительные углеводы, г<input name="extra" type="number" min="0" max="${Math.min(500, 1000 - base.c, Math.floor((10000 - base.k) / 4))}" step="1" required value="${x?.extraCarbs ?? P.workoutCarbs(S.person, daySport(day), base) ?? 0}"></label><p class="advice" id="planTotal23"></p><label class="row"><input style="width:auto" type="checkbox" required name="confirm">Я выбираю этот ориентир отдельно на сегодня; нагрузка не включена повторно.</label><button class="btn full" type="submit">Сохранить ориентир дня</button></form>`,
  );
  previewPlan23();
}
function previewPlan23() {
  const f = $("#planForm23");
  if (!f) return;
  const b = baseGoalsAt(day),
    v = Number(f.elements.extra.value);
  $("#planTotal23").textContent =
    `${num(b.k + v * 4)} ккал · Б ${num(b.p)} · Ж ${num(b.f)} · У ${num(b.c + v)} г`;
}
document.addEventListener("change", (ev) => {
  if (ev.target.id === "foodCategory23") {
    foodCategory23 = ev.target.value;
    filterFood($("#foodSearch").value);
  }
});
document.addEventListener("input", (ev) => {
  if (ev.target.closest("#planForm23")) previewPlan23();
});
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action]");
  if (!b) return;
  if (b.dataset.action === "plan23") openPlan23();
  if (
    b.dataset.action === "plan-reset23" &&
    day === today() &&
    !completeDay(day) &&
    (await change(
      (s) => (s.dayPlans = (s.dayPlans || []).filter((x) => x.date !== day)),
    ))
  ) {
    render();
    notify("Базовый ориентир восстановлен");
  }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (f.id !== "planForm23" || !f.reportValidity()) return;
  ev.preventDefault();
  const b = baseGoalsAt(day),
    v = Number(f.elements.extra.value);
  if (
    day !== today() ||
    !eligible22() ||
    !b.k ||
    !b.c ||
    completeDay(day) ||
    !f.elements.confirm.checked
  )
    return;
  const x = {
    date: day,
    extraCarbs: v,
    base: { ...b },
    targets: { ...b, k: b.k + 4 * v, c: b.c + v },
    workouts: workoutStamp23(day),
  };
  if (
    await change((s) => {
      s.dayPlans = (s.dayPlans || []).filter((a) => a.date !== day);
      s.dayPlans.push(x);
    })
  )
    done("Ориентир дня сохранён");
});

function showExerciseHistory(name) {
  const key = C.normalize(name);
  const records = S.sport
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((workout) =>
      (workout.exercises || [])
        .filter((exercise) => C.normalize(exercise.name) === key)
        .map((exercise) => ({ date: workout.date, exercise })),
    )
    .slice(0, 30);
  const peak = Math.max(
    0,
    ...records.flatMap((row) => row.exercise.sets.map((set) => set.load)),
  );
  openSheet(
    esc(name),
    `<p>Максимальный рабочий вес — ${num(peak, 1)} кг.</p>${records
      .map(
        ({ date, exercise }) =>
          `<div class="entry"><b>${dateLabel(date)}</b><p class="muted">${exercise.sets.map((set) => `${set.reps} × ${num(set.load, 1)} кг`).join(" · ")}</p></div>`,
      )
      .join("")}`,
  );
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button?.dataset.action === "exercise-history")
    showExerciseHistory(button.dataset.exercise);
});
function intelligenceRows(n, end) {
  const weights = new Map(S.weights.map(w => [w.date, w.kg]));
  return dates22(n, end).map(date => {
    const actual = observed(date), target = goalsAt(date), base = baseGoalsAt(date);
    const dayPlan = dayPlan23(date);
    const workouts = daySport(date);
    const scheduled = scheduledTraining(date);
    const completedSlots = new Set(workouts.map(w => w.athlete?.slot).filter(Boolean));
    const sessions = workouts.map(w => ({ type: w.energy?.type ?? null, minutes: w.minutes, net:w.energy?.net ?? null }));
    const sleep=recoveryObservedDay(date);
    return { date, complete: completeDay(date), actual, target, k: actual?.k ?? null,
      baseGoal: base.k,
      planValid: dayPlan ? dayPlan.workouts===workoutStamp23(date)&&targetKeys.every(k=>dayPlan.base[k]===base[k]) : undefined,
      kg: weights.get(date), goal: target.k, minutes: sessions.reduce((s,w)=>s+w.minutes,0),
      sessions, planned: scheduled.length, unmatched: scheduled.filter(slot=>!completedSlots.has(slot.id)).length,
      trainingMarked:Boolean(planState().training?.includes(date)),
      creatine:daySupp(date).some(e=>e.category==="creatine"),
      sleep: sleep.sleep,sleepKind:sleep.sleepKind,sleepSourceKey:sleep.sleepSourceKey,sleepConflict:sleep.sleepConflict };
  });
}

function goalForecastPanel(){
  const o=SytoForecast.assess({profile:S.person,days:intelligenceRows(SytoForecast.window,shift(today(),-1))});
  const reasons={
    profile:"Сценарий доступен только для подходящих взрослых профилей с целью снижения или набора массы. Дневник работает в любом режиме.",
    target:"Укажите желаемый вес в профиле.",
    targetRange:"Для заданной массы эта экспериментальная модель не строит прогноз.",
    history:"Нужны четыре последовательные недели.",
    coverage:"Нужно минимум четыре измерения в каждой неделе и хотя бы одно за последние три завершившихся дня.",
    near:"Последняя недельная медиана близка к цели. Это не подтверждает её устойчивое достижение.",
    past:"Недельная медиана уже находится за выбранной целью. Проверьте актуальность ориентира.",
    supplements:"Учёт креатина менялся. Изменение жидкости может искажать тенденцию массы.",
    direction:"Записанная тенденция не направлена к выбранной цели.",
    flat:"Изменение массы слишком мало для расчёта срока.",
    rapid:"Наблюдаемое изменение слишком быстрое для этой модели. Срок не рассчитывается.",
    variable:"Тенденция неоднородна. Срок по этим наблюдениям не рассчитывается.",
    horizon:"Цель за пределами горизонта этой простой экстраполяции — 12 недель. Срок не рассчитывается."
  };
  const coverage=o.count===undefined?"":'<p class="muted">Измерения: '+o.count+'/28 · по неделям: '+o.weeklyCounts.join(" / ")+'.</p>';
  const trend=o.current===undefined?"":'<div class="row between"><span>Медиана последней недели</span><b>'+num(o.current,1)+' кг</b></div><div class="row between"><span>Желаемый вес</span><b>'+num(o.goal,1)+' кг</b></div>'+(o.rate===undefined?"":'<div class="row between"><span>Наблюдаемый тренд за неделю</span><b>'+signed22(o.rate,2)+' кг</b></div>');
  const scenario=o.code==="scenario"?'<div class="big">'+(o.earliest===o.latest?num(o.latest):num(o.earliest)+"–"+num(o.latest))+' нед.</div><p>Условный диапазон до цели, если тенденция продолжится. Не вероятностный прогноз и не обещание срока.</p>':'<p class="notice">'+esc(reasons[o.code]||"Недостаточно данных.")+'</p>';
  return '<details class="card"><summary>Тенденция к цели веса</summary><p class="muted">Последние 28 завершившихся календарных дней, независимо от выбранного периода графика.</p>'+coverage+trend+scenario+'<p class="notice">Вес меняется не только из-за жира или мышц. Простая экстраполяция не учитывает будущие изменения питания, нагрузки и жидкости. Не меняет цели и не предлагает ускорять снижение или набор массы.</p></details>';
}
function observedEnergyPanel(){
  const o=SytoObservedEnergy.assess({profile:S.person,days:intelligenceRows(SytoObservedEnergy.window,shift(today(),-1))});
  const reasons={
    profile:"Оценка по дневнику недоступна для этого профиля. Ручные ориентиры остаются доступными.",
    history:"Нужны шесть последовательных недель.",
    coverage:"Нужны все 42 подтверждённых дня питания с калориями и не менее пяти измерений веса в каждой неделе.",
    intake:"Среднее питание по неделям слишком неоднородно для этой модели.",
    load:"Записанная спортивная нагрузка или календарь не позволяют сопоставить недели. Проверьте незавершённые планы и оценки занятий.",
    supplements:"Учёт креатина менялся. Возможны изменения воды и массы, не отражающие энергетический баланс.",
    changing:"Масса заметно менялась. По дневнику нельзя надёжно оценить расход без предположений о составе потерянной или набранной массы."
  };
  const coverage=o.intakeDays===undefined?"":'<p class="muted">Питание: '+o.intakeDays+'/42 · вес: '+o.weightDays+'/42 измерений. По неделям: '+o.weeklyWeights.join(" / ")+'.</p>';
  const trend=o.averageIntake===undefined?"":'<div class="row between"><span>Среднее по дневнику</span><b>'+num(o.averageIntake)+' ккал</b></div><div class="row between"><span>Тренд массы за неделю</span><b>'+signed22(o.weeklyWeightChange,2)+' кг</b></div>';
  const result=o.code==="observed"?'<div class="big">'+num(o.estimate)+' ккал/сут</div><p>Ориентировочная поддерживающая калорийность по дневнику при стабильной массе.</p><p class="muted">Средние записи по неделям: '+num(o.weeklyIntakeLow)+'–'+num(o.weeklyIntakeHigh)+' ккал. Это разброс записей, а не доверительный интервал расхода.</p>':'<p class="notice">'+esc(reasons[o.code]||"Недостаточно данных.")+'</p>';
  return '<details class="card"><summary>Энергозатраты по наблюдениям</summary><p class="muted">Последние 42 завершившихся календарных дня. Экспериментальная оценка, отдельно от формулы в профиле.</p>'+coverage+result+trend+'<p class="notice">Приближение предполагает полный и точный дневник и стабильный привычный режим. Пропущенная еда, изменения активности, состава тела или жидкости могут исказить результат. Расход включает привычные занятия: не прибавляйте к нему калории тренировок повторно. Цели автоматически не изменяются.</p></details>';
}

function adaptationAssessment() {
  const recent = dates22(28, shift(today(), -1));
  const target = baseGoalsAt(today());
  const entry = S.goalHistory.filter(x=>x.from<=today()).sort((a,b)=>a.from.localeCompare(b.from)).at(-1);
  const loggedCreatine = recent.map(d=>daySupp(d).some(e=>e.category==="creatine"));
  const rows=intelligenceRows(28,recent.at(-1));
  const assessment=SytoIntelligence.assess({
    profile: S.person, targets: target, entry, days: rows,
    recentAdjustment: S.goalHistory.some(e=>e.from>=recent[0]),
    supplementsChanged: loggedCreatine.slice(0,14).some(Boolean)!==loggedCreatine.slice(14).some(Boolean)
  });
  if(!assessment.proposal)return assessment;
  const before=target,after={...before,...assessment.proposal.targets},basis=SytoIntelligence.basis(S.person);
  if((S.recommendations||[]).length>=SytoRecommendation.limit)return {code:"historyFull",proposal:null};
  if(SytoRecommendation.suppressed(S.recommendations,{date:today(),basis,before,after}))return {code:"declined",proposal:null};
  return {...assessment,rows,before,after,basis};
}
function adaptationProposal() { return adaptationAssessment().proposal; }
let visibleAdaptation=null;
function adaptationStamp(a){
  return a.proposal?JSON.stringify([today(),adaptationDate(),a.before,a.after,a.basis,a.proposal,a.rows]):null;
}
const adaptationReasons = {
  profile: "Автоматическая корректировка недоступна для этого профиля. Ручные ориентиры сохраняются.",
  goal: "Для этой цели автоматическая корректировка пока не предусмотрена.",
  manual: "Ручной, прежний или изменившийся профиль не используется для автоматической корректировки. Если хотите использовать расчётную модель, примените стартовый расчёт в профиле.",
  history: "Нужны четыре последовательные недели наблюдений.",
  recent: "Цель недавно менялась или уже запланирована новая. Сначала накопите четыре недели со стабильным ориентиром.",
  supplements: "Учёт креатина изменился. Вес может временно меняться независимо от энергетического баланса.",
  coverage: "В каждой из четырёх недель нужны минимум пять подтверждённых дней с калориями и три измерения веса.",
  variable: "Дневные ориентиры или тренировочные прибавки недостаточно сопоставимы. Нужен стабильный базовый ориентир, умеренные прибавки на записанных тренировках и подтверждённое питание в обоих типах дней.",
  planned: "Есть запланированные занятия без связанной записи о выполнении. Проверьте спортивный календарь.",
  load: "Записанная нагрузка по видам спорта несопоставима или часть занятий не классифицирована.",
  stable: "Условия для безопасной корректировки не подтверждены или изменение не требуется.",
  declined: "Вы отклонили похожее изменение. Помощник не повторяет его 14 дней; цель остаётся прежней.",
  historyFull: "Журнал решений достиг предельного размера. Ручные ориентиры доступны."
};
function adaptationDate() {
  return dayPlan23(today()) ? shift(today(), 1) : effectiveDate();
}
function adaptationPanel() {
  const a = adaptationAssessment(), p = a.proposal;
  visibleAdaptation=adaptationStamp(a);
  return p
    ? `<section class="card"><h2>Обновление ориентира</h2><p>За четыре недели подтверждено ${p.observedDays} дней питания. Масса менялась в среднем на ${signed22(p.weeklyChange * 100, 2)}% в неделю при сопоставимой записанной нагрузке.</p><p>Текущий ориентир: ${num(baseGoalsAt(today()).k)} ккал. Предложение: ${num(p.targets.k)} ккал (${signed22(p.targets.k-baseGoalsAt(today()).k,0)} ккал) с ${dateLabel(adaptationDate())}. Прошлые дни не изменятся. Сегодняшний отдельный тренировочный ориентир сохранится.</p><p class="muted">Средние по подтверждённым дням: факт ${num(p.meanActual)} / цель ${num(p.meanGoal)} ккал. Учитываются индивидуальные ориентиры каждого дня.</p><p class="notice">Это осторожное предложение по дневнику, а не измеренный расход энергии или медицинское назначение.</p><div class="row wrap"><button class="btn" data-action="adapt-target">Подтвердить изменение</button><button class="btn secondary" data-action="decline-target">Оставить текущую цель</button></div></section>`
    : `<section class="card compact"><h2>Адаптация ориентиров</h2><p class="muted">${esc(adaptationReasons[a.code] || "Недостаточно данных.")}</p></section>`;
}
function reviewActivityContext(length,end,minimum) {
  const source=healthSource(), dates=dates22(length,end);
  const recovery=SytoRecoveryAnalytics;
  const current=recovery.rows(dates,source,shift(dates[0],-1));
  const priorDates=dates22(length,shift(end,-length));
  const prior=recovery.rows(priorDates,source,shift(priorDates[0],-1));
  const fatigue=recovery.reference(current,prior,"fatigue");
  const body=SytoBodySport.bodyTrend([...priorDates,...dates].map(date=>({
    date,values:{weight:source.weight(date),fat:source.measure(date)?.bodyFat}
  })),{end,days:length});
  const fat=body.metrics.fat;
  const fatigueText=fatigue.difference===null ? "разница пока не рассчитана"
    : signed22(fatigue.difference,1)+" балла к предыдущему периоду";
  const canCompareFat=fat.current.count>=minimum&&fat.previous.count>=minimum;
  const fatText=canCompareFat ? signed22(fat.delta,1)+" п. п. к предыдущему периоду" : "разница пока не рассчитана";
  const sessions=S.sport.filter(workout=>workout.date>=dates[0]&&workout.date<=end);
  const training=SytoBodySport.training(sessions);
  return `<section class="entry"><h3>Состав тела, нагрузка и самочувствие</h3>
    <p>Доля жира · ${fatText} (${fat.current.count} и ${fat.previous.count} изм.).</p>
    <p>Субъективная усталость · ${fatigueText} (${fatigue.currentCount} и ${fatigue.previousCount} дн.).</p>
    ${training.workSets!==null?`<p>Силовая работа · ${training.workSets} подходов без разминки.</p>`:""}
    <div class="row wrap">
      ${[["body","Состав тела"],["sport","Нагрузка"],["recovery","Восстановление"]].map(([key,label])=>`<button class="btn plain" data-action="intelligence-detail" data-section="${key}" data-end="${end}">${label}</button>`).join("")}
    </div></section>`;
}

function foodHabitsPanel(length, end, summary, previousSummary) {
  const rows = dates22(length, end).map(date => ({
    date, complete: completeDay(date), food: dayFood(date), supplements: daySupp(date),
    training: daySport(date).length > 0,
  }));
  const report = SytoIntelligence.foodHabits(rows, length, MEALS);
  const value = (n, unit) => n.mean === null ? "—" : num(n.mean,1) + " " + unit;
  const share = metric => metric.mean === null ? "—" : num(metric.mean * 100,1) + "%";
  const periodChange = key => {
    const before = previousSummary?.nutrients[key], now = summary.nutrients[key];
    if (before?.paired < report.minimum || now.paired < report.minimum || !before) return "мало сопоставимых дней";
    return signed22((now.actual - now.target) - (before.actual - before.target), 1) + (key === "k" ? " ккал" : " г");
  };
  const labels = {fib:["Клетчатка","г"], ...Food.fields};
  const missing = Object.entries(report.nutrients).filter(([key, n]) => ["fib","sugar","sodium","calcium","iron","vitD"].includes(key) && n.entries > n.known)
    .sort((a, b) => a[1].known - b[1].known).slice(0, 3);
  return `<details class="entry nutrition-habits"><summary>Структура рациона и полнота данных</summary>
    <p class="muted">Основа обзора — ${report.days} подтверждённых дней из ${length}. Среднее рассчитано при наличии хотя бы ${report.minimum} полных дней по показателю.</p>
    <h3>Приёмы пищи</h3><p class="muted">Средняя доля от количества за день. Добавки входят в дневной итог.</p>
    ${report.meals.map(({meal,k,p,recorded})=>`<p><b>${meal}</b> · записано в ${recorded} дн.<br>Калории ${share(k)} (${k.count} дн.) · белок ${share(p)} (${p.count} дн.)</p>`).join("")}
    <h3>Продукты в дневнике</h3><p>Разных карточек: ${report.distinct}. Один продукт может встречаться под разными названиями.</p>
    ${report.products.map(product=>`<p>${esc(product.name)} · ${product.days} дн.</p>`).join("")}
    ${report.categories.length ? `<p class="muted">Группы продуктов: ${report.categories.map(({key,days})=>esc(catLabels23[key] || "Категория не указана")+" — "+days+" дн.").join(", ")}.</p>` : ""}
    <h3>Дни с разной нагрузкой</h3><p class="muted">Группы определены по фактически записанным тренировкам. Сравнение описывает дневник.</p>
    ${Object.entries(report.groups).map(([key,g])=>`<p><b>${key==="training"?"С записанной тренировкой":"Без записанной тренировки"}</b> · ${g.days} дн.<br>${value(g.k,"ккал")} (${g.k.count} дн.) · белок ${value(g.p,"г")} (${g.p.count} дн.)</p>`).join("")}
    <h3>Изменение отклонения от цели</h3><p>К предыдущему такому же периоду: калории — ${periodChange("k")}, белок — ${periodChange("p")}.</p>
    <h3>Нутриенты</h3>${Object.entries(labels).map(([key,[label,unit]])=>{const n=report.nutrients[key];return `<p><b>${label}</b> · ${value(n,unit)}<br><span class="muted">Полные дни ${n.days}/${report.days} · состав известен у ${n.known}/${n.entries} позиций</span></p>`;}).join("")}
    ${missing.length ? `<p class="notice">Для более точного отчёта проверьте этикетки или выберите карточки, где указаны: ${missing.map(([key])=>labels[key][0].toLowerCase()).join(", ")}.</p>` : ""}
    </details>`;
}

let familyDigestCache;
function familyWeekInsightText(insight){
  if(!insight)return "";
  const x=insight;
  if(x.key==="sleepChange")return "Средняя продолжительность сна: "+num(x.before,1)+" → "+num(x.after,1)+" ч. Сравнение двух недель ("+x.previousCount+" и "+x.currentCount+" дн. с записями). При желании посмотрите историю сна.";
  if(x.key==="weightChange")return "Средний записанный вес: "+num(x.before,1)+" → "+num(x.after,1)+" кг ("+x.previousCount+" и "+x.currentCount+" замеров). По этим данным нельзя определить изменение жировой или мышечной массы.";
  if(x.key==="coverage")return "Питание записано в "+x.logged+" из 7 дней, полных данных о калориях — за "+x.complete+". Если хотите точнее сравнивать недели, можно подтвердить уже полностью записанные дни. Это необязательно.";
  if(x.key==="sessionChange")return "В дневнике за предыдущую неделю "+x.before+" занятий, за последнюю — "+x.after+". Это сравнение записей, а не оценка нагрузки или пропущенных тренировок.";
  return "";
}
function familyTrainingContext(){
  if(!familyHasModule("athlete")||!["nutrition","recovery","kitchen"].some(familyHasModule))return "";
  const workouts=daySport(day),planned=scheduledTraining(day),plan=planState(),active=day===today()&&readLive()?.date===day;
  if(!workouts.length&&!planned.length&&!plan.training?.includes(day)&&!active)return "";
  const nutrition=familyHasModule("nutrition"),recovery=familyHasModule("recovery"),kitchen=familyHasModule("kitchen");
  const saved=nutrition?dayPlan23(day):null,base=saved?baseGoalsAt(day):null;
  const v=recovery?orbitReading(day):null;
  const c=SytoIntelligence.trainingContext({
    future:day>today(),planned,sessions:workouts,trainingMarked:Boolean(plan.training?.includes(day)),active,
    actual:nutrition?observed(day):null,target:nutrition?goalsAt(day):null,closed:nutrition&&completeDay(day),
    dayPlan:Boolean(saved),stale:Boolean(saved&&(saved.workouts!==workoutStamp23(day)||targetKeys.some(k=>saved.base[k]!==base[k]))),
    sleep:v?{value:v.sleep,kind:v.sleepKind,conflict:v.sleepConflict}:null,
    meals:kitchen?plan.slots.filter(slot=>slot.date===day):[]
  },familyEnabledModules);
  if(!c)return "";
  const tr=c.training,n=c.nutrition,r=c.recovery,k=c.kitchen;
  const row=(label,detail,action,attrs="")=>'<button type="button" class="family-digest-row" data-action="'+action+'" '+attrs+'><span>'+esc(label)+'</span><b>'+esc(detail)+'</b>'+icon("right")+'</button>';
  const sport=tr.active?"Занятие в процессе":tr.scheduled?tr.linked+" из "+tr.scheduled+" по программе":tr.sessions?num(tr.sessions)+" записано":"День отмечен в плане";
  const food=n?(n.k===null?"Нет подтверждённой калорийности":num(n.k)+" ккал")+(n.target!==null?" / "+num(n.target)+" ккал":""):"";
  const sleep=r?(r.conflict?"Выберите источник":r.sleep===null?"Нет данных":orbitSleepText(r.sleep)+(r.source==="device"?" · устройство":r.source==="manual"?" · вручную":"")):"";
  return '<details class="card family-week-digest" data-orbit-remember="training-context"><summary>Тренировочный день · сводка</summary><p class="muted">'+esc(dateLabel(day))+' · план и записи сопоставлены по дате.</p>'+
    row("Тренировки",sport,tr.active?"athlete-start":"nav",tr.active?"":'data-page="sport" data-section="sport-today"')+
    (n?row("Питание",food,"nav",'data-page="food" data-section="food-journal"')+
      (n.proteinTarget!==null?'<p class="muted">Белок: '+(n.p===null?"—":num(n.p,1))+' / '+num(n.proteinTarget,1)+' г'+(n.closed?" · день подтверждён":"")+'</p>':"")+
      (n.stale?'<p class="notice">Ориентир тренировочного дня сохранён ранее; данные изменились. Проверьте его в плане.</p>':n.dayPlan?'<p class="muted">Используется сохранённый ориентир этой даты.</p>':""):"")+
    (r?row("Сон",sleep,"family-recovery"):"")+
    (k?row("План питания",num(k.plannedMeals)+" приёмов","open-planner"):"")+
    '<p class="muted">Сводка не меняет цели, дневник или программу и не определяет готовность к нагрузке.</p></details>';
}
function familyWeekDigest(){
  if(!familyModulePageAllowed("progress"))return "";
  const end=day>=today()?shift(today(),-1):day;
  const modules=familyEnabledModules.join(",");
  if(familyDigestCache?.state!==S||familyDigestCache.end!==end||familyDigestCache.modules!==modules){
    const rows=intelligenceRows(14,end);
    familyDigestCache={state:S,end,modules,result:SytoIntelligence.weekDigest(rows.slice(7),familyEnabledModules),insight:SytoIntelligence.personalWeekInsight(rows,familyEnabledModules)};
  }
  const digest=familyDigestCache.result;
  if(!digest?.items.length)return "";
  const routes={nutrition:"progress-nutrition",athlete:"progress-sport",recovery:"progress-recovery",body:"progress-body"};
  const format=item=>{
    const {key,value,count}=item;
    if(key==="logged")return ["Дневник питания",value+" из 7 дн."];
    if(key==="calories")return ["Среднее за "+count+" полных дн.",num(value)+" ккал"];
    if(key==="sessions")return ["Записано тренировок",num(value)+" · "+count+" дн."];
    if(key==="sleep")return ["Средний сон · "+count+" дн.",num(value,1)+" ч"];
    if(key==="sleepCount")return ["Дни с записью сна",value+" из 7"];
    if(key==="weightChange")return ["Вес между "+count+" замерами",signed22(value,1)+" кг"];
    return ["Вес · один замер",num(value,1)+" кг"];
  };
  return '<section class="card family-week-digest"><h2>Последние 7 дней</h2><p class="muted">'+esc(dateLabel(digest.start))+' — '+esc(dateLabel(digest.end))+'</p>'+digest.items.map(item=>{
    const [label,value]=format(item);
    return '<button type="button" class="family-digest-row" data-action="week-digest-detail" data-end="'+digest.end+'" data-section="'+routes[item.module]+'"><span>'+esc(label)+'</span><b>'+esc(value)+'</b>'+icon("right")+'</button>';
  }).join("")+(digest.sleep?'<p class="muted">Сон: вручную '+digest.sleep.manual+' дн., с устройств '+digest.sleep.device+' дн.'+(digest.sleep.mixed?" · смешанные источники":"")+'</p>':"")+(familyWeekInsightText(familyDigestCache.insight)?'<div class="entry family-week-insight"><h3>Наблюдение недели</h3><p>'+esc(familyWeekInsightText(familyDigestCache.insight))+'</p></div>':"")+'<small class="muted">Только записанные данные. Пропуски не считаются нулями.</small></section>';
}
let intelligenceReviewDays = 7;
function intelligenceWeekPanel(expanded = false) {
  const length = intelligenceReviewDays;
  const end = day >= today() ? shift(today(),-1) : day;
  const w = SytoIntelligence.review(intelligenceRows(length,end),length);
  if(!w) return "";
  const {minimum} = w;
  const previous = SytoIntelligence.review(intelligenceRows(length,shift(end,-length)),length);
  const k=w.nutrients.k, p=w.nutrients.p, c=w.nutrients.c;
  const paired=(n,unit)=>n.paired>=minimum ? num(n.actual,1)+" / "+num(n.target,1)+" "+unit+" ("+n.paired+"/"+length+")" : "Мало сопоставимых дней ("+n.paired+"/"+length+")";
  const strength = SytoIntelligence.strengthChanges(S.sport.filter(x=>x.date>=shift(end,-27)&&x.date<=end),end).slice(0,3);
  const strengthHTML = strength.length ? '<h3>Силовые показатели за 28 дней</h3><p class="muted">Медиана лучших рабочих весов за день: последние 14 дней против предыдущих 14. Одинаковое упражнение, режим веса и число повторений.</p>'+strength.map(x=>`<div class="entry"><b>${esc(x.name)} · ${x.reps} повт.</b><div>${num(x.previous,1)} → ${num(x.current,1)} кг (${signed22(x.delta,1)} кг)</div><small class="muted">${x.mode==="added"?"Дополнительный вес":"Вес снаряда"} · ${x.previousDays} и ${x.currentDays} дней</small></div>`).join("") : '<p class="muted">Для сравнения силы нужны минимум два дня с одинаковыми рабочими повторениями в каждом из двух 14-дневных периодов.</p>';
  const weightText=w.weight.mean!==null ? num(w.weight.mean,1)+" кг"+(previous?.weight.mean!=null?" · изменение "+signed22(w.weight.mean-previous.weight.mean,1)+" кг":"") : "Мало измерений";
  return `<details class="card evo-review" id="intelligenceReview" ${expanded ? "open" : ""}><summary>Персональный отчёт за ${length} дней</summary><div class="row wrap" role="group" aria-label="Период отчёта">${[7,30].map(days => `<button class="btn secondary" data-action="intelligence-review-period" data-days="${days}" aria-pressed="${length === days}">${days} дней</button>`).join("")}</div><p class="muted">${dateLabel(shift(end,1-length))} — ${dateLabel(end)}. Последние завершившиеся календарные дни.</p>
    <p>Подтверждённое питание: <b>${w.complete}/${length}</b> · дни с записями: ${w.logged}/${length}.</p>
    <div class="row between"><span>Калории: факт / цель</span><b>${paired(k,"ккал")}</b></div>
    <div class="row between"><span>Белок: факт / цель</span><b>${paired(p,"г")}</b></div>
    <div class="row between"><span>Углеводы: факт / цель</span><b>${paired(c,"г")}</b></div>
    <div class="row between"><span>Средний вес</span><b>${weightText}</b></div>
    <div class="row between"><span>Записанные занятия</span><b>${w.sessions} · ${num(w.minutes)} мин</b></div>
    <p class="muted">В календаре: ${w.scheduled} запланировано, ${w.unmatched} без связанной записи о выполнении.</p>
    <div class="row between"><span>Средний сон</span><b>${w.sleep.mean===null?"Мало данных":num(w.sleep.mean,1)+" ч"} (${w.sleep.count}/${length})</b></div>${w.sleep.count?`<p class="muted">Сон: вручную ${w.sleep.manual} дн., с устройств ${w.sleep.device} дн.${w.sleep.mixed?" · смешанные источники":""}</p>`:""}
    ${expanded ? foodHabitsPanel(length,end,w,previous)+reviewActivityContext(length,end,minimum) : '<div data-nutrition-habits></div>'}${strengthHTML}<p class="muted">Для средних значений нужно минимум ${minimum} дней с данными по показателю.</p><p class="notice">Пропуски не считаются нулями. Тренировки, сон, питание и масса показаны вместе для наблюдения, но не доказывают причину изменений.</p></details>`;
}
document.addEventListener("toggle", event => {
  const panel = event.target;
  if (panel.id !== "intelligenceReview" || !panel.open) return;
  const placeholder = panel.querySelector("[data-nutrition-habits]");
  if (!placeholder) return;
  const length = intelligenceReviewDays;
  const end = day >= today() ? shift(today(), -1) : day;
  const summary = SytoIntelligence.review(intelligenceRows(length, end), length);
  const previous = SytoIntelligence.review(intelligenceRows(length, shift(end, -length)), length);
  if (summary) placeholder.outerHTML = foodHabitsPanel(length, end, summary, previous)+reviewActivityContext(length,end,summary.minimum);
}, true);
document.addEventListener("click", event => {
  const button = event.target.closest('#intelligenceReview [data-action="intelligence-review-period"]');
  if (!button) return;
  const next = Number(button.dataset.days);
  if (![7,30].includes(next) || next === intelligenceReviewDays) return;
  intelligenceReviewDays = next;
  $("#intelligenceReview").outerHTML = intelligenceWeekPanel(true);
  $('#intelligenceReview [aria-pressed="true"]').focus({ preventScroll: true });
});
document.addEventListener("click",event=>{
  const button=event.target.closest('#intelligenceReview [data-action="intelligence-detail"]');
  if(!button||!["body","sport","recovery"].includes(button.dataset.section)||!validDate(button.dataset.end))return;
  day=button.dataset.end;
  page="progress";
  periodDays22=intelligenceReviewDays;
  customPeriod=null;
  render();
  const target=document.getElementById("progress-"+button.dataset.section);
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:"start",behavior:"auto"});
});
function recommendationHistoryPanel(){
  const records=S.recommendations||[];
  const items=records.slice().reverse().slice(0,20).map(r=>{
    const end=shift(r.from,27);
    const rows=r.decision==="accepted"&&today()>end?intelligenceRows(28,end):[];
    const o=SytoRecommendation.outcome(r,S.goalHistory,rows,today());
    const reasons={declined:"Отклонено. Цель не изменена.",superseded:"Ориентир заменён до окончания периода наблюдений.",waiting:"Наблюдения ещё накапливаются.",insufficient:"Недостаточно подтверждённых наблюдений за первые 28 дней."};
    const result=o.code==="observed"?
      "Наблюдения за первые 28 дней: "+o.days+"/28 дней питания; средний вес последней недели "+num(o.weight,1)+" кг ("+signed22(o.delta,1)+" кг относительно недели перед решением). Факт / цель: "+num(o.meanActual)+" / "+num(o.meanGoal)+" ккал.":
      reasons[o.code];
    return '<div class="entry"><b>'+dateLabel(r.date)+' · '+(r.decision==="accepted"?"Принято":"Отклонено")+'</b><p>'+num(r.before.k)+' → '+num(r.after.k)+' ккал'+(r.decision==="accepted"?" · с "+dateLabel(r.from):"")+'</p><p class="muted">На момент решения: '+r.evidence.days+'/28 подтверждённых дней, средний вес последней недели '+num(r.evidence.weight,1)+' кг.</p><p>'+esc(result)+'</p></div>';
  }).join("");
  return '<details class="card"><summary>История рекомендаций ('+records.length+')</summary><p class="muted">Сохраняются только ваши решения. История входит в резервную копию. Последние 20 решений показаны здесь.</p>'+(items||'<p class="empty">Пока нет сохранённых решений.</p>')+'<p class="notice">Последующие показатели описывают наблюдения из дневника и могут меняться при его редактировании. Они не доказывают влияние рекомендации.</p></details>';
}
document.addEventListener("click",async event=>{
  const action=event.target.closest("button")?.dataset.action;
  if(!["adapt-target","decline-target"].includes(action))return;
  const a=adaptationAssessment();
  if(!a.proposal||visibleAdaptation!==adaptationStamp(a)){
    render();notify("Данные изменились. Проверьте предложение заново.");return;
  }
  const decision=action==="adapt-target"?"accepted":"declined";
  const record=SytoRecommendation.create({id:id(),date:today(),from:adaptationDate(),basis:a.basis,before:a.before,after:a.after,proposal:a.proposal,days:a.rows,decision});
  if(!record){notify("Не удалось сохранить решение.");return;}
  const next=SytoRecommendation.append(S.recommendations,record);
  if(!next){notify("Не удалось сохранить решение.");return;}
  if(await change(s=>{
    s.recommendations=next;
    if(decision==="accepted")setTargets(s,a.after,"adaptive",record.from,record.id);
  })){
    visibleAdaptation=null;
    render();
    notify(decision==="accepted"?"Ориентир обновлён":"Текущая цель сохранена");
  }
});
