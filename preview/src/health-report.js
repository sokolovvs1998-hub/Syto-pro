"use strict";

const reportSections = {
  nutrition: "Питание и нутриенты",
  body: "Масса и состав тела, замеры",
  sport: "Спорт и силовые показатели",
  recovery: "Сон и восстановление",
  imported: "Импортированные измерения",
};
let activeReportDates = [];
let pdfEngine;
function healthReportCard(dates) {
  activeReportDates = dates;
  return `<section class="card health-analytics-card"><h2>Личный отчёт</h2>
    <p class="muted">${dateLabel(dates[0])} — ${dateLabel(dates.at(-1))}</p>
    <button class="btn secondary" data-action="health-report-open">Подготовить отчёт</button></section>`;
}
function reportData(dates, withHealth) {
  const A = SytoHealthAnalytics;
  const from = dates[0],
    to = dates.at(-1);
  const rows = A.rows(dates, healthSource());
  const sections = Object.fromEntries(
    Object.keys(reportSections).map((k) => [k, []]),
  );
  const descriptors = new Map();
  for (const [key, m] of Object.entries(A.metrics)) {
    if (m.imported && !withHealth) continue;
    const area = m.imported
      ? "imported"
      : m.nutrition
        ? "nutrition"
        : [
              "weight",
              "fat",
              "waist",
              "hips",
              "chest",
              "arm",
              "fatMass",
              "leanMass",
            ].includes(key)
          ? "body"
          : [
                "workSets",
                "implementVolume",
                "addedVolume",
                "rpeLoad",
                "minutes",
                "activeEnergy",
                "sessions",
              ].includes(key)
            ? "sport"
            : "recovery";
    const s = A.summarize(rows, key);
    if (!s.count && !s.partial) continue;
    const ref = m.imported ? importedHealthSeries(m.imported) : null;
    const source = ref?.sources.find((x) => x.key === ref.selected);
    const origin = source
      ? [
          Health.providers[source.provider],
          source.origin,
          methodNames[source.method] || source.method,
        ].join(" · ")
      : m.imported ? "Импортированные данные · источник не выбран" : "Ручной дневник";
    const stat = { key, label: m.label, unit: m.unit, summary: s, origin };
    sections[area].push(stat);
    descriptors.set(key, stat);
  }
  const inRange = (d) => d >= from && d <= to;
  const goals = S.goalHistory
    .filter((x) => inRange(x.from))
    .sort((a, b) => a.from.localeCompare(b.from));
  const decisions = (S.recommendations || [])
    .filter((x) => inRange(x.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const strength = SytoBodySport.training(
    S.sport.filter((w) => inRange(w.date)),
  ).exercises;
  return {
    from,
    to,
    rows,
    sections,
    descriptors,
    goals,
    decisions,
    strength,
    confirmed: dates.filter(completeDay).length,
  };
}
function summaryValue(s) {
  return s.summary.value === null
    ? "—"
    : num(s.summary.value, 2) + " " + s.unit;
}
function reportGoalText(g) {
  const t = g.targets;
  return `${t.k || "—"} ккал · Б ${t.p || "—"} · Ж ${t.f || "—"} · У ${t.c || "—"} г`;
}
function reportDecisionText(r) {
  return `${r.decision === "accepted" ? "Принято" : "Отклонено"} · ${r.before.k} → ${r.after.k} ккал · наблюдений: ${r.evidence.days}`;
}
function reportStrengthText(e) {
  return `${Athlete.loadModes[e.mode]} · ${e.days} дн. · ${e.sets} подх.${e.best ? " · " + num(e.best.load, 1) + " кг × " + e.best.reps : ""}`;
}
function textReport(r) {
  const items = [];
  for (const [key, label] of Object.entries(reportSections)) {
    if (key === "imported" && !r.sections[key].length) continue;
    items.push({
      title: label,
      lines: r.sections[key].map(
        (s) =>
          `${s.label}: ${summaryValue(s)} · ${s.summary.count}/${s.summary.days} дн.${s.summary.partial ? " · неполных " + s.summary.partial : ""}${key === "imported" ? " · " + s.origin : ""}`,
      ),
    });
  }
  items.push({
    title: "Силовые результаты по упражнениям",
    lines: r.strength
      .slice(0, 100)
      .map((e) => e.name + " · " + reportStrengthText(e)),
  });
  items.push({
    title: "История изменения целей",
    lines: r.goals.map((g) => dateLabel(g.from) + " · " + reportGoalText(g)),
  });
  items.push({
    title: "Персональные рекомендации",
    lines: r.decisions.map(
      (d) => dateLabel(d.date) + " · " + reportDecisionText(d),
    ),
  });
  return items;
}
function csvCell(value) {
  if (value == null) return "";
  if (typeof value === "number")
    return String(Number(value.toFixed(5))).replace(".", ",");
  const text = String(value);
  // Spreadsheet cells from device names and custom exercises must remain inert text.
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function reportCsv(r) {
  const rows = [
    [
      "Дата",
      "Раздел",
      "Показатель",
      "Значение",
      "Единица",
      "Источник",
      "Статус",
    ],
  ];
  for (const dayRow of r.rows) {
    for (const [key, s] of r.descriptors) {
      const value = dayRow.values[key];
      if (value === null && !dayRow.partial[key]) continue;
      rows.push([
        dayRow.date,
        "Наблюдения",
        s.label,
        value,
        s.unit,
        s.origin,
        dayRow.partial[key] ? "Неполные данные" : "",
      ]);
    }
  }
  for (const g of r.goals)
    rows.push([
      g.from,
      "Цели",
      "Ориентиры",
      reportGoalText(g),
      null,
      "История целей",
      g.source || "",
    ]);
  for (const d of r.decisions)
    rows.push([d.date, "Рекомендации", "Решение", reportDecisionText(d)]);
  for (const e of r.strength)
    rows.push([e.best?.date || r.to, "Силовые", e.name, reportStrengthText(e)]);
  return (
    "\ufeff" +
    rows.map((row) => row.map(csvCell).join(";")).join("\r\n") +
    "\r\n"
  );
}
function reportScreen(dates) {
  const r = reportData(dates, false);
  openSheet(
    "Личный отчёт",
    `<form id="healthReportForm">
      <p>${dateLabel(r.from)} — ${dateLabel(r.to)} · полных дней питания: ${r.confirmed}</p>
      <p class="notice">Файл сохранится на устройстве только после вашего выбора. Отчёт может содержать личные данные.</p>
      <label class="row"><input type="checkbox" name="withHealth" style="width:auto"> Включить импортированные измерения</label>
      <div class="row wrap"><button class="btn secondary" type="submit" name="format" value="csv">Скачать CSV</button>
      <button class="btn" type="submit" name="format" value="pdf">Скачать PDF</button></div>
      <p id="healthReportStatus" role="status"></p></form>
      ${textReport(r)
        .map(
          (
            section,
          ) => `<details class="entry"><summary>${section.title}</summary>
        ${
          section.lines.length
            ? section.lines
                .slice(0, 25)
                .map((line) => `<p>${esc(line)}</p>`)
                .join("")
            : '<p class="empty">Нет данных за период.</p>'
        }
      </details>`,
        )
        .join("")}`,
  );
}
function localScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(Error("report-assets"));
    };
    document.head.append(script);
  });
}
async function reportPdf(r) {
  pdfEngine ??= (async () => {
    if (!window.pdfMake) await localScript("vendor/report/pdfmake.min.js");
    if (!window.pdfMake.vfs) await localScript("vendor/report/vfs_fonts.js");
    return window.pdfMake;
  })().catch((error) => {
    pdfEngine = null;
    throw error;
  });
  const pdf = await pdfEngine;
  const document = {
    pageSize: "A4",
    pageMargins: [42, 42, 42, 46],
    defaultStyle: { font: "Roboto", fontSize: 10, lineHeight: 1.15 },
    styles: {
      heading: { fontSize: 21, bold: true },
      section: { fontSize: 13, bold: true, margin: [0, 14, 0, 4] },
    },
    info: { title: "СЫТО PRO — личный отчёт" },
    content: [
      { text: "СЫТО PRO · личный отчёт", style: "heading" },
      {
        text: `${dateLabel(r.from)} — ${dateLabel(r.to)} · полных дней питания: ${r.confirmed}`,
        margin: [0, 6, 0, 6],
      },
      {
        text: "Неполные и отсутствующие данные не заменяются нулём. Показатели устройств приведены отдельно от ручного дневника.",
      },
      ...textReport(r).flatMap((s) => [
        { text: s.title, style: "section" },
        { text: s.lines.length ? s.lines.join("\n") : "Нет данных за период." },
      ]),
    ],
    footer: (page, pages) => ({
      text: page + " / " + pages,
      alignment: "center",
      fontSize: 8,
    }),
  };
  return await new Promise((resolve) =>
    pdf.createPdf(document).getBlob(resolve),
  );
}
document.addEventListener("click", (ev) => {
  if (
    ev.target.closest("[data-action='health-report-open']") &&
    activeReportDates.length
  )
    reportScreen([...activeReportDates]);
});
document.addEventListener("submit", async (ev) => {
  if (ev.target.id !== "healthReportForm") return;
  ev.preventDefault();
  const form = ev.target,
    format = ev.submitter?.value;
  if (!["csv", "pdf"].includes(format) || !activeReportDates.length) return;
  const status = $("#healthReportStatus");
  const r = reportData(
    [...activeReportDates],
    new FormData(form).has("withHealth"),
  );
  form.querySelectorAll("button").forEach((b) => {
    b.disabled = true;
  });
  status.textContent = "Готовим файл…";
  try {
    const filename = `syto-report-${r.from}-${r.to}.${format}`;
    const content =
      format === "pdf"
        ? await reportPdf(r)
        : new Blob([reportCsv(r)], { type: "text/csv;charset=utf-8" });
    if (form === $("#healthReportForm") && $("#sheet").open) {
      await SytoPlatform.saveReport(filename, content);
      status.textContent = "Файл подготовлен.";
    }
  } catch {
    status.textContent = "Файл не удалось подготовить. Попробуйте ещё раз.";
  } finally {
    form.querySelectorAll("button").forEach((b) => {
      b.disabled = false;
    });
  }
});
