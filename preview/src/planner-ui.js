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
    <button class="btn secondary" data-action="show-shopping">Список покупок</button>
    ${values.some(slot=>slot.items.length)?'<button class="btn secondary" data-action="plan-household-period">Семейные порции</button>':""}
    ${planView==="week" && dates.some(date=>menuAvailable(date)) ? '<button class="btn secondary" data-action="menu-week">Подобрать меню на неделю</button>' : ""}</div>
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
    ${slots.some(slot=>slot.items.length) ? `<button class="btn plain" data-action="menu-copy-day" data-date="${date}">Копировать меню дня</button>` : ""}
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
      ${hasItems ? `<p class="muted">${slot.items.map((item) => esc(item.product.name)).join(", ")}</p><p class="muted">${fmt(E.sum(slot.items).k)} ккал · позиций: ${slot.items.length}</p>${Plan.householdServings(slot)>1?`<p class="muted">Для покупок: ${Plan.householdServings(slot)} одинаковых порций</p>`:""}` : ""}</div>
      <div class="row wrap"><button class="btn secondary" data-action="plan-meal" data-date="${date}" data-meal="${meal}"
        aria-label="${hasItems ? "Изменить" : "Запланировать"} — ${meal}, ${dateLabel(date)}">${hasItems ? "Изменить" : "Добавить"}</button>
      ${hasItems ? `<button class="btn plain" data-action="plan-household" data-date="${date}" data-meal="${meal}" aria-label="Количество семейных порций — ${meal}, ${dateLabel(date)}">Порций: ${Plan.householdServings(slot)}</button>`:""}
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
let householdDraft=null;
function householdForm(slots,scope){
  if(!slots.length)return;
  householdDraft=structuredClone(slots);
  const count=Plan.householdServings(slots[0]);
  const same=slots.every(s=>Plan.householdServings(s)===count);
  openSheet("Семейные порции",`<form id="householdForm"><p class="muted">${esc(scope)} · приёмов пищи: ${slots.length}</p><label>Сколько одинаковых порций приготовить, включая вашу<select name="servings" required>${same?"":'<option value="" selected disabled>Разное количество — выберите новое</option>'}${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${same&&count===i+1?"selected":""}>${i+1}</option>`).join("")}</select></label><p class="notice">Список покупок будет рассчитан на выбранное число порций. Ваш личный план, калории и дневник не умножаются. Выбор действует только для указанных существующих приёмов пищи; порции других членов семьи считаются равными вашей.</p><button class="btn full" type="submit">Сохранить количество</button></form>`);
}
document.addEventListener("submit",async event=>{
  const form=event.target;
  if(form.id!=="householdForm")return;
  event.preventDefault();
  const expected=householdDraft,count=Number(form.elements.servings.value);
  if(!expected||Plan.setHouseholdServings(planState().slots,expected,count).code!=="ok"){notify("План изменился. Откройте семейные порции заново.");return;}
  let applied=false;
  if(await change(state=>{
    const plan=writablePlan(state),result=Plan.setHouseholdServings(plan.slots,expected,count);
    if(result.code==="ok"){plan.slots=result.slots;applied=true;}
  })){
    if(!applied){notify("План изменился. Откройте семейные порции заново.");return;}
    householdDraft=null;done("Семейные порции сохранены");
  }
});
let shoppingPendingOnly=false,shoppingByDepartment=true;
function shoppingChecklistState(state=S){
  const dates=planDates(),saved=planState(state);
  const period=dates.length===1?dates[0]:dates[0]+"|"+dates.at(-1);
  return {dates,...Plan.shoppingChecklist(saved.slots.filter(slot=>dates.includes(slot.date)),period,saved.checked,saved.shoppingHome||[])};
}
function shoppingContent(){
  const {dates,pending,purchased,covered,total,done,entries}=shoppingChecklistState();
  const row=entry=>'<div class="entry"><label class="row shopping-check">'+(entry.covered?'<span aria-hidden="true">✓</span>':'<input type="checkbox" data-shopping="'+esc(entry.checkKey)+'" '+(entry.checked?"checked":"")+'>')+'<span class="grow">'+esc(entry.name)+'</span><b>'+num(entry.amount,2)+' '+esc(Food.labels[entry.unit])+'</b></label>'+
    '<details class="food-details" '+(entry.atHome>0?'open':'')+'><summary>Есть дома'+(entry.atHome>0?" · "+num(entry.atHome,2)+" "+esc(Food.labels[entry.unit]):"")+'</summary><p class="muted">Нужно всего: '+num(entry.required,2)+' '+esc(Food.labels[entry.unit])+'</p><label>Есть дома, '+esc(Food.labels[entry.unit])+'<input type="number" min="0" max="'+Math.ceil(entry.required*1000)/1000+'" step="any" inputmode="decimal" data-shopping-home="'+esc(entry.checkKey)+'" value="'+entry.atHome+'"></label></details></div>';
  const renderRows=list=>shoppingByDepartment?Plan.shoppingDepartments(list).map(group=>'<section class="shopping-department"><h4>'+esc(group.label)+'</h4>'+group.entries.map(row).join("")+'</section>').join(""):list.map(row).join("");
  return '<p class="muted">'+dateLabel(dates[0])+(dates.length>1?" — "+dateLabel(dates.at(-1)):"")+'</p>'+
    (total?'<div class="row between"><b>Готово '+done+' из '+total+'</b><span class="muted">Купить '+pending.length+' · дома '+covered.length+'</span></div><progress max="'+total+'" value="'+done+'" aria-label="Готовность списка покупок"></progress>'+
      '<div class="row wrap"><button type="button" class="btn secondary" data-action="shopping-filter" aria-pressed="'+shoppingPendingOnly+'">'+(shoppingPendingOnly?"Показать все":"Только некупленное")+'</button><button type="button" class="btn secondary" data-action="shopping-group" aria-pressed="'+shoppingByDepartment+'">'+(shoppingByDepartment?"По алфавиту":"По отделам")+'</button><button type="button" class="btn secondary" data-action="shopping-copy" '+(pending.length?"":"disabled")+'>Скопировать оставшееся</button></div>'+
      (pending.length?'<h3>Купить</h3>'+renderRows(pending):'<p class="muted">Не осталось позиций для покупки.</p>')+
      (!shoppingPendingOnly&&purchased.length?'<h3>Куплено</h3>'+renderRows(purchased):"")+
      (!shoppingPendingOnly&&covered.length?'<h3>Уже есть дома</h3>'+renderRows(covered):"")+
      (purchased.length?'<button type="button" class="btn plain full" data-action="shopping-reset">Снять отметки о покупках</button>':"")+
      (entries.some(e=>e.atHome>0)?'<button type="button" class="btn plain full" data-action="shopping-home-reset">Очистить количество «Есть дома»</button>':"")+
      '<p class="muted">Укажите, сколько уже есть дома, только для этого списка. Остаток автоматически вычитается из потребности. Это не учёт запасов; личный дневник и план не меняются. При изменении потребности прежние отметки не применяются.</p>'
      :'<p class="empty">Добавьте блюда в план выбранного периода.</p>');
}
function shoppingPanel() {
  shoppingPendingOnly=false;shoppingByDepartment=true;
  openSheet("Список покупок",'<div id="shoppingContent">'+shoppingContent()+'</div>');
}
function refreshShopping(){
  const host=document.getElementById("shoppingContent");
  if(host&&document.getElementById("sheet").open)host.innerHTML=shoppingContent();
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
          ...(Plan.householdServings(existing)>1?{householdServings:Plan.householdServings(existing)}:{}),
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
  const homeKey=box.dataset.shoppingHome;
  const key=box.dataset.shopping||homeKey;
  if(!key)return;
  const amount=homeKey?(box.value.trim()===""?0:box.valueAsNumber):null;
  if(homeKey&&(!Number.isFinite(amount)||amount<0)){notify("Укажите неотрицательное количество.");refreshShopping();return;}
  let applied=false;
  if(await change(state=>{
    const entry=shoppingChecklistState(state).entries.find(e=>e.checkKey===key);
    if(!entry)return;
    const plan=writablePlan(state);
    applied=homeKey?Plan.setShoppingHome(plan,entry,amount):Plan.markShopping(plan,entry,box.checked);
  })){
    if(!applied)notify("Список изменился. Проверьте количество ещё раз.");
  }
  refreshShopping();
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
  if(action==="plan-household"){
    const slot=planState().slots.find(s=>s.id===Plan.slotId(date,meal));
    if(slot?.items.length)householdForm([slot],dateLabel(date)+" · "+meal);
  }
  if(action==="plan-household-period"){
    const dates=planDates();
    householdForm(planState().slots.filter(s=>dates.includes(s.date)&&s.items.length),dateLabel(dates[0])+(dates.length>1?" — "+dateLabel(dates.at(-1)):""));
  }
  if (action === "show-shopping") shoppingPanel();
  if(action==="shopping-filter"){shoppingPendingOnly=!shoppingPendingOnly;refreshShopping();}
  if(action==="shopping-group"){shoppingByDepartment=!shoppingByDepartment;refreshShopping();}
  if(action==="shopping-copy"){
    const {pending}=shoppingChecklistState();
    if(!pending.length)return;
    const value=(shoppingByDepartment?Plan.shoppingDepartmentText:Plan.shoppingText)(pending,(n,u)=>num(n,2)+" "+Food.labels[u]);
    try{await navigator.clipboard.writeText(value);notify("Список скопирован");}
    catch{
      const host=document.getElementById("shoppingContent");if(!host)return;
      let field=document.getElementById("shoppingExport");
      if(!field){field=document.createElement("textarea");field.id="shoppingExport";field.readOnly=true;field.rows=6;field.setAttribute("aria-label","Список для копирования");host.prepend(field);}
      field.value=value;field.focus();field.select();notify("Выделите и скопируйте список");
    }
  }
  if(action==="shopping-reset"){
    const {purchased}=shoppingChecklistState();
    if(!purchased.length||!confirm("Снять отметки о покупках в этом периоде?"))return;
    if(await change(state=>{
      const plan=writablePlan(state);
      for(const entry of shoppingChecklistState(state).purchased)Plan.markShopping(plan,entry,false);
    }))refreshShopping();
  }
  if(action==="shopping-home-reset"){
    if(!confirm("Очистить количество продуктов дома для этого списка?"))return;
    if(await change(state=>{
      const plan=writablePlan(state);
      for(const entry of shoppingChecklistState(state).entries.filter(e=>e.atHome>0))Plan.setShoppingHome(plan,entry,0);
    }))refreshShopping();
  }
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
let menuCopySource = [];
document.addEventListener("click", event => {
  const button=event.target.closest('[data-action="menu-copy-day"]');
  if(!button)return;
  const date=button.dataset.date;
  menuCopySource=structuredClone(planState().slots.filter(slot=>slot.date===date&&slot.items.length));
  if(!menuCopySource.length)return;
  openSheet("Копировать меню дня", `<form id="menuCopyForm">
    <p>Из ${dateLabel(date)} · приёмов пищи: ${menuCopySource.length}. Выберите пустой текущий или будущий день.</p>
    <label>Дата копии<input type="date" name="date" min="${today()}" value="${date>=today()?shift(date,1):today()}" required></label>
    <button class="btn full">Скопировать в план</button></form>`);
});
document.addEventListener("submit",async event=>{
  const form=event.target;
  if(form.id!=="menuCopyForm")return;
  event.preventDefault();
  const date=form.elements.date.value;
  if(!validDate(date)||date<today())return;
  const source=menuCopySource;
  const current=planState().slots.filter(slot=>slot.date===source[0]?.date&&slot.items.length);
  if(!Plan.sameSlot(source,current)){notify("Исходное меню изменилось. Откройте его заново.");return;}
  const result=Plan.copyDay(planState().slots,source,date,recorded(date)||completeDay(date));
  if(result.code!=="ok"){notify(planTransferMessages[result.code]||"Не удалось скопировать меню.");return;}
  if(await change(state=>{writablePlan(state).slots=result.slots;})){
    menuCopySource=[];
    planDate=date;
    done("Меню скопировано в план");
  }
});
let menuDraft = null;
function menuContext(date,variant,exclude,priorMeals){
  return {profile:S.person,target:goalsAt(date),catalog:C.products,favoriteIds:S.favorites,
    recent:S.food.filter(x=>x.date>=shift(today(),-28)&&x.date<=today()),
    training:scheduledTraining(date).length>0||Boolean(planState().training?.includes(date))||daySport(date).length>0,
    variant,exclude,priorMeals};
}
function menuAvailable(date,state=S){
  return validDate(date)&&date>=today()&&!state.food.some(x=>x.date===date)&&!state.supps.some(x=>x.date===date)&&!(state.completedDays||[]).some(x=>x.date===date)&&!planState(state).slots.some(x=>x.date===date);
}
const menuStamp = ({profile,target,training}) => JSON.stringify([profile,target,training]);
const menuReasons={
  restricted:"Автоматический подбор недоступен для этого профиля или указанных ограничений. Используйте ручной план.",
  target:"Нужны заданные КБЖУ и клетчатка. Для подбора на день поддерживаются ориентиры 1400–4000 ккал.",
  unavailable:"Для этих настроек не нашлось сочетания из справочных продуктов. Измените исключения или заполните план вручную."
};
function menuComparison(row) {
  const t=E.sum(row.draft.meals.flatMap(meal => meal.items));
  return Object.entries({k:"Калории",p:"Белки",f:"Жиры",c:"Углеводы",fib:"Клетчатка"})
    .map(([key,label]) => label + " " + num(t[key],1) + " / " + num(row.target[key],1) + (key==="k"?" ккал":" г")).join(" · ");
}
function menuShoppingPreview(rows,count){
  const entries=Plan.shoppingList(Plan.menuHouseholdSlots(rows,count));
  return entries.length?'<p class="muted">Позиций: '+entries.length+' · порций каждого приёма: '+count+'</p>'+Plan.shoppingDepartments(entries).map(group=>'<section class="shopping-department"><h4>'+esc(group.label)+'</h4>'+group.entries.map(entry=>'<div class="row between"><span>'+esc(entry.name)+'</span><b>'+num(entry.amount,2)+' '+esc(Food.labels[entry.unit])+'</b></div>').join("")+'</section>').join(""):'<p class="muted">Нет продуктов для расчёта.</p>';
}
function refreshMenuShopping(form){
  const host=form.querySelector("#menuShoppingPreview");
  if(host&&menuDraft)host.innerHTML=menuShoppingPreview(menuDraft.rows,Number(form.elements.householdServings.value));
}
function showMenuDraft(dates,variant=0,excludeText="",householdCount=1) {
  if(!Number.isInteger(householdCount)||householdCount<1||householdCount>12)householdCount=1;
  if (!dates.some(date => menuAvailable(date))) { notify("Подбор доступен для пустых текущих и будущих дней."); return; }
  const exclude=excludeText.split(/[,;\n]/).map(text=>text.trim()).filter(Boolean).slice(0,20);
  let priorMeals=[];
  const rows=dates.map((date,index)=>{
    if(!menuAvailable(date))return {date,code:"occupied"};
    const context=menuContext(date,variant+index,exclude,priorMeals);
    const draft=SytoMenu.generate(context);
    if(draft.code==="ok")priorMeals=draft.meals;
    return {date,training:context.training,target:context.target,stamp:menuStamp(context),draft,code:draft.code};
  });
  menuDraft={dates,rows,variant,excludeText};
  const valid=rows.filter(row=>row.code==="ok");
  openSheet("Подбор рациона", `<form id="menuReview">
    <p class="notice">Проверьте состав и переносимость. Справочник не подтверждает отсутствие аллергенов. Исключения ищутся по названию карточки.</p>
    <label>Исключить продукты по названию<textarea name="exclude" maxlength="240" rows="2" placeholder="Например: миндаль, йогурт">${esc(excludeText)}</textarea></label>
    <div class="row wrap"><button type="button" class="btn secondary" data-action="menu-exclude">Применить исключения</button><button type="button" class="btn secondary" data-action="menu-alternative">Другой вариант</button></div>
    ${valid.length?`<label>Сколько одинаковых порций приготовить<select name="householdServings">${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${i+1===householdCount?"selected":""}>${i+1}</option>`).join("")}</select></label><p class="muted">Включая вашу порцию. Количество влияет только на покупки, не на ваш личный рацион.</p>`:""}
    ${rows.map((row,index)=> {
      if(row.code==="occupied")return `<p class="muted">${dateLabel(row.date)} · пропущен: день уже заполнен или прошёл.</p>`;
      if(row.code!=="ok")return `<p class="notice">${dateLabel(row.date)} · ${menuReasons[row.code]}</p>`;
      return `<details class="entry" ${row===valid[0]?"open":""}><summary>${dateLabel(row.date)}${row.training?" · тренировочный день":""}</summary>
      <p class="muted" data-menu-summary="${index}">${menuComparison(row)}</p>
      ${row.draft.meals.map((meal,m)=>`<section class="entry"><h3>${esc(meal.meal)}</h3>${meal.items.map((item,i)=>`<label>${esc(item.product.name)}, г<input type="number" min="5" max="500" step="any" required inputmode="decimal" data-menu-portion="${index},${m},${i}" value="${item.grams}"></label>`).join("")}</section>`).join("")}</details>`;
    }).join("")}
    ${valid.length?`<details class="food-details"><summary>Что нужно купить по этому меню</summary><p class="muted">Предварительный список без учёта имеющихся дома продуктов.</p><div id="menuShoppingPreview">${menuShoppingPreview(rows,householdCount)}</div></details><button type="submit" class="btn full" data-action="menu-confirm">Сохранить в план питания</button>
    <p class="muted" id="menuCount">${valid.length} дн. попадёт в план. Дневник и цели сохранятся.</p>`:""}</form>`);
}
document.addEventListener("invalid",event=>{
  if (event.target.form?.id!=="menuReview") return;
  const section=event.target.closest("details");
  if(section)section.open=true;
},true);
document.addEventListener("input",event=>{
  const input=event.target;
  if (!input.dataset.menuPortion || input.form?.id!=="menuReview" || !menuDraft) return;
  const [dayIndex,mealIndex,itemIndex]=input.dataset.menuPortion.split(",").map(Number);
  const row=menuDraft.rows[dayIndex];
  if (!input.validity.valid) return;
  row.draft.meals[mealIndex].items[itemIndex].grams=Number(input.value);
  input.form.querySelector('[data-menu-summary="'+dayIndex+'"]').textContent=menuComparison(row);
  refreshMenuShopping(input.form);
});
document.addEventListener("change",event=>{
  if(event.target.form?.id==="menuReview"&&event.target.name==="householdServings")refreshMenuShopping(event.target.form);
});
document.addEventListener("click",event=>{
  const button=event.target.closest("button");
  const action=button?.dataset.action;
  if(action==="menu-draft")showMenuDraft([button.dataset.date]);
  if(action==="menu-week")showMenuDraft(planDates());
  if((action==="menu-alternative"||action==="menu-exclude")&&menuDraft&&button.form?.id==="menuReview"){
    showMenuDraft(menuDraft.dates,menuDraft.variant+(action==="menu-alternative"?1:0),button.form.elements.exclude.value,Number(button.form.elements.householdServings?.value||1));
  }
});
document.addEventListener("submit",async event=>{
  const form=event.target;
  if(form.id!=="menuReview"||!menuDraft)return;
  event.preventDefault();
  if (form.elements.exclude.value !== menuDraft.excludeText) {
    showMenuDraft(menuDraft.dates,menuDraft.variant,form.elements.exclude.value,Number(form.elements.householdServings?.value||1));
    notify("Проверьте рацион с новыми исключениями.");
    return;
  }
  const rows=menuDraft.rows.filter(row=>row.code==="ok");
  if(!rows.length)return;
  if(rows.some(row=>!menuAvailable(row.date)||row.stamp!==menuStamp(menuContext(row.date)))){
    menuDraft=null;closeSheet();notify("Данные изменились. Подберите рацион заново.");return;
  }
  const slots=Plan.menuHouseholdSlots(rows,Number(form.elements.householdServings?.value||1));
  if(!slots.length)return;
  let saved=false;
  if(await change(state=>{
    if(rows.some(row=>!menuAvailable(row.date,state)))return;
    const plan=writablePlan(state);
    plan.slots.push(...slots);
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
