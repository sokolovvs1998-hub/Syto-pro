let scannedProduct = null;

function openScanner() {
  scannedProduct = null;
  openSheet(
    "Штрихкод продукта",
    `<form id="scanForm">
    <label>Штрихкод<input name="code" inputmode="numeric" pattern="[0-9]{8,14}" minlength="8" maxlength="14" required autocomplete="off"></label>
    <label>Фото штрихкода<input id="scanPhoto" type="file" accept="image/*" capture="environment"></label>
    <p class="muted">Фото проверяется на устройстве. При поиске в Open Food Facts отправляется только штрихкод.</p>
    <button class="btn full" type="submit">Найти продукт</button>
    <button class="btn plain full" type="button" data-action="scan-manual">Ввести данные с этикетки</button>
    <p id="scanStatus" role="status"></p><div id="scanResult"></div>
    ${returnToMeal ? '<button class="btn plain full" type="button" data-action="back-to-meal">Вернуться к приёму пищи</button>' : ""}
    </form>`,
  );
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.action === "scan-food") {
    saveMealDraft();
    openScanner();
  }
  if (button.dataset.action === "scan-manual") {
    const code = $("#scanForm").elements.code.value.trim();
    productForm(undefined, SytoScan.validBarcode(code) ? code : undefined);
  }
  if (button.dataset.action === "scan-save" && scannedProduct) {
    const product = scannedProduct;
    if (
      !S.custom.some((x) => x.id === product.id) &&
      !(await change((s) => s.custom.push(product)))
    )
      return;
    if (returnToMeal) restoreMealDraft(product);
    else done("Продукт сохранён");
  }
});

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id !== "scanForm") return;
  event.preventDefault();
  const submit = form.querySelector("button[type=submit]");
  if (submit.disabled) return;
  const code = form.elements.code.value.trim();
  const status = form.querySelector("#scanStatus");
  const result = form.querySelector("#scanResult");
  result.replaceChildren();
  scannedProduct = null;
  if (!SytoScan.validBarcode(code)) {
    status.textContent = "Проверьте цифры штрихкода.";
    return;
  }
  submit.disabled = true;
  status.textContent = "Ищем продукт…";
  try {
    const local = S.custom.find((x) => x.barcode === code);
    const product = local || (await SytoScan.lookup(code));
    if (!form.isConnected || form.elements.code.value.trim() !== code) return;
    scannedProduct = product;
    status.textContent = local
      ? "Найден в вашем каталоге"
      : "Open Food Facts · ODbL. Сверьте данные с упаковкой.";
    result.innerHTML = `<article class="card"><h3>${esc(product.name)}</h3><p>${fmt(product.k, 1)} ккал / 100 ${product.unit === "ml" ? "мл" : "г"} · Б ${fmt(product.p, 1)} · Ж ${fmt(product.f, 1)} · У ${fmt(product.c, 1)}</p>
      <button class="btn secondary full" type="button" data-action="scan-save">${returnToMeal ? "Добавить к приёму пищи" : "Сохранить в каталог"}</button></article>`;
  } catch (error) {
    status.textContent =
      error.message === "missing"
        ? "В базе нет этого штрихкода. Можно занести этикетку вручную."
        : error.message === "incomplete"
          ? "В базе не хватает данных. Сверьте или внесите этикетку вручную."
          : "Сервис поиска недоступен. Можно занести этикетку вручную.";
  } finally {
    submit.disabled = false;
  }
});

document.addEventListener("change", async (event) => {
  if (event.target.id !== "scanPhoto") return;
  const form = event.target.form;
  const status = form.querySelector("#scanStatus");
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 20_000_000) {
    status.textContent = "Выберите фото размером до 20 МБ.";
    return;
  }
  status.textContent = "Читаем штрихкод на фото…";
  try {
    const code = await SytoScan.decodeImage(file);
    if (form.isConnected) form.elements.code.value = code;
    status.textContent = "Код считан. Нажмите «Найти продукт».";
  } catch {
    status.textContent =
      "Штрихкод не прочитан. Сделайте фото ближе или введите цифры вручную.";
  }
});
