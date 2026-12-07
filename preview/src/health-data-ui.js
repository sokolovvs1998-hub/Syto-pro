"use strict";

const Health = window.SytoHealthData;
const methodNames = {
  sample: "измерение",
  point: "точечный пульс",
  "interval-mean": "среднее внутри интервала",
  asleep: "записанные стадии сна",
  session: "сеанс",
  sdnn: "SDNN",
  rmssd: "RMSSD",
};
let healthOperation = 0;
let healthPreview = null;
let healthListType = "steps";

function healthProviderLabel(provider) {
  return Health.providers[provider];
}
function healthNativeStatus(status, provider) {
  if (!status || !status.available)
    return status?.needsProvider
      ? "Установите или обновите Health Connect"
      : "Источник недоступен";
  if (provider === "apple")
    return "Apple не раскрывает статус разрешения на чтение. Отсутствие записей может означать ограниченный доступ.";
  return status.granted?.length
    ? "Разрешено типов: " +
        status.granted.length +
        " из " +
        Object.keys(Health.metrics).length
    : "Доступ на чтение пока не предоставлен.";
}
function healthSettingsCard() {
  const local = Health.state(S),
    native = SytoPlatform.healthProvider();
  const providerCard = Object.entries(Health.providers)
    .map(([key, title]) => {
      const source = local.sources[key];
      const count = local.records.reduce(
        (n, row) => n + (row.provider === key ? 1 : 0),
        0,
      );
      return `<div class="entry"><h3>${title}</h3>
      <p class="muted">${key === native ? (source?.enabled ? "Импорт включён в приложении" : "Импорт выключен в приложении") : "Нативный источник недоступен в этой сборке"}
      · записей: ${num(count)}${source?.lastImport ? " · последний импорт " + new Date(source.lastImport).toLocaleString("ru-RU") : ""}</p>
      ${
        key === native
          ? `<div class="row wrap"><button class="btn secondary" data-action="health-open" data-id="${key}">Открыть импорт</button>
      ${source?.enabled ? `<button class="btn plain" data-action="health-disable" data-id="${key}">Отключить импорт</button>` : ""}</div>`
          : ""
      }
      ${count ? `<button class="btn plain" data-action="health-delete" data-id="${key}">Удалить импортированные данные</button>` : ""}</div>`;
    })
    .join("");
  return `<section class="card health-analytics-card"><h2>Данные здоровья</h2>
    <p class="notice">Импорт запускается вручную. Эти измерения остаются в отдельных рядах аналитики. Дневник, цели и калорийность не меняются.</p>
    ${providerCard}
    ${local.records.length ? '<button class="btn secondary" data-action="health-records">Записи и пересечения</button>' : ""}
  </section>`;
}
function selectedHealthTypes(form) {
  return new FormData(form)
    .getAll("types")
    .filter((k) => Object.hasOwn(Health.metrics, k));
}
async function healthImportForm(provider) {
  if (provider !== SytoPlatform.healthProvider()) return;
  const token = ++healthOperation;
  healthPreview = null;
  openSheet(
    "Импорт из " + healthProviderLabel(provider),
    `<form id="healthImport" data-provider="${provider}">
    <p role="status" id="healthStatus">Проверяем доступность источника…</p>
    <div class="grid"><label>С<input type="date" name="from" required value="${shift(today(), -6)}"></label>
    <label>По<input type="date" name="to" required max="${today()}" value="${today()}"></label></div>
    <fieldset><legend>Что импортировать</legend>
      ${Object.entries(Health.metrics)
        .map(
          ([key, [label]]) =>
            `<label class="row"><input type="checkbox" name="types" value="${key}" style="width:auto"> ${label}</label>`,
        )
        .join("")}
    </fieldset>
    <p class="notice">Укажите только нужные показатели. На Android глубина доступной истории зависит от системных разрешений. На iPhone доступ меняется в приложении «Здоровье».</p>
    <div class="row wrap"><button class="btn secondary" type="button" data-action="health-permission" disabled>Запросить доступ</button>
    <button class="btn" type="submit" disabled>Предпросмотр импорта</button>
    <button class="btn plain" type="button" data-action="health-os-settings">Системные настройки</button></div>
    </form>`,
  );
  let status;
  try {
    status = await SytoPlatform.healthStatus();
  } catch {
    status = { available: false };
  }
  const form = $("#healthImport");
  if (token !== healthOperation || !form || !$("#sheet").open) return;
  $("#healthStatus").textContent = healthNativeStatus(status, provider);
  if (!status.available) return;
  form.querySelectorAll("button[disabled]").forEach((b) => {
    b.disabled = false;
  });
  form.querySelectorAll("input[name=types]").forEach((c) => {
    c.disabled = !status.types?.includes(c.value);
    c.checked = status.granted?.includes(c.value) === true;
  });
}
function importHealthPreview(provider, range, response, token) {
  const records = response.records;
  if (!Array.isArray(records)) throw Error("invalid-import");
  const stamp = Date.now(),
    planned = Health.planImport(
      Health.state(S),
      provider,
      records,
      range,
      stamp,
    );
  // Keep the new rows in memory only until an explicit, current confirmation.
  healthPreview = { provider, range, records, token, stamp, revision };
  const n = planned.counts;
  const unavailable = (response.skipped || [])
    .filter((key) => Object.hasOwn(Health.metrics, key))
    .map((key) => Health.metrics[key][0]);
  const imported = records.slice(0, 20).flatMap((raw) => {
    const row = Health.normalize(provider, raw, stamp);
    return row ? [healthRecordMarkup(row)] : [];
  });
  openSheet(
    "Предпросмотр импорта",
    `<div id="healthImportPreview"><p>Новых: ${n.added} · обновлений: ${n.updated} · без изменений: ${n.unchanged}.</p>
    ${n.rejected ? `<p class="notice">Записей за пределами периода или с неподдерживаемыми значениями: ${n.rejected}.</p>` : ""}
    ${n.retainedCorrections ? `<p class="notice">Сохранено ручных исправлений: ${n.retainedCorrections}.</p>` : ""}
    ${unavailable.length ? `<p class="notice">Нет доступа: ${esc(unavailable.join(", "))}.</p>` : ""}
    ${records.length ? `<details><summary>Посмотреть первые ${Math.min(records.length, 20)} записей</summary>${imported.join("")}</details>` : '<p class="empty">Источник не вернул записей за этот период. Проверьте период и разрешения.</p>'}
    ${n.added + n.updated ? '<button class="btn full" data-action="health-commit">Сохранить импорт</button>' : ""}
    <button class="btn plain full" data-action="close">Закрыть</button></div>`,
  );
}
function healthRecordMarkup(row, editable = false) {
  const label = Health.metrics[row.type][0];
  const zone =
    row.zone ||
    (row.offset == null
      ? "UTC, зона неизвестна"
      : "UTC" +
        (row.offset < 0 ? "−" : "+") +
        String(Math.floor(Math.abs(row.offset) / 60)).padStart(2, "0") +
        ":" +
        String(Math.abs(row.offset) % 60).padStart(2, "0"));
  const at = new Date(row.start + (row.offset ?? 0) * 60000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
  return `<div class="entry"><div class="row between"><b>${label} · ${num(Health.valueOf(row), 2)} ${row.unit}</b>
  ${editable ? `<button class="btn plain" data-action="health-edit" data-id="${esc(row.id)}">Исправить</button>` : ""}</div>
  <p class="muted">${at} · ${esc(zone)} · ${healthProviderLabel(row.provider)} · ${esc(row.origin)} · ${methodNames[row.method] || row.method}
  ${row.correction ? " · исправлено вручную" : ""}</p></div>`;
}
function healthRecordsForm() {
  const local = Health.state(S),
    type = healthListType,
    data = Health.daily(local, type);
  const rows = local.records
    .filter((r) => r.type === type)
    .sort((a, b) => b.start - a.start)
    .slice(0, 40);
  openSheet(
    "Записи здоровья",
    `<form id="healthChoice"><label>Показатель<select id="healthListType">${Object.entries(
      Health.metrics,
    )
      .map(
        ([key, [label]]) =>
          `<option value="${key}" ${type === key ? "selected" : ""}>${label}</option>`,
      )
      .join("")}</select></label>
    <label>Источник для графика<select name="source"><option value="">Автоматически, если источник один</option>
       ${data.sources.map((s) => `<option value="${esc(s.key)}" ${local.choices[type] === s.key ? "selected" : ""}>${healthProviderLabel(s.provider)} · ${esc(s.origin)} · ${methodNames[s.method] || s.method}</option>`).join("")}</select></label>
    ${data.sources.length ? '<button class="btn secondary" type="submit">Сохранить источник</button>' : ""}
    <p class="notice">Для графика используется один источник и метод. Дней без выбранного источника: ${data.unresolved}. Дней с пересечением в источнике: ${data.overlapping}. Записей с интервалом через полночь, оставленных только в списке: ${data.crossDay}. Сон относится к дате окончания записи.</p>
    </form>${rows.length ? rows.map((row) => healthRecordMarkup(row, true)).join("") : '<p class="empty">Записей этого типа пока нет.</p>'}`,
  );
}
function healthCorrectionForm(row) {
  const [label, unit, , min, max] = Health.metrics[row.type];
  openSheet(
    "Исправление измерения",
    `<form id="healthCorrection" data-id="${esc(row.id)}">
    <p class="muted">Исходное значение: ${num(row.value, 2)} ${unit}. Пустое поле снимает исправление.</p>
    <label>${label}, ${unit}<input name="value" type="number" inputmode="decimal" min="${min}" max="${max}" step="${row.type === "steps" ? "1" : "any"}" value="${row.correction?.value ?? ""}"></label>
    <button class="btn">Сохранить</button></form>`,
  );
}
$("#sheet").addEventListener("close", () => {
  ++healthOperation;
  healthPreview = null;
});
document.addEventListener("change", (ev) => {
  if (
    ev.target.id === "healthListType" &&
    Object.hasOwn(Health.metrics, ev.target.value)
  ) {
    healthListType = ev.target.value;
    healthRecordsForm();
    $("#healthListType").focus();
  }
});
document.addEventListener("submit", async (ev) => {
  const form = ev.target;
  if (!["healthImport", "healthChoice", "healthCorrection"].includes(form.id))
    return;
  ev.preventDefault();
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  if (form.id === "healthImport") {
    const types = selectedHealthTypes(form),
      provider = form.dataset.provider;
    const start = values.get("from"),
      end = values.get("to");
    const from = new Date(start + "T00:00:00").valueOf(),
      to = new Date(shift(end, 1) + "T00:00:00").valueOf();
    if (
      !types.length ||
      !validDate(start) ||
      !validDate(end) ||
      end < start ||
      end > today() ||
      to - from > 367 * 86400000
    ) {
      notify("Выберите показатели и период до года.");
      return;
    }
    const token = ++healthOperation;
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    $("#healthStatus").textContent = "Читаем записи на устройстве…";
    try {
      const range = { from, to, types };
      const response = await SytoPlatform.healthRead(range);
      if (
        token !== healthOperation ||
        !$("#sheet").open ||
        $("#healthImport") !== form
      )
        return;
      importHealthPreview(provider, range, response, token);
    } catch (error) {
      if (token === healthOperation && $("#healthImport") === form)
        $("#healthStatus").textContent =
          error.code === "health-limit" || error.message === "health-limit"
            ? "Слишком много записей. Выберите более короткий период."
            : error.code === "permissions"
              ? "Разрешения изменились. Проверьте доступ и повторите."
              : "Импорт не завершился. Данные не сохранены.";
    } finally {
      submit.disabled = false;
    }
  } else if (form.id === "healthChoice") {
    const value = values.get("source");
    if (
      await change((s) => {
        const h = Health.writable(s);
        if (value) h.choices[healthListType] = value;
        else delete h.choices[healthListType];
      })
    ) {
      healthRecordsForm();
      notify("Источник сохранён");
    }
  } else if (
    await change((s) => {
      const row = Health.writable(s).records.find(
        (r) => r.id === form.dataset.id,
      );
      if (row)
        row.correction =
          values.get("value") === ""
            ? null
            : { value: Number(values.get("value")), at: Date.now() };
    })
  ) {
    healthRecordsForm();
    notify("Исправление сохранено");
  }
});
document.addEventListener("click", async (ev) => {
  const button = ev.target.closest("[data-action^='health-']");
  if (!button) return;
  const action = button.dataset.action,
    provider = button.dataset.id;
  if (action === "health-open") healthImportForm(provider);
  else if (action === "health-records") healthRecordsForm();
  else if (action === "health-edit") {
    const row = Health.state(S).records.find((r) => r.id === button.dataset.id);
    if (row) healthCorrectionForm(row);
  } else if (action === "health-os-settings") {
    try {
      await SytoPlatform.healthSettings();
    } catch {
      notify("Откройте настройки данных здоровья вручную.");
    }
  } else if (action === "health-permission") {
    const form = $("#healthImport"),
      types = selectedHealthTypes(form);
    if (!types.length) {
      notify("Выберите хотя бы один показатель.");
      return;
    }
    button.disabled = true;
    try {
      const status = await SytoPlatform.healthPermissions(types);
      if (form === $("#healthImport") && $("#sheet").open)
        $("#healthStatus").textContent = healthNativeStatus(
          status,
          form.dataset.provider,
        );
    } catch {
      notify("Запрос доступа не завершён.");
    } finally {
      button.disabled = false;
    }
  } else if (action === "health-commit") {
    const preview = healthPreview;
    if (
      !preview ||
      preview.revision !== revision ||
      preview.token !== healthOperation ||
      !$("#healthImportPreview")
    ) {
      notify("Откройте предпросмотр заново.");
      return;
    }
    // A native read happens only in the preceding user-initiated preview. Confirming writes the shown batch.
    const { records } = Health.planImport(
      Health.state(S),
      preview.provider,
      preview.records,
      preview.range,
      preview.stamp,
    );
    if (
      await change((s) => {
        const h = Health.writable(s);
        h.records = records;
        h.sources[preview.provider] = {
          enabled: true,
          lastImport: preview.stamp,
        };
      })
    ) {
      healthPreview = null;
      done("Данные здоровья сохранены");
    }
  } else if (
    action === "health-disable" &&
    Object.hasOwn(Health.providers, provider)
  ) {
    if (
      await change((s) => {
        Health.writable(s).sources[provider].enabled = false;
      })
    ) {
      render();
      notify(
        "Импорт отключён. Системные разрешения можно отозвать в настройках.",
      );
    }
  } else if (
    action === "health-delete" &&
    Object.hasOwn(Health.providers, provider) &&
    confirm(
      "Удалить импортированные записи этого источника и их исправления? Ручной дневник сохранится.",
    )
  ) {
    if (busy || !db) return;
    busy = true;
    try {
      accept(await Store.eraseHealth(db, revision, provider));
      done("Импортированные данные удалены");
    } catch {
      notify(
        "Записи не удалены. Проверьте, открыт ли дневник в другой вкладке.",
      );
    } finally {
      busy = false;
    }
  }
});
