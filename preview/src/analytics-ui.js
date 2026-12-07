const chartLabels = {
  food: ["Калории", "ккал"],
  weight: ["Масса тела", "кг"],
  fat: ["Доля жира", "%"],
  waist: ["Талия", "см"],
  workout: ["Длительность тренировок", "мин"],
  sleep: ["Сон", "ч"],
  mood: ["Самочувствие", "из 5"],
  energy: ["Энергия", "из 5"],
};
let chartKind = "weight",
  customPeriod = null;

function chartsPanel(dates) {
  const [label, unit] = chartLabels[chartKind];
  const points = SytoAnalytics.series(chartKind, dates, {
    total: observed,
    goal: goalsAt,
    closed: completeDay,
    workouts: daySport,
    state: S,
  });
  const range = SytoAnalytics.bounds(points);
  const title = `<div class="row between"><h2>Динамика</h2><button class="btn plain" data-action="custom-period">Свой период</button></div>
    <label>Показатель<select id="chartKind">${Object.entries(chartLabels)
      .map(
        ([k, [name]]) =>
          `<option value="${k}" ${k === chartKind ? "selected" : ""}>${name}</option>`,
      )
      .join("")}</select></label>`;
  if (!range || !points.some((x) => x.value !== null))
    return `<section class="card">${title}<p class="empty">За этот период данных нет.</p></section>`;
  const [min, max] = range;
  const X = (i) => 42 + (i / Math.max(1, points.length - 1)) * 304;
  const Y = (value) => 18 + ((max - value) / (max - min)) * 124;
  const axes = [min, (max + min) / 2, max]
    .map(
      (v) =>
        `<line x1="42" x2="346" y1="${Y(v)}" y2="${Y(v)}"></line><text x="36" y="${Y(v) + 4}" text-anchor="end">${num(v, 1)}</text>`,
    )
    .join("");
  const marks = points
    .map(
      (
        { value, goal },
        i,
      ) => `<g>${goal != null ? `<circle class="goalmark" cx="${X(i)}" cy="${Y(goal)}" r="2"></circle>` : ""}
    ${value != null ? `<circle cx="${X(i)}" cy="${Y(value)}" r="${points.length > 90 ? 2 : 4}"></circle>` : ""}</g>`,
    )
    .join("");
  const latest = points.findLastIndex((x) => x.value != null);
  const description = points.map(({ date, value, goal, detail }) =>
    [
      dateLabel(date),
      value == null ? "нет данных" : `${num(value, 1)} ${unit}`,
      goal == null ? "" : `ориентир ${num(goal, 1)} ${unit}`,
      detail,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  return (
    `<section class="card">${title}<figure class="trend">
    <svg viewBox="0 0 360 172" role="img" aria-label="${label}, ${unit}">${axes}${marks}
      <circle id="chartMarker" cx="${X(latest)}" cy="${Y(points[latest].value)}" r="7" fill="none" stroke="var(--accent)"/>
      <text x="42" y="164">${dateLabel(dates[0])}</text><text x="346" y="164" text-anchor="end">${dateLabel(dates.at(-1))}</text>
    </svg>
    <label>Выбрать день<input id="chartDay" type="range" min="0" max="${points.length - 1}" value="${latest}" ${points.length === 1 ? "disabled" : ""}></label>
    <figcaption id="chartReading" role="status">${esc(description[latest])}</figcaption>
    ${points.some((x) => x.goal != null) ? '<p class="muted">Светлые точки — исторические ориентиры.</p>' : ""}</figure>
    </section>` +
    `<template id="chartData">${esc(JSON.stringify({ description, points: points.map(({ value }, i) => [X(i), value == null ? null : Y(value)]) }))}</template>`
  );
}

document.addEventListener("change", (event) => {
  if (
    event.target.id === "chartKind" &&
    Object.hasOwn(chartLabels, event.target.value)
  ) {
    chartKind = event.target.value;
    render();
    $("#chartKind")?.focus();
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id !== "chartDay") return;
  const data = JSON.parse($("#chartData").content.textContent);
  const i = Number(event.target.value);
  const [x, y] = data.points[i];
  const marker = $("#chartMarker");
  marker.style.visibility = y === null ? "hidden" : "visible";
  marker.setAttribute("cx", x);
  if (y !== null) marker.setAttribute("cy", y);
  event.target.setAttribute("aria-valuetext", data.description[i]);
  $("#chartReading").textContent = data.description[i];
});
document.addEventListener("click", (event) => {
  if (event.target.closest("button")?.dataset.action !== "custom-period")
    return;
  openSheet(
    "Период для анализа",
    `<form id="periodForm"><label>С<input name="from" type="date" required value="${customPeriod?.from || shift(day, -13)}"></label>
    <label>По<input name="to" type="date" required max="${today()}" value="${customPeriod?.to || day}"></label>
    <button class="btn full">Показать</button></form>`,
  );
});
document.addEventListener("submit", (event) => {
  if (event.target.id !== "periodForm") return;
  event.preventDefault();
  const { from, to } = Object.fromEntries(new FormData(event.target));
  const size = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  if (
    !validDate(from) ||
    !validDate(to) ||
    size < 1 ||
    size > 366 ||
    to > today()
  ) {
    notify("Выберите диапазон от одного дня до года.");
    return;
  }
  customPeriod = { from, to, size };
  day = to;
  done("Период обновлён");
});
