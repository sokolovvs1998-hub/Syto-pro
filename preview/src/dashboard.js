const widgetNames = {
  water: "Вода",
  sport: "Тренировки",
  coach: "Подбор еды",
  recovery: "Самочувствие",
};

function viewOptions() {
  const prefs = S.view || {};
  return `<section class="card"><h2>Оформление</h2><form id="viewForm">
  <label>Тема<select name="theme">${[
    ["system", "Как на устройстве"],
    ["light", "Светлая"],
    ["dark", "Тёмная"],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}" ${(prefs.theme || "system") === value ? "selected" : ""}>${label}</option>`,
    )
    .join("")}</select></label>
  <label class="check"><input type="checkbox" name="dense" ${prefs.dense ? "checked" : ""}>Компактный режим</label>
  <fieldset><legend>На главной</legend>${Object.entries(widgetNames)
    .map(
      ([key, label]) =>
        `<label class="check"><input type="checkbox" name="${key}" ${!prefs.hidden?.includes(key) ? "checked" : ""}>${label}</label>`,
    )
    .join("")}</fieldset>
  <button class="btn full">Сохранить оформление</button></form></section>`;
}
function showWidget(name) {
  return !S.view?.hidden?.includes(name);
}
// The focus changes presentation only; all values come from existing state.
let adaptiveFocus = "fuel";
function adaptiveContext() {
  return '<div class="adaptive-context" role="group" aria-label="Фокус главной">' +
    [["fuel","Питание"],["train","Нагрузка"],["recover","Восстановление"]].map(([id,label]) =>
      '<button type="button" data-adaptive-focus="'+id+'" aria-pressed="'+(adaptiveFocus===id)+'">'+label+'</button>').join("") +
    '</div>';
}
function adaptiveMetric(label,value,detail,action,attributes="") {
  return '<button type="button" class="adaptive-metric" data-action="'+action+'" '+attributes+'><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></button>';
}
function adaptiveMetrics(date) {
  const workouts=daySport(date),past=date<=today(),r=past?recoveryDay(date):{},w=past?byDate("weights",date)[0]:null;
  const minutes=workouts.reduce((sum,x)=>sum+(Number.isFinite(x.minutes)?x.minutes:0),0);
  const tiles=[];
  if(showWidget("sport")) tiles.push(adaptiveMetric("Тренировки",workouts.length?num(minutes)+" мин":"—",workouts.length?num(workouts.length)+" зан.":"Нет записей","nav",'data-page="sport"'));
  if(showWidget("water")) tiles.push(adaptiveMetric("Вода",num(S.water[date]||0)+" мл","Отметить воду +250 мл","water",'data-delta="250"'));
  if(past&&showWidget("recovery"))tiles.push(adaptiveMetric("Сон",r.sleep==null?"—":num(r.sleep,1)+" ч","Записать состояние","athlete-recovery"));
  if(past)tiles.push(adaptiveMetric("Вес",w?num(w.kg,1)+" кг":"—","Записать измерение","weight"));
  return tiles.length?'<div class="adaptive-metric-grid">'+tiles.join("")+'</div>':"";
}
function adaptiveFocusPanel(date) {
  if(adaptiveFocus==="fuel")return "";
  const past=date<=today(),training=daySport(date),r=past?recoveryDay(date):{};
  const minutes=training.reduce((sum,x)=>sum+(Number.isFinite(x.minutes)?x.minutes:0),0);
  const train=adaptiveFocus==="train";
  const title=train?"Нагрузка за день":"Восстановление";
  const value=train?(training.length?num(minutes):"—"):(r.sleep==null?"—":num(r.sleep,1));
  const unit=train?"мин записано":"ч сна";
  const description=train?(training.length?num(training.length)+" записанных занятий":"Тренировки за день не записаны"):(past?(r.sleep==null?"Нет записи сна":"Сон по вашей записи"):"За будущую дату нет наблюдений");
  const detail=train?"Откройте журнал тренировок, чтобы записать занятие или посмотреть историю.":(past?(r.readiness==null?"Готовность не отмечена.":"Самооценка готовности: "+num(r.readiness,1)+"/5."):"Восстановление можно записать за текущую или прошедшую дату.");
  const action=train?'<button class="hero-button full" data-action="nav" data-page="sport">Открыть тренировки</button>':(past?'<button class="hero-button full" data-action="athlete-recovery">Записать самочувствие</button>':"");
  return '<section class="evo-energy adaptive-summary" aria-label="'+title+'"><div class="evo-energy-head"><h2>'+title+'</h2></div><div class="evo-energy-reading"><strong>'+value+'</strong><span>'+unit+'</span></div><p class="evo-energy-context">'+description+'</p><p class="adaptive-detail">'+detail+'</p>'+action+'</section>';
}
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-adaptive-focus]");
  if(!button||!["fuel","train","recover"].includes(button.dataset.adaptiveFocus))return;
  adaptiveFocus=button.dataset.adaptiveFocus;
  render();
  document.querySelector('[data-adaptive-focus="'+adaptiveFocus+'"]')?.focus({preventScroll:true});
});

function home() {
  const actual = recorded(day) ? totals(day) : null;
  const goals = goalsAt(day);
  const calories = actual?.k ?? null;
  const target = goals.k;
  const visibleDate = new Date(day + "T12:00:00").toLocaleDateString("ru-RU", {
    weekday: "long", day: "numeric", month: "long",
  });
  const grouped = new Map(MEALS.map((meal) => [meal, []]));
  for (const item of dayFood(day)) grouped.get(item.meal).push(item);
  const statuses = MEALS.map((meal) => {
    const food = grouped.get(meal) || [];
    const energy = food.length ? E.sum(food).k : null;
    return `<div class="meal-line"><button class="meal-open" data-action="${food.length ? "edit-meal" : "addfood"}" data-meal="${meal}">${meal}</button>
      <span class="muted">${food.length ? (energy === null ? "Калории не указаны" : num(energy) + " ккал") : "Пока пусто"}</span>
      <button class="iconbtn" data-action="addfood" data-meal="${meal}" aria-label="Добавить продукты, ${meal}">${icon("plus")}</button></div>`;
  }).join("");
  const macros = [["p", "Белки"], ["f", "Жиры"], ["c", "Углеводы"]].map(([key, label]) => {
    const entries = actual?.[key] ?? null;
    const goal = goals[key];
    return `<div><span>${label}</span><strong>${fmt(entries, 1)} <small>г</small></strong>
      ${goal ? `<small>Ориентир ${num(goal)} г</small>` : ""}${goal > 0 && entries !== null ? `<span class="adaptive-macro-track" role="img" aria-label="${label}: ${num(entries,1)} из ${num(goal)} г"><i style="width:${Math.max(0,Math.min(100,entries/goal*100))}%"></i></span>` : ""}</div>`;
  }).join("");
  const energyHint = target && calories !== null
    ? (calories <= target ? "Осталось " + num(target - calories) : "Выше на " + num(calories - target)) + " ккал"
    : actual && calories === null ? "Часть калорий не указана" : target ? "Нет записей за день" : "";
  const progress = target && calories !== null
    ? `<meter class="evo-meter" min="0" max="${target}" value="${Math.min(target, calories)}" aria-label="Доля дневного ориентира калорий"></meter>`
    : "";
  return `<div class="evo-day-heading"><div><p class="evo-date-label">${esc(visibleDate)}</p><h1>${day === today() ? "Сегодня" : "Дневник"}</h1></div>${datebar()}</div>
    <div class="evo-day-layout">
    ${adaptiveContext()}${adaptiveFocusPanel(day)}
    <section class="evo-energy" aria-label="Питание за день" style="--adaptive-fill:${target > 0 && calories !== null ? Math.max(0,Math.min(100,calories/target*100)) : 0}%">
      <div class="evo-energy-head"><h2>Питание за день</h2><button class="hero-link" data-action="scan-direct">Штрихкод ${icon("right")}</button></div>
      <div class="evo-energy-reading"><strong>${target > 0 && calories !== null ? num(Math.abs(target-calories)) : fmt(calories)}</strong><span>${target > 0 && calories !== null ? (calories>target?"ккал сверх ориентира":"ккал осталось") : "ккал записано"}</span></div>
      <div class="evo-energy-context">
        ${target ? `<span class="hero-target">Ориентир ${num(target)} ккал</span>` : '<button class="hero-link" data-action="settings">Задать ориентиры</button>'}
        ${target > 0 && calories !== null ? `<span>Записано ${num(calories)} ккал</span>` : energyHint ? `<span>${energyHint}</span>` : ""}
      </div>
      ${progress}
      <div class="evo-macros">${macros}</div>
      <button class="hero-button full" data-action="addfood">${icon("plus")} Записать еду</button>
    </section>
    <section class="card meal-overview evo-meals"><div class="row between"><h2>Приёмы пищи</h2><button class="btn plain" data-action="nav" data-page="food">Все записи</button></div>${statuses}</section>
    ${adaptiveMetrics(day)}
    ${dayWorkspace(day)}
    </div>`;
}

function dayWorkspace(date) {
  const training = daySport(date);
  const weight = date <= today() ? byDate("weights", date)[0] : null;
  const r = date <= today() ? recoveryDay(date) : {};
  const minutes = training.reduce((sum, w) => sum + w.minutes, 0);
  return `<section class="card signature-quick evo-day-tasks"><h2>План и состояние</h2>
      <div class="evo-task-list">
        <button class="evo-task" data-action="open-planner"><span>План питания</span><small>Меню и покупки</small>${icon("right")}</button>
        ${showWidget("sport") ? `<button class="evo-task" data-action="nav" data-page="sport"><span>Тренировки</span><small>${training.length ? num(minutes) + " мин" : "Открыть журнал"}</small>${icon("right")}</button>` : ""}
        ${date <= today() ? `<button class="evo-task" data-action="weight"><span>Вес</span><small>${weight ? num(weight.kg, 1) + " кг" : "Записать"}</small>${icon("right")}</button>` : ""}
        ${showWidget("recovery") && date <= today() ? `<button class="evo-task" data-action="athlete-recovery"><span>Восстановление</span><small>${r.sleep == null ? "Сон и состояние" : num(r.sleep, 1) + " ч сна"}</small>${icon("right")}</button>` : ""}
      </div>
    </section>
    ${showWidget("water") ? `<section class="card evo-water"><div><h2>Вода</h2><p class="muted">${num(S.water[date] || 0)} мл</p></div><div class="row"><button class="btn secondary" data-action="water" data-delta="250">+250 мл</button><button class="iconbtn" data-action="water" data-delta="-250" aria-label="Убрать 250 мл">−</button></div></section>` : ""}
    ${!S.person.goal ? '<section class="card profile-prompt"><h2>Ваши ориентиры</h2><p class="muted">Укажите цель и активность, чтобы получить стартовый расчёт.</p><button class="btn secondary" data-action="profile-start">Заполнить профиль</button></section>' : ""}
    ${completion22()}
    ${intelligenceWeekPanel()}
    ${showWidget("coach") ? '<details class="card coach-panel"><summary>Подбор еды</summary>' + coach22() + '</details>' : ""}`;
}

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id !== "viewForm") return;
  event.preventDefault();
  const data = new FormData(form);
  const view = {
    theme: data.get("theme"),
    dense: data.has("dense"),
    hidden: Object.keys(widgetNames).filter((key) => !data.has(key)),
  };
  if (await change((state) => (state.view = view))) {
    render();
    notify("Оформление сохранено");
  }
});
