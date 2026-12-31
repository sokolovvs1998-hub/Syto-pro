let scannedProduct = null,
  stopScan = null;
const scanOperations=new WeakMap();
function scanOperationGate(){
 let generation=0;
 return {begin:()=>++generation,current:token=>token===generation};
}
function scanOperation(form){
 if(!scanOperations.has(form))scanOperations.set(form,scanOperationGate());
 return scanOperations.get(form);
}
function scanIsCurrent(form,token){
 return form.isConnected&&$("#sheet").open&&$("#scanForm")===form&&scanOperation(form).current(token);
}
function resetScanResult(form){
 const token=scanOperation(form).begin();
 scannedProduct=null;form.querySelector("#scanResult").replaceChildren();
 form.querySelector("#scanStatus").textContent="";
 form.querySelector("button[type=submit]").disabled=false;
 return token;
}
function scanCodeChanged(form,code){
 form.elements.code.value=code;
 resetScanResult(form);
 rememberScanDraft();
}
const barcodeLookup = SytoScan.cachedLookup({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
function stopLiveScan() {
  stopScan?.();
  stopScan = null;
}
$("#sheet").addEventListener("close",()=>{if(!$("#sheet").open)stopLiveScan();});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopLiveScan();
});

function openScanner(code = "") {
  scannedProduct = null;
  openSheet(
    "Сканер продуктов",
    `<form id="scanForm" class="scan-studio">
    <div class="scan-studio-hero"><div class="scan-studio-mark" aria-hidden="true">▥</div><div><h3>Код на упаковке</h3><p>Штрихкод EAN / UPC или квадратный код маркировки Data Matrix.</p></div></div>
    <button class="btn full" type="button" data-action="scan-live">Включить камеру</button>
    <div class="scan-studio-tools">
    <label class="btn secondary scan-file">Снять фото<input id="scanCapture" type="file" accept="image/*" capture="environment"></label>
    <label class="btn secondary scan-file">Из галереи<input id="scanPhoto" type="file" accept="image/*"></label>
    </div>
    <div class="family-scan-frame"><video id="scanVideo" playsinline muted hidden aria-label="Камера для штрихкода"></video><div class="family-scan-guide" aria-hidden="true"><i></i></div></div>
    <label>Штрихкод<input name="code" inputmode="numeric" pattern="[0-9]{8,14}" minlength="8" maxlength="14" required autocomplete="off" value="${esc(code)}"></label>
    <p class="muted scan-privacy">Сначала ищем на устройстве, затем в Open Food Facts. В сеть передаётся только GTIN; фото и серийный номер остаются на устройстве.</p>
    <button class="btn full" type="submit">Найти продукт</button>
    <p id="scanStatus" role="status" aria-live="polite"></p><div id="scanResult"></div>
    <div class="scan-studio-fallback"><h3>Нет кода или продукта?</h3><div class="scan-studio-tools"><button class="btn secondary" type="button" data-action="ocr-open">Фото БЖУ</button><button class="btn plain" type="button" data-action="scan-manual">Ввести вручную</button></div></div>
    ${returnToMeal ? '<button class="btn plain full" type="button" data-action="back-to-meal">Вернуться к приёму пищи</button>' : ""}
    </form>`,
  );
}
async function liveScan(button) {
  if (stopScan) {
    stopLiveScan();
    return;
  }
  const form = $("#scanForm"),
    video = $("#scanVideo"),
    status = $("#scanStatus");
  const token=resetScanResult(form);
  let active = true,
    closeStream,
    timer;
  const stop = () => {
    active = false;
    clearTimeout(timer);
    closeStream?.();
    video.hidden = true;
    button.textContent = "Включить камеру";
  };
  stopScan = stop;
  status.textContent = "Запрашиваем камеру…";
  button.textContent = "Остановить камеру";
  try {
    video.hidden = false;
    closeStream = await SytoPlatform.openCamera(video,()=>active&&scanIsCurrent(form,token));
    if (!active || !scanIsCurrent(form,token)) {
      closeStream();
      return;
    }
    status.textContent = "Наведите камеру на штрихкод или квадратный код маркировки.";
    const frame = SytoScan.cameraDecoder(video);
    const next = async () => {
      if (!active) return;
      try {
        const code = await frame();
        if (!active || !scanIsCurrent(form,token)) return;
        if (code) {
          stopLiveScan();
          scanCodeChanged(form,code);
          form.requestSubmit();
          return;
        }
        timer = setTimeout(next, 220);
      } catch {
        if(!active||!scanIsCurrent(form,token))return;
        stopLiveScan();
        status.textContent =
          "Код не прочитан. Попробуйте фото или ручной ввод.";
      }
    };
    await next();
  } catch (error) {
    if (!active||!scanIsCurrent(form,token)) return;
    stopLiveScan();
    status.textContent =
      error.name === "NotAllowedError"
        ? "Доступ к камере закрыт. Можно выбрать фото или ввести код."
        : "Камера недоступна. Можно выбрать фото или ввести код.";
  }
}
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.action === "scan-live") await liveScan(button);
  if (button.dataset.action === "scan-direct") {
    foodPicker(mealGuess());
    saveMealDraft();
    openScanner();
  }
  if (button.dataset.action === "scan-food") {
    saveMealDraft();
    openScanner();
  }
  if (
    button.dataset.action === "scan-manual" ||
    button.dataset.action === "scan-edit"
  ) {
    const code = $("#scanForm").elements.code.value.trim();
    const current =
      button.dataset.action === "scan-edit" ? scannedProduct : null;
    const existing = current && S.custom.find((x) => x.id === current.id);
    stopLiveScan();
    productForm(existing || current, SytoScan.canonical(code) || undefined);
  }
  if (button.dataset.action === "scan-save" && scannedProduct) {
    button.disabled = true;
    const product = scannedProduct;
    if (
      !S.custom.some((x) => x.id === product.id) &&
      !(await change((s) => s.custom.push(product)))
    ) {
      button.disabled = false;
      return;
    }
    scannedProduct = null;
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
  stopLiveScan();
  const code = form.elements.code.value.trim();
  const status = form.querySelector("#scanStatus"),
    result = form.querySelector("#scanResult");
  const token=resetScanResult(form);
  if (!SytoScan.validBarcode(code)) {
    status.textContent = "Проверьте цифры штрихкода.";
    return;
  }
  submit.disabled = true;
  status.textContent = "Ищем продукт…";
  try {
    let local = S.custom.find((x) => SytoScan.equivalent(x.barcode, code));
    if(!local){try{await SytoBrands.load();local=SytoBrands.lookup(code);}catch{}}
    if(!local && globalThis.SytoRegional){try{local=await SytoRegional.lookup(code);}catch{}}
    if (!local) {
      try {
        local = await SytoBrands.lookupUsda(code);
      } catch {}
    }
    if(!scanIsCurrent(form,token)||form.elements.code.value.trim()!==code)return;
    const found = await barcodeLookup(code, local, navigator.onLine);
    if (!scanIsCurrent(form,token) || form.elements.code.value.trim() !== code) return;
    if (!nutrient(found.product) || !SytoScan.readableName(found.product.name)) throw new Error("incomplete");
    if (found.product.barcode && !SytoScan.equivalent(found.product.barcode,code)) throw new Error("identity");
    const product = found.product;
    scannedProduct = product;
    status.textContent =
      found.source === "local"
        ? (product.source==="Open Food Facts · ODbL"?"Найден в офлайн-библиотеке Open Food Facts · ODbL. Сверьте упаковку.":product.source===SytoBrands.usdaSource?"Найден в офлайн-библиотеке USDA Branded. Сверьте упаковку.":"Найден в вашем каталоге")
        : found.source === "cache"
          ? "Сохранённый результат Open Food Facts · ODbL"
          : "Open Food Facts · ODbL. Сверьте данные с упаковкой.";
    result.innerHTML = `<article class="card scan-studio-result"><small>На 100 ${product.unit === "ml" ? "мл" : "г"}</small><h3>${esc(product.name)}</h3><div class="scan-studio-nutrients">${[["ккал","k"],["Белки","p"],["Жиры","f"],["Углеводы","c"]].map(([label,key])=>`<div><strong>${Number.isFinite(product[key])?fmt(product[key],1):"—"}</strong><small>${label}</small></div>`).join("")}</div>
      ${["k","p","f","c"].some(key=>!Number.isFinite(product[key]))?'<p class="notice">Часть значений отсутствует. Сверьте упаковку.</p>':""}
      <button class="btn secondary full" type="button" data-action="scan-save">${!returnToMeal ? "Сохранить в каталог" : scannedMealIndex(returnToMeal.items,product)>=0 ? "Изменить выбранную порцию" : "Добавить к приёму пищи"}</button>
      <button class="btn plain full" type="button" data-action="scan-edit">Исправить карточку</button></article>`;
  } catch (error) {
    if(!scanIsCurrent(form,token))return;
    if(error.message==="offline" && !navigator.onLine){
      status.textContent="В каталоге устройства этот код не найден.";
      result.innerHTML='<div class="scan-studio-fallback"><button class="btn secondary full" type="button" data-action="scan-online">Найти в Open Food Facts</button><small>В интернет уйдёт только GTIN продукта.</small></div>';
      return;
    }
    status.textContent =
      {
        identity:"Ответ содержит другой штрихкод. Продукт не добавлен.",
        missing: "В базе нет этого штрихкода. Можно занести этикетку вручную.",
        incomplete:
          "В базе не хватает данных. Сверьте или внесите этикетку вручную.",
        offline: "Нет интернета. Штрихкод можно связать с продуктом вручную.",
      }[error.message] ||
      "Сервис поиска недоступен. Можно занести этикетку вручную.";
  } finally {
    if(scanIsCurrent(form,token))submit.disabled = false;
  }
});
document.addEventListener("input",event=>{
 const field=event.target;
 if(field.form?.id!=="scanForm"||field.name!=="code")return;
 stopLiveScan();resetScanResult(field.form);
});
document.addEventListener("change", async (event) => {
  if (!["scanPhoto", "scanCapture"].includes(event.target.id)) return;
  const form = event.target.form,
    status = form.querySelector("#scanStatus");
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  stopLiveScan();
  const token=resetScanResult(form);
  if (file.size > 20_000_000) {
    status.textContent = "Выберите фото размером до 20 МБ.";
    return;
  }
  form.querySelector("button[type=submit]").disabled=true;
  status.textContent = "Читаем штрихкод на фото…";
  try {
    const code = await SytoScan.decodeImage(file);
    if (scanIsCurrent(form,token)) {
      scanCodeChanged(form,code);
      status.textContent = "Код считан. Нажмите «Найти продукт».";
    }
  } catch {
    if(scanIsCurrent(form,token))status.textContent =
      "Штрихкод не прочитан. Сделайте фото ближе или введите цифры вручную.";
  } finally {
    if(scanIsCurrent(form,token))form.querySelector("button[type=submit]").disabled=false;
  }
});
