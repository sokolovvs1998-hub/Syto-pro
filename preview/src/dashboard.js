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
      ${goal ? `<small>Ориентир ${num(goal)} г</small>` : ""}</div>`;
  }).join("");
  const energyHint = target && calories !== null
    ? (calories <= target ? "Осталось " + num(target - calories) : "Выше на " + num(calories - target)) + " ккал"
    : actual && calories === null ? "Часть калорий не указана" : target ? "Нет записей за день" : "";
  const progress = target && calories !== null
    ? `<meter class="evo-meter" min="0" max="${target}" value="${Math.min(target, calories)}" aria-label="Доля дневного ориентира калорий"></meter>`
    : "";
  return `<div class="evo-day-heading"><div><p class="evo-date-label">${esc(visibleDate)}</p><h1>${day === today() ? "Сегодня" : "Дневник"}</h1></div>${datebar()}</div>
    <div class="evo-day-layout">
    <section class="evo-energy" aria-label="Питание за день">
      <div class="evo-energy-head"><h2>Питание за день</h2><button class="hero-link" data-action="scan-direct">Штрихкод ${icon("right")}</button></div>
      <div class="evo-energy-reading"><strong>${fmt(calories)}</strong><span>ккал записано</span></div>
      <div class="evo-energy-context">
        ${target ? `<span class="hero-target">Ориентир ${num(target)} ккал</span>` : '<button class="hero-link" data-action="settings">Задать ориентиры</button>'}
        ${energyHint ? `<span>${energyHint}</span>` : ""}
      </div>
      ${progress}
      <div class="evo-macros">${macros}</div>
      <button class="hero-button full" data-action="addfood">${icon("plus")} Записать еду</button>
    </section>
    <section class="card meal-overview evo-meals"><div class="row between"><h2>Приёмы пищи</h2><button class="btn plain" data-action="nav" data-page="food">Все записи</button></div>${statuses}</section>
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
