"use strict";

const recoveryFields = {
  quality: "Качество сна",
  feeling: "Самочувствие",
  fatigue: "Усталость",
  soreness: "Болезненность мышц",
  stress: "Стресс",
  readiness: "Готовность к занятию",
};
function recoveryDay(date) {
  const r = Athlete.state(S).recovery.find((x) => x.date === date);
  const old = byDate("wellbeing", date)[0];
  return {
    date,
    ...r,
    sleep: old ? old.sleep : (r?.sleep ?? null),
    feeling: old ? old.mood : (r?.feeling ?? null),
  };
}
function athleteRecoveryPanel() {
  const selected = recoveryDay(day);
  const rows = Array.from({ length: 7 }, (_, i) => recoveryDay(shift(day, -i)));
  const recent = Array.from({ length: 7 }, (_, i) =>
    daySport(shift(day, -i)),
  ).flat();
  const observations = (key) => rows.map((r) => r[key]).filter(Number.isFinite);
  const display = (key, label, unit) => {
    const values = observations(key);
    return `<div class="row between"><span>${label}</span><b>${values.length >= 3 ? num(values.reduce((a, b) => a + b, 0) / values.length, 1) + " " + unit : "Мало данных"} <small class="muted">(${values.length}/7)</small></b></div>`;
  };
  return `<section class="card"><h2>Восстановление</h2><p class="muted">${dateLabel(day)}${selected.sleep != null ? " · сон " + num(selected.sleep, 1) + " ч" : ""}${selected.readiness != null ? " · готовность " + selected.readiness + "/5" : ""}</p>
    <p>За 7 дней · ${recent.length} занятий, ${num(recent.reduce((s, w) => s + w.minutes, 0))} мин. Дни отдыха в программе: ${rows.filter((r) => programSlots(r.date).some((x) => x.template === null) && !daySport(r.date).length).length}.</p>
    ${Object.entries(recoveryFields)
      .filter(([key]) => selected[key] != null)
      .map(
        ([key, label]) =>
          `<div class="row between"><span>${label} сегодня</span><b>${selected[key]}/5</b></div>`,
      )
      .join("")}
    ${display("sleep", "Средний сон", "ч")}${display("readiness", "Готовность", "/ 5")}${display("fatigue", "Усталость", "/ 5")}${display("pulse", "Пульс покоя", "уд/мин")}
    <p class="notice">Средние появляются от трёх измерений. Нагрузку и самочувствие можно сравнивать по датам; совпадение не показывает причину.</p>
    ${day <= today() ? '<button class="btn secondary" data-action="athlete-recovery">Записать восстановление</button>' : ""}
    </section>`;
}
function recoveryForm() {
  const r = recoveryDay(day);
  openSheet(
    "Восстановление",
    `<form id="athleteRecovery"><p class="muted">${dateLabel(day)}. Для шкал 1 означает низкую выраженность, 5 — высокую. Пустое поле оставляет показатель неизвестным.</p>
    <div class="grid"><label>Сон, часов<input type="number" name="sleep" min="0" max="24" step="0.25" value="${r.sleep ?? ""}"></label>
    <label>Пульс покоя, уд/мин<input type="number" name="pulse" min="25" max="220" value="${r.pulse ?? ""}"></label>
    ${Object.entries(recoveryFields)
      .map(
        ([k, label]) =>
          `<label>${label}<select name="${k}">${athleteOptions({ "": "Нет данных", 1: "1", 2: "2", 3: "3", 4: "4", 5: "5" }, String(r[k] ?? ""))}</select></label>`,
      )
      .join("")}</div>
    <button class="btn full">Сохранить</button></form>`,
  );
}
function sportsPlanPanel() {
  const a = Athlete.state(S),
    summaries = new Map(S.supps.map((s) => [s.id, s]));
  const checks = new Map(
    a.supplementChecks
      .filter(
        (c) => c.date === day && (c.record === null || summaries.has(c.record)),
      )
      .map((c) => [c.plan, c]),
  );
  const dates = a.supplementChecks
    .filter(
      (c) => c.date <= day && (c.record === null || summaries.has(c.record)),
    )
    .slice()
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 20);
  return `<section class="card"><h2>Расписание спортивного питания</h2>
    <p class="muted">Ежедневные записи по вашему расписанию. Порция копируется из выбранной записи.</p>
    <button class="btn secondary" data-action="athlete-supp-plan">Добавить в расписание</button>
    ${a.supplementPlan
      .map(
        (
          p,
        ) => `<div class="entry row wrap"><div class="grow"><b>${esc(p.name)}</b> · ${p.time} ${checks.has(p.id) ? " · записано" : ""}</div>
      ${day <= today() && !checks.has(p.id) && (p.source === null || summaries.has(p.source)) ? `<button class="btn plain" data-action="athlete-supp-check" data-id="${esc(p.id)}">${p.source === null ? "Отметить приём" : "Записать приём"}</button>` : ""}
      <button class="iconbtn" data-action="athlete-supp-edit" data-id="${esc(p.id)}" aria-label="Изменить напоминание">✎</button></div>`,
      )
      .join("")}
    ${dates.length ? `<details><summary>История выполнения</summary>${dates.map((c) => `<p>${dateLabel(c.date)} · ${esc(summaries.get(c.record)?.name || a.supplementPlan.find((p) => p.id === c.plan)?.name || "Ручная отметка")}</p>`).join("")}</details>` : ""}</section>`;
}
function supplementPlanForm(p) {
  const source = S.supps
    .slice()
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 100);
  if (p?.source && !source.some((x) => x.id === p.source)) {
    const previous = S.supps.find((x) => x.id === p.source);
    if (previous) source.push(previous);
  }
  openSheet(
    "Расписание спортивного питания",
    `<form id="athleteSuppPlan" data-id="${esc(p?.id || "")}">
    <label>Название<input name="name" required maxlength="120" value="${esc(p?.name || "")}"></label>
    <label>Время<input name="time" type="time" required value="${p?.time || "08:00"}"></label>
    <label>Запись, из которой брать порцию<select name="source">${athleteOptions({ "": "Только отметка в расписании", ...Object.fromEntries(source.map((x) => [x.id, x.name + " · " + dateLabel(x.date)])) }, p?.source || "")}</select></label>
    <p class="notice">Расписание не добавляет нутриенты заранее. Нажмите «Записать приём» после фактического приёма добавки.</p>
    <button class="btn full">Сохранить</button>
    ${p ? '<button class="btn danger" type="button" data-action="athlete-supp-remove">Удалить из расписания</button>' : ""}</form>`,
  );
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action^='athlete-']");
  if (!b) return;
  const a = Athlete.state(S);
  switch (b.dataset.action) {
    case "athlete-recovery":
      if (day <= today()) recoveryForm();
      break;
    case "athlete-supp-plan":
      supplementPlanForm();
      break;
    case "athlete-supp-edit": {
      const p = a.supplementPlan.find((x) => x.id === b.dataset.id);
      if (p) supplementPlanForm(p);
      break;
    }
    case "athlete-supp-remove":
      if (
        await change((s) => {
          const w = Athlete.writable(s);
          w.supplementPlan = w.supplementPlan.filter(
            (x) => x.id !== $("#athleteSuppPlan").dataset.id,
          );
        })
      )
        done("Удалено из расписания");
      break;
    case "athlete-supp-check": {
      if (day > today()) return;
      const p = a.supplementPlan.find((x) => x.id === b.dataset.id),
        source = S.supps.find((x) => x.id === p?.source);
      if (!p || (p.source !== null && !source)) return;
      if (
        await change((s) => {
          const w = Athlete.writable(s),
            key = p.id + "-" + day;
          if (
            w.supplementChecks.some(
              (c) =>
                c.id === key &&
                (c.record === null || s.supps.some((x) => x.id === c.record)),
            )
          )
            return;
          let record = null;
          if (source) {
            const same = s.supps.find(
              (x) =>
                x.date === day &&
                x.time === p.time &&
                [
                  "category",
                  "name",
                  "maker",
                  "amount",
                  "unit",
                  "ingredients",
                  "k",
                  "p",
                  "f",
                  "c",
                  "fib",
                  "caffeine",
                ].every((k) => x[k] === source[k]) &&
                JSON.stringify(x.extras || {}) ===
                  JSON.stringify(source.extras || {}),
            );
            record = same?.id || id();
            if (!same)
              s.supps.push({ ...source, id: record, date: day, time: p.time });
          }
          w.supplementChecks = w.supplementChecks.filter((c) => c.id !== key);
          w.supplementChecks.push({ id: key, plan: p.id, date: day, record });
        })
      )
        done("Приём записан");
      break;
    }
  }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (!["athleteSuppPlan", "athleteRecovery"].includes(f.id)) return;
  ev.preventDefault();
  if (!f.reportValidity()) return;
  const d = Object.fromEntries(new FormData(f));
  if (f.id === "athleteSuppPlan") {
    const p = {
      id: f.dataset.id || id(),
      name: d.name.trim(),
      time: d.time,
      source: d.source || null,
    };
    if (
      await change((s) => {
        const a = Athlete.writable(s);
        a.supplementPlan = a.supplementPlan.filter((x) => x.id !== p.id);
        a.supplementPlan.push(p);
      })
    )
      done("Расписание сохранено");
  } else if (day <= today()) {
    const r = {
      date: day,
      ...Object.fromEntries(
        ["sleep", "pulse", ...Object.keys(recoveryFields)].map((k) => [
          k,
          d[k] === "" ? null : Number(d[k]),
        ]),
      ),
    };
    if (!Object.entries(r).some(([k, v]) => k !== "date" && v !== null)) {
      notify("Укажите хотя бы один показатель.");
      return;
    }
    if (
      await change((s) => {
        const a = Athlete.writable(s);
        a.recovery = a.recovery.filter((x) => x.date !== r.date);
        const { sleep, feeling, ...observations } = r;
        a.recovery.push(observations);
        const old = s.wellbeing?.find((x) => x.date === r.date);
        s.wellbeing = (s.wellbeing || []).filter((x) => x.date !== r.date);
        s.wellbeing.push({
          date: r.date,
          sleep,
          mood: feeling,
          energy: old?.energy ?? null,
          note: old?.note ?? "",
        });
      })
    )
      done("Данные восстановления сохранены");
  }
});

function athleteNutritionCard(date) {
  const count = daySport(date).length,
    planned = scheduledTraining(date);
  const target = goalsAt(date),
    actual = Food.coverage(dayFood(date), daySupp(date));
  const keys = { k: "Энергия", p: "Белок", c: "Углеводы" };
  const confirmed = completeDay(date);
  const dates = Array.from({ length: 30 }, (_, i) => shift(date, -i)).filter(
    completeDay,
  );
  const cohorts = [[], []];
  for (const d of dates) {
    const coverage = Food.coverage(dayFood(d), daySupp(d));
    if (!Object.keys(keys).every((k) => coverage[k].complete)) continue;
    cohorts[Number(daySport(d).length > 0)].push(coverage);
  }
  const metrics = (rows) =>
    Object.keys(keys)
      .map(
        (k) =>
          num(rows.reduce((sum, c) => sum + c[k].total, 0) / rows.length) +
          " " +
          (k === "k" ? "ккал" : "г"),
      )
      .join(" · ");
  return `<section class="card"><h2>Питание и нагрузка</h2>
    <p class="muted">${dateLabel(date)} · ${count ? "Выполнено занятий: " + count : planned.length ? "По программе: " + planned.length : "Тренировок в дневнике нет"}. ${confirmed ? "Дневник подтверждён" : "Дневник не отмечен как полный"}.</p>
    ${Object.entries(keys)
      .map(([k, label]) => {
        const c = actual[k],
          unit = k === "k" ? "ккал" : "г";
        return `<div class="row between"><span>${label}</span><b>${c.total === null ? "—" : num(c.total) + " " + unit}${target[k] ? " / " + num(target[k]) + " " + unit : ""}${c.known && !c.complete ? " · частично" : ""}</b></div>`;
      })
      .join("")}
    <details><summary>Сравнить подтверждённые дни за 30 дней</summary>
      <p>Порядок показателей: энергия, белок, углеводы.</p>
      ${cohorts.map((rows, i) => `<p>${i ? "С тренировкой" : "Без записанной тренировки"}: ${rows.length >= 3 ? metrics(rows) : "мало данных"} (${rows.length} дн.)</p>`).join("")}
      <p class="muted">Учитываются дни с заполненными значениями. Средние не показывают причину изменений в тренировочных результатах.</p></details>
    <p class="notice">Ориентир меняется только после подтверждения в плане питания. Суммы от расхода тренировки не прибавляются автоматически.</p></section>`;
}
