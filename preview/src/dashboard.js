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
  const water = S.water[day] || 0;
  const training = daySport(day);
  const minutes = training.reduce((sum, w) => sum + w.minutes, 0);
  const visibleDate = new Date(day + "T12:00:00").toLocaleDateString("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const statuses = MEALS.map((meal) => {
    const food = dayFood(day).filter((x) => x.meal === meal);
    const energy = food.length ? E.sum(food).k : null;
    return `<div class="meal-line"><button class="meal-open" data-action="${food.length ? "edit-meal" : "addfood"}" data-meal="${meal}">${meal}</button>
      <span class="muted">${food.length ? (energy === null ? "Калории не указаны" : num(energy) + " ккал") : "Пока пусто"}</span>
      <button class="iconbtn" data-action="addfood" data-meal="${meal}" aria-label="Добавить продукты, ${meal}">${icon("plus")}</button></div>`;
  }).join("");
  return `<div class="day-heading"><div><p class="eyebrow">${esc(visibleDate)}</p><h1>${day === today() ? "Сегодня" : "Дневник"}</h1></div>${datebar()}</div>
    <div class="day-grid"><section class="energy-hero">
      <div class="row between"><h2>Питание</h2><button class="hero-link" data-action="nav" data-page="food">Дневник ${icon("right")}</button></div>
      <div class="hero-kcal"><strong>${fmt(calories)}</strong><span>ккал записано</span></div>
      <p class="hero-target">${target ? `Ориентир ${num(target)} ккал${calories === null ? "" : calories <= target ? " · осталось " + num(target - calories) : " · выше на " + num(calories - target)}` : "Ориентир можно настроить в профиле"}</p>
      ${actual && calories === null ? '<p class="hero-target">Не у всех записей известна калорийность.</p>' : ""}
      <div class="hero-macros">${[
        ["p", "Белки"],
        ["f", "Жиры"],
        ["c", "Углеводы"],
      ]
        .map(([key, label]) => {
          const entries = actual?.[key] ?? null;
          const goal = goals[key];
          return `<div><span>${label}</span><strong>${fmt(entries, 1)} <small>${goal ? " / " + num(goal) : ""} г</small></strong>
          <div class="hero-track" aria-hidden="true"><i style="width:${goal && entries !== null ? Math.min((entries / goal) * 100, 100) : 0}%"></i></div></div>`;
        })
        .join("")}</div>
      <button class="hero-button full" data-action="addfood">${icon("plus")} Записать еду</button>
    </section>
    ${signatureQuickActions()}
    <section class="card meal-overview"><div class="row between"><h2>Приёмы пищи</h2><button class="btn plain" data-action="nav" data-page="food">Все записи</button></div>${statuses}</section>
    ${!S.person.goal ? `<section class="card profile-prompt"><h2>Ваши ориентиры</h2><p class="muted">Укажите цель и активность, чтобы получить стартовый расчёт.</p><button class="btn secondary" data-action="profile-start">Заполнить профиль</button></section>` : ""}
    ${
      showWidget("water") || showWidget("sport")
        ? `<div class="day-widgets">
      ${
        showWidget("water")
          ? `<section class="card"><div class="row between"><h2>Вода</h2>${icon("water")}</div><div class="widget-value">${num(water)} <small>мл</small></div>
        <div class="row"><button class="btn secondary grow" data-action="water" data-delta="250">+250 мл</button><button class="iconbtn" data-action="water" data-delta="-250" aria-label="Убрать 250 мл">−</button></div></section>`
          : ""
      }
      ${
        showWidget("sport")
          ? `<section class="card"><div class="row between"><h2>Тренировки</h2>${icon("sport")}</div><div class="widget-value">${training.length ? num(minutes) : "—"} <small>мин</small></div>
        <button class="btn secondary full" data-action="addsport">Добавить</button></section>`
          : ""
      }
      </div>`
        : ""
    }
    ${completion22()}
    ${intelligenceWeekPanel()}
    ${showWidget("recovery") ? `<section class="card compact row between"><h2>Самочувствие</h2><button class="btn secondary" data-action="checkin22">Записать</button></section>` : ""}
    ${showWidget("coach") ? `<details class="card coach-panel"><summary>Подбор еды</summary>${coach22()}</details>` : ""}
    </div>`;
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
