"use strict";

const Plan = window.SytoMealPlan;
let planView = "week";
let planDate = null;

function planState(state = S) {
  return state.nutritionPlan || { version: 1, slots: [], checked: [] };
}
function writablePlan(state) {
  return (state.nutritionPlan ??= { version: 1, slots: [], checked: [] });
}
function monday(date) {
  const weekday = new Date(date + "T12:00:00").getDay();
  return shift(date, -((weekday + 6) % 7));
}
function planDates() {
  const selected = planDate || day;
  return planView === "day"
    ? [selected]
    : Array.from({ length: 7 }, (_, i) => shift(monday(selected), i));
}
function plannerPage() {
  const dates = planDates(),
    stored = planState();
  const values = stored.slots.filter((slot) => dates.includes(slot.date));
  return `<div class="row between wrap"><div><h1>План питания</h1><p class="muted">Запишите в дневник только то, что съели.</p></div>
    <button class="btn secondary" data-action="show-shopping">Список покупок</button></div>
    <section class="card plan-toolbar"><div class="row between wrap" aria-label="Период планирования">
      ${["day", "week"].map((value) => `<button class="btn ${planView === value ? "" : "secondary"}" data-action="plan-view" data-value="${value}" aria-pressed="${planView === value}">${value === "day" ? "День" : "Неделя"}</button>`).join("")}
      <button class="iconbtn" data-action="plan-prev" aria-label="Предыдущий период">${icon("left")}</button>
      <button class="iconbtn" data-action="plan-next" aria-label="Следующий период">${icon("right")}</button>
    </div><div class="plan-date-jump"><label>Перейти к дате<input id="planJumpDate" type="date" value="${planDate||day}"></label><button class="btn plain" data-action="plan-today">Сегодня</button></div><p class="muted">${dateLabel(dates[0])}${dates.length > 1 ? " — " + dateLabel(dates.at(-1)) : ""}</p></section>
    <div class="plan-days">${dates
      .map((date) =>
        planDay(
          date,
          values.filter((slot) => slot.date === date),
        ),
      )
      .join("")}</div>`;
}
function planDay(date, slots) {
  const target = goalsAt(date);
  const items = slots.flatMap((slot) => slot.items);
  const coverage = Food.coverage(items);
  const energy = coverage.k;
  const training = daySport(date).length;
  const scheduled = scheduledTraining(date);
  const plannedTraining = planState().training?.includes(date) || false;
  const times=scheduled.map(x=>x.time).filter(Boolean).join(" · ");
  return `<section class="card plan-day"><div class="row between wrap"><h2>${new Date(date + "T12:00:00").toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}</h2>
    ${planView === "week" ? `<button class="btn plain" data-action="plan-focus" data-date="${date}">Открыть день</button>` : ""}</div>
    <p class="muted">${items.length ? `${fmt(energy.total)} ккал в плане${energy.complete ? "" : " · неполные данные"}` : "План пуст"}
      ${target.k ? ` · ориентир ${num(target.k)} ккал` : ""}
      ${dayPlan23(date) ? " · ориентир тренировочного дня" : ""}${scheduled.length ? " · по программе: " + scheduled.length + (times ? " в " + times : "") : programSlots(date).length ? " · день отдыха по программе" : ""}${training ? ` · тренировок в дневнике: ${training}` : ""}</p>
    ${scheduled.length && target.k ? `<p class="muted">Ориентиры даты · Б ${fmt(target.p)} г · У ${fmt(target.c)} г. Запланированное занятие не меняет ориентир автоматически.</p>` : ""}
    ${date>=today()&&!slots.length&&!recorded(date)&&!completeDay(date)?`<button class="btn secondary full" data-action="menu-draft" data-date="${date}">Подобрать рацион на день</button>`:""}
    <button class="btn plain" data-action="schedule-training" data-date="${date}" aria-pressed="${plannedTraining}">${plannedTraining ? "Тренировка запланирована" : "Отметить тренировочный день"}</button>
    ${
      items.length
        ? `<p class="muted">Б ${fmt(coverage.p.total, 1)} · Ж ${fmt(coverage.f.total, 1)} · У ${fmt(coverage.c.total, 1)} г
      ${[coverage.p, coverage.f, coverage.c].every((x) => x.complete) ? "" : " · неполные данные"}</p>`
        : ""
    }
    ${MEALS.map((meal) => {
      const slot = slots.find((value) => value.meal === meal);
      const hasItems = Boolean(slot?.items.length);
      return `<div class="entry plan-meal"><div><b>${meal}</b>
      ${hasItems ? `<p class="muted">${slot.items.map((item) => esc(item.product.name)).join(", ")}</p><p class="muted">${fmt(E.sum(slot.items).k)} ккал · позиций: ${slot.items.length}</p>` : ""}</div>
      <div class="row wrap"><button class="btn secondary" data-action="plan-meal" data-date="${date}" data-meal="${meal}"
        aria-label="${hasItems ? "Изменить" : "Запланировать"} — ${meal}, ${dateLabel(date)}">${hasItems ? "Изменить" : "Добавить"}</button>
      ${hasItems ? `<button class="btn plain" data-action="plan-transfer" data-date="${date}" data-meal="${meal}" aria-label="Копировать или перенести — ${meal}, ${dateLabel(date)}">${slot.logged?"Копировать":"Перенос / копия"}</button>`:""}
      ${
        slot
          ? slot.logged
            ? '<span class="muted">В дневнике</span>'
            : date <= today()
              ? `<button class="btn plain"
        data-action="plan-log" data-date="${date}" data-meal="${meal}">В дневник</button>`
              : ""
          : ""
      }</div></div>`;
    }).join("")}</section>`;
}
function shoppingPanel() {
  const dates = planDates();
  const period = dates.length === 1 ? dates[0] : dates[0] + "|" + dates.at(-1);
  const saved = planState();
  const products = Plan.shoppingList(
    saved.slots.filter((slot) => dates.includes(slot.date)),
  );
  openSheet(
    "Список покупок",
    `<p class="muted">${dateLabel(dates[0])}${dates.length > 1 ? " — " + dateLabel(dates.at(-1)) : ""}</p>${
      products
        .map((entry) => {
          const key = period + "|" + entry.key + "|" + entry.amount.toFixed(3);
          return `<label class="entry row shopping-check"><input type="checkbox" data-shopping="${esc(key)}" ${saved.checked.includes(key) ? "checked" : ""}>
      <span class="grow">${esc(entry.name)}</span><b>${num(entry.amount, 2)} ${Food.labels[entry.unit]}</b></label>`;
        })
        .join("") ||
      '<p class="empty">Добавьте блюда в план выбранного периода.</p>'
    }`,
  );
}
function snapshotPlanItems(items) {
  return items.map((item) => {
    const base = storedFoodItem(item);
    const recipe = (S.recipes || []).find((x) => x.id === item.product.id);
    // Retain original ingredient amounts when the source recipe has subsequently changed.
    const scaled = item.ingredients?.map((line) => ({
      ...line,
      grams: (line.grams * item.grams) / item.originalGrams,
    }));
    const ingredients = scaled || Plan.ingredientSnapshot(item, recipe);
    return { ...base, ...(ingredients ? { ingredients } : {}) };
  });
}
async function savePlannedMeal(context, meal, items) {
  const original = Plan.slotId(context.date, context.meal);
  const next = Plan.slotId(context.date, meal);
  const existing = planState().slots.find((slot) => slot.id === original);
  if(!Plan.sameSlot(context.slot,existing)){
    notify("План изменился после открытия формы. Откройте актуальный приём пищи.");
    return;
  }
  if (existing?.logged && next !== original) {
    notify("Смените приём пищи в дневнике. Этот план уже был внесён.");
    return;
  }
  if (next !== original && planState().slots.some((slot) => slot.id === next)) {
    notify(
      "На этот приём пищи уже есть план. Откройте его для редактирования.",
    );
    return;
  }
  const snapshots = snapshotPlanItems(items);
  if (
    await change((state) => {
      const plan = writablePlan(state);
      plan.slots = plan.slots.filter((slot) => slot.id !== original);
      if (snapshots.length || existing?.logged)
        plan.slots.push({
          date: context.date,
          meal,
          id: next,
          items: snapshots,
          logged: existing?.logged || false,
        });
    })
  )
    done(items.length ? "План сохранён" : "Приём пищи убран из плана");
}
function copyDayForm() {
  openSheet(
    "Скопировать рацион",
    `<form id="copyDayForm"><p class="muted">В пустой день можно перенести все приёмы пищи с выбранной даты. Записи спортивных добавок добавляются вручную.</p>
    <label>Дата исходного рациона<input name="from" type="date" required max="${today()}" value="${shift(day, -1)}"></label>
    <button class="btn full">Скопировать в ${dateLabel(day)}</button></form>`,
  );
}
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id !== "copyDayForm") return;
  event.preventDefault();
  const from = form.elements.from.value;
  const entries = dayFood(from);
  if (!validDate(from) || from === day || !entries.length) {
    notify("На исходную дату нет записей для копирования.");
    return;
  }
  if (dayFood(day).length) {
    notify(
      "Для всего рациона выберите пустой день или скопируйте отдельный приём пищи.",
    );
    return;
  }
  if (
    await change((state) =>
      state.food.push(
        ...entries.map((entry) => ({
          ...storedFoodItem(entry),
          meal: entry.meal,
          date: day,
          id: id(),
        })),
      ),
    )
  ) {
    done("Рацион скопирован");
  }
});

document.addEventListener("change", async (event) => {
  const box = event.target;
  const key = box.dataset.shopping;
  if (!key) return;
  const checked = box.checked;
  if (
    !(await change((state) => {
      const plan = writablePlan(state);
      plan.checked = plan.checked.filter((entry) => entry !== key);
      if (checked) plan.checked.push(key);
    }))
  )
    box.checked = !checked;
});
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { action, date, meal, value } = button.dataset;
  if (action === "open-planner") {
    planDate = day;
    page = "planner";
    render();
    window.scrollTo(0, 0);
  }
  if (action === "copy-day") copyDayForm();
  if (action === "plan-today") {planDate=today();render();window.scrollTo(0,0);}
  if (action === "plan-transfer") planTransferForm(date,meal);
  if (action === "plan-view") {
    planView = value;
    render();
  }
  if (action === "plan-focus") {
    planDate = date;
    planView = "day";
    render();
    window.scrollTo(0, 0);
  }
  if (action === "plan-prev" || action === "plan-next") {
    planDate = shift(
      planDate || day,
      (action === "plan-prev" ? -1 : 1) * (planView === "week" ? 7 : 1),
    );
    render();
  }
  if (action === "schedule-training") {
    if (
      await change((state) => {
        const plan = writablePlan(state);
        const training = plan.training || [];
        plan.training = training.includes(date)
          ? training.filter((value) => value !== date)
          : [...training, date];
      })
    )
      render();
  }
  if (action === "show-shopping") shoppingPanel();
  if (
    action === "delete-plan-meal" &&
    cartPlan?.slot &&
    confirm("Убрать приём пищи из плана?")
  ) {
    await savePlannedMeal(cartPlan, cartPlan.meal, []);
  }
  if (action === "plan-meal") {
    const slot = planState().slots.find(
      (slot) => slot.id === Plan.slotId(date, meal),
    );
    foodPicker(meal, null, false, { date, meal, slot });
  }
  if (action === "plan-log") {
    const key = Plan.slotId(date, meal);
    const slot = planState().slots.find((slot) => slot.id === key);
    if (!slot?.items.length || slot.logged || date > today()) return;
    if (!confirm("Добавить продукты из плана в дневник?")) return;
    if (
      await change((state) => {
        const plan = writablePlan(state);
        plan.slots.find((entry) => entry.id === key).logged = true;
        state.food.push(
          ...slot.items.map((item) => ({
            ...storedFoodItem(item),
            date,
            meal,
            id: id(),
          })),
        );
      })
    ) {
      render();
      notify("План внесён в дневник");
    }
  }
});


// The draft is transient and never enters the diary; only confirmed empty-day
// plans are written in one existing IndexedDB transaction.
let menuDraft = null;
function menuContext(date,variant){
  const target=goalsAt(date);
  return {profile:S.person,target,catalog:C.products,favoriteIds:S.favorites,
    recent:S.food.filter(x=>x.date>=shift(today(),-28)&&x.date<=today()),
    training:scheduledTraining(date).length>0||Boolean(planState().training?.includes(date))||daySport(date).length>0,variant};
}
function menuAvailable(date,state=S){
  return validDate(date)&&date>=today()&&!state.food.some(x=>x.date===date)&&!state.supps.some(x=>x.date===date)&&!(state.completedDays||[]).some(x=>x.date===date)&&!planState(state).slots.some(x=>x.date===date);
}
function showMenuDraft(date,variant=0){
  if(!menuAvailable(date)){notify("Подбор доступен для пустого текущего или будущего дня.");return;}
  const context=menuContext(date,variant);
  const draft=SytoMenu.generate(context);
  const reasons={
    restricted:"Автоматический подбор недоступен для этого профиля или указанных ограничений. Используйте ручной план.",
    target:"Нужны заданные КБЖУ и клетчатка. Для подбора на день поддерживаются ориентиры 1400–4000 ккал.",
    unavailable:"Не удалось подобрать подходящие порции из проверенных продуктов. Заполните план вручную."
  };
  if(draft.code!=="ok"){menuDraft=null;openSheet("Подбор рациона",'<p class="notice">'+esc(reasons[draft.code])+'</p>');return;}
  menuDraft={date,variant,stamp:JSON.stringify([context.profile,context.target,context.training]),draft};
  const summary=()=>Object.entries({k:"Калории",p:"Белки",f:"Жиры",c:"Углеводы",fib:"Клетчатка"}).map(([k,label])=>'<div class="row between"><span>'+label+'</span><b>'+num(draft.t[k],1)+' / '+num(context.target[k],1)+(k==="k"?" ккал":" г")+'</b></div>').join("");
  openSheet("Подбор рациона",'<p class="muted">'+dateLabel(date)+(context.training?" · тренировочный день":"")+'</p><p class="notice">Это черновик из справочных продуктов, не обязательная диета. Проверьте состав и переносимость. Масса указана для готовых продуктов там, где это следует из названия. Микронутриенты не оптимизируются.</p>'+summary()+draft.meals.map(m=>'<section class="entry"><h3>'+esc(m.meal)+'</h3>'+m.items.map(x=>'<div class="row between"><span>'+esc(x.product.name)+'</span><b>'+num(x.grams)+' г</b></div>').join("")+'</section>').join("")+'<button class="btn secondary full" data-action="menu-alternative">Другой вариант</button><button class="btn full" data-action="menu-confirm">Сохранить в план питания</button><p class="muted">После сохранения любой приём пищи можно изменить. В дневник ничего не добавляется.</p>');
}
document.addEventListener("click",async event=>{
  const button=event.target.closest("button");
  const action=button?.dataset.action;
  if(action==="menu-draft")showMenuDraft(button.dataset.date);
  if(action==="menu-alternative"&&menuDraft)showMenuDraft(menuDraft.date,menuDraft.variant+1);
  if(action!=="menu-confirm"||!menuDraft)return;
  const {date,variant,stamp,draft}=menuDraft;
  const context=menuContext(date,variant);
  if(!menuAvailable(date)||stamp!==JSON.stringify([context.profile,context.target,context.training])){
    menuDraft=null;closeSheet();notify("Данные изменились. Подберите рацион заново.");return;
  }
  let saved=false;
  if(await change(state=>{
    if(!menuAvailable(date,state))return;
    const plan=writablePlan(state);
    for(const meal of draft.meals)plan.slots.push({date,meal:meal.meal,id:Plan.slotId(date,meal.meal),logged:false,items:meal.items.map(storedFoodItem)});
    saved=true;
  })){
    menuDraft=null;
    done(saved?"Рацион добавлен в план":"День уже заполнен");
  }
});


// A separate, nonpersistent preview; the plan and factual diary are untouched
// until confirmation and the existing revision-checked storage transaction.
let planTransferSource=null;
const planTransferMessages={
  invalid:"Выберите корректную дату и приём пищи.",
  same:"Выберите другой день или приём пищи.",
  stale:"Исходный план изменился. Откройте его заново.",
  logged:"Внесённый в дневник план можно только копировать.",
  occupied:"На этот приём уже есть план или запись в дневнике. Выберите свободный приём.",
  limit:"Достигнут предел количества приёмов в плане."
};
function planTransferForm(date,meal){
  const source=planState().slots.find(s=>s.id===Plan.slotId(date,meal));
  if(!source?.items.length)return;
  planTransferSource=structuredClone(source);
  const t=E.sum(source.items);
  openSheet("Перенос блюда",'<form id="planTransferForm"><p class="muted">Из '+esc(dateLabel(date))+' · '+esc(meal)+'</p><div class="plan-transfer-preview">'+source.items.map(x=>'<div class="entry row between"><span class="grow">'+esc(x.product.name)+'</span><b>'+esc(amountLabel(x))+'</b></div>').join("")+'</div><p class="advice">Итого: '+fmt(t.k)+' ккал · Б '+fmt(t.p,1)+' · Ж '+fmt(t.f,1)+' · У '+fmt(t.c,1)+' г</p><label>Действие<select name="mode"><option value="copy">Копировать, оставить исходный план</option>'+(source.logged?"":'<option value="move">Перенести, убрать исходный план</option>')+'</select></label><div class="grid"><label>Дата назначения<input name="destination" type="date" required value="'+shift(date,1)+'"></label>'+mealSelect(meal)+'</div><p class="notice">Состав и порции сохранятся. В дневник питания ничего не добавится.</p><p class="muted" id="planTransferStatus" role="status"></p><button class="btn full" type="submit">Сохранить копию</button></form>');
  refreshPlanTransfer();
}
function transferAssessment(form,state=S){
  const d=form.elements.destination.value,m=form.elements.meal.value,mode=form.elements.mode.value;
  if(!validDate(d)||!MEALS.includes(m))return {code:"invalid"};
  const hasFact=state.food.some(x=>x.date===d&&x.meal===m)||(state.completedDays||[]).some(x=>x.date===d);
  return Plan.transfer(planState(state).slots,planTransferSource,{date:d,meal:m},mode,hasFact);
}
function refreshPlanTransfer(){
  const form=$("#planTransferForm");
  if(!form)return;
  const result=transferAssessment(form),button=form.querySelector('button[type="submit"]');
  $("#planTransferStatus").textContent=result.code==="ok"?"Приём свободен. Можно сохранить.":planTransferMessages[result.code];
  button.disabled=result.code!=="ok";
  button.textContent=form.elements.mode.value==="move"?"Перенести в план":"Сохранить копию";
}
document.addEventListener("change",event=>{
  if(event.target.id==="planJumpDate"&&validDate(event.target.value)){
    planDate=event.target.value;render();
    $("#planJumpDate")?.focus({preventScroll:true});
  }
  if(event.target.form?.id==="planTransferForm")refreshPlanTransfer();
});
document.addEventListener("submit",async event=>{
  const form=event.target;
  if(form.id!=="planTransferForm")return;
  event.preventDefault();
  const result=transferAssessment(form);
  if(result.code!=="ok"){refreshPlanTransfer();return;}
  const date=form.elements.destination.value,move=form.elements.mode.value==="move";
  if(await change(state=>{writablePlan(state).slots=result.slots;})){
    planTransferSource=null;
    planDate=date;
    done(move?"Приём пищи перенесён":"Копия добавлена в план");
  }
});
