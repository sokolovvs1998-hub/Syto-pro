let ocrFile = null,
  ocrTurns = 0,
  ocrRequest = null;
let ocrPreviewGeneration=0;
function ocrWorkCurrent(request,current,open){
 return open&&request===current&&!request.signal.aborted;
}
function ocrFormOpen(form){
 return form.isConnected&&$("#sheet").open&&$("#ocrForm")===form;
}
function cancelOCR(form){
 ocrRequest?.abort();ocrRequest=null;
 if(form&&ocrFormOpen(form))form.querySelector('[data-action="ocr-run"]').disabled=!ocrFile||form.querySelector("#ocrPreview").hidden;
}
function resetOCR() {
  ocrFile = null;
  ocrTurns = 0;
  cancelOCR();
  ocrPreviewGeneration++;
}
$("#sheet").addEventListener("close",()=>{if(!$("#sheet").open)resetOCR();});

function openLabelOCR(barcode = "", text = "", savedBasis = "") {
  resetOCR();
  openSheet(
    "Распознать этикетку",
    `<form id="ocrForm" class="scan-studio">
    <input type="hidden" name="barcode" value="${esc(barcode)}">
    <div class="row wrap scan-actions">
    <label class="btn secondary scan-file">Сфотографировать этикетку<input type="file" id="ocrCapture" accept="image/*" capture="environment"></label>
    <label class="btn secondary scan-file">Из галереи<input type="file" id="ocrGallery" accept="image/*"></label>
    </div>
    <img id="ocrPreview" hidden alt="Фото этикетки">
    <div class="row wrap"><button type="button" class="btn plain" data-action="ocr-rotate" disabled>Повернуть фото</button>
    <label>Язык<select name="language"><option value="both">Русский и английский</option><option value="rus">Русский</option><option value="eng">Английский</option></select></label></div>
    <label class="check"><input type="checkbox" name="contrast">Усилить контраст</label>
    <button class="btn secondary full" type="button" data-action="ocr-run" disabled>Распознать текст</button>
    <p id="ocrStatus" class="muted" role="status">Фото обрабатывается на устройстве.</p>
    <section id="ocrFields" class="scan-studio-result" aria-live="polite"><h3>Пищевая ценность</h3><p class="muted">Сфотографируйте таблицу БЖУ крупно, без бликов.</p></section>
    <details class="scan-raw-details"><summary>Текст распознавания / ручная правка</summary><label>Текст с этикетки<textarea rows="6" name="text" maxlength="16000" placeholder="Например: На 100 г, Белки 8 г, Жиры 3 г…">${esc(text)}</textarea></label></details>
    <label>Данные на этикетке<select name="basis">
    ${[
      ["", "Определить по этикетке"],
      ["g", "На 100 г"],
      ["ml", "На 100 мл"],
      ["serving", "На порцию"],
    ]
      .map(
        ([value, label]) =>
          `<option value="${value}" ${value === savedBasis ? "selected" : ""}>${label}</option>`,
      )
      .join("")}</select></label>
    <button class="btn full" type="submit">Проверить поля</button>
    <button class="btn plain full" type="button" data-action="scan-from-ocr">К штрихкоду</button>
    </form>`,
  );
  renderOCRFields($("#ocrForm"));
}
function renderOCRFields(form){
  const parsed=SytoLabel.parse(form.elements.text.value,{basis:form.elements.basis.value});
  const known=["k","p","f","c"].filter(k=>Number.isFinite(parsed.fields[k]));
  form.querySelector("#ocrFields").innerHTML='<h3>Пищевая ценность '+(parsed.unit?"на 100 "+(parsed.unit==="ml"?"мл":"г"):"")+'</h3><div class="scan-studio-nutrients">'+[["ккал","k"],["Белки","p"],["Жиры","f"],["Углеводы","c"]].map(([label,k])=>'<div><strong>'+(known.includes(k)?fmt(parsed.fields[k],1):"—")+'</strong><small>'+label+'</small></div>').join("")+'</div><p class="muted">'+(known.length===4?"Проверьте все значения с упаковкой.":known.length?"Не все поля прочитаны. Остальные можно заполнить в карточке.":form.elements.text.value?"Точные значения не найдены. Уточните единицы или заполните карточку вручную.":"Сфотографируйте таблицу БЖУ крупно, без бликов.")+'</p>';
  if(parsed.unclear.length)form.querySelector("#ocrFields").insertAdjacentHTML("beforeend",'<p class="notice">Есть неоднозначные значения — они оставлены пустыми.</p>');
  return parsed;
}
async function ocrPreview(form) {
  const image = form.querySelector("#ocrPreview");
  const file = ocrFile,
    turns = ocrTurns, generation=++ocrPreviewGeneration;
  cancelOCR(form);
  image.hidden=true;
  image.removeAttribute("src");
  form.querySelector('[data-action="ocr-run"]').disabled=true;
  form.querySelector('[data-action="ocr-rotate"]').disabled=true;
  form.querySelector("#ocrStatus").textContent="Подготавливаем фото…";
  try {
    const preview = await SytoImages.canvasFrom(file, {
      max: 640,
      quarterTurns: turns,
      contrast: form.elements.contrast.checked,
    });
    if (!ocrFormOpen(form) || generation!==ocrPreviewGeneration || file !== ocrFile || turns !== ocrTurns) return;
    image.src = preview.toDataURL("image/jpeg", 0.7);
    image.hidden = false;
    form.querySelector('[data-action="ocr-run"]').disabled = false;
    form.querySelector('[data-action="ocr-rotate"]').disabled = false;
    form.querySelector("#ocrStatus").textContent =
      "Фото готово к распознаванию.";
  } catch (error) {
    if (!ocrFormOpen(form)||generation!==ocrPreviewGeneration) return;
    image.hidden = true;
    form.querySelector('[data-action="ocr-run"]').disabled = true;
    form.querySelector('[data-action="ocr-rotate"]').disabled = true;
    form.querySelector("#ocrStatus").textContent =
      error.message === "size"
        ? "Выберите изображение до 20 МБ."
        : "Не удалось открыть фото. Выберите другое изображение.";
  }
}
document.addEventListener("change", async (event) => {
  const field = event.target;
  const form = field.form;
  if (!form || form.id !== "ocrForm") return;
  if (["ocrCapture", "ocrGallery"].includes(field.id) && field.files[0]) {
    ocrFile = field.files[0];
    ocrTurns = 0;
    field.value = "";
    await ocrPreview(form);
  }
  if (field.name === "contrast" && ocrFile) await ocrPreview(form);
  if (field.name === "basis")renderOCRFields(form);
  if(field.name==="language"&&ocrRequest){cancelOCR(form);form.querySelector("#ocrStatus").textContent="Язык изменён. Запустите распознавание снова.";}
});
document.addEventListener("input",event=>{
 const field=event.target,form=field.form;
 if(form?.id!=="ocrForm"||field.name!=="text")return;
 if(ocrRequest){cancelOCR(form);form.querySelector("#ocrStatus").textContent="Распознавание остановлено. Ваш текст сохранён в черновике.";}
 renderOCRFields(form);
});
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "ocr-open") {
    const code = $("#scanForm")?.elements.code.value || "";
    if ($("#batchForm")) saveMealDraft();
    else if (!$("#scanForm")) returnToMeal = null;
    openLabelOCR(code);
  }
  if (action === "scan-from-ocr") {
    const code = $("#ocrForm").elements.barcode.value;
    resetOCR();
    openScanner(code);
  }
  if (action === "ocr-rotate") {
    ocrTurns = (ocrTurns + 1) % 4;
    await ocrPreview(button.form);
  }
  if (action !== "ocr-run" || !ocrFile || ocrRequest || button.disabled) return;
  const form = button.form,
    status = form.querySelector("#ocrStatus");
  button.disabled = true;
  const request = new AbortController();
  ocrRequest = request;
  const started = performance.now();
  status.textContent = "Распознаём текст на устройстве…";
  try {
    const result = await SytoOCR.recognize(ocrFile, {
      turns: ocrTurns,
      contrast: form.elements.contrast.checked,
      language: form.elements.language.value,
      signal: request.signal,
      progress: (message) => {
        if (message.status === "recognizing text" && ocrWorkCurrent(request,ocrRequest,ocrFormOpen(form)))
          status.textContent =
            "Распознаём текст · " + Math.round(message.progress * 100) + "%";
      },
    });
    if (!ocrWorkCurrent(request,ocrRequest,ocrFormOpen(form))) return;
    form.elements.text.value = result.text.slice(0, 16000);
    const parsed=renderOCRFields(form);
    const count=["k","p","f","c"].filter(k=>Number.isFinite(parsed.fields[k])).length;
    status.textContent = count===0
      ? "Не удалось уверенно прочитать БЖУ. Снимите таблицу крупнее или заполните вручную."
      : result.confidence<55 ? "Низкая уверенность распознавания. Обязательно сверьте числа с упаковкой."
      : "Текст получен. Проверьте распознанные поля и единицы.";
    form.dataset.ocrLowConfidence=String(!Number.isFinite(result.confidence)||result.confidence<55);
    form.dataset.elapsedMs = String(Math.round(performance.now() - started));
    rememberScanDraft();
  } catch {
    if (ocrWorkCurrent(request,ocrRequest,ocrFormOpen(form)))
      status.textContent =
        "Распознавание не удалось. Попробуйте другое фото или заполните карточку вручную.";
  } finally {
    if (ocrRequest === request) {ocrRequest = null;if(ocrFormOpen(form))button.disabled=false;}
  }
});
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (form.id !== "ocrForm") return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  const parsed = SytoLabel.parse(values.text, { basis: values.basis });
  if (!parsed.unit && Object.keys(parsed.raw).length) {
    form.querySelector("#ocrStatus").textContent =
      parsed.basis === "serving"
        ? "Укажите массу или объём порции в тексте, например «Размер порции: 50 г»."
        : "Уточните, к какой массе или объёму относятся числа. Для двух колонок оставьте в тексте значения только одной.";
    return;
  }
  const code = SytoScan.canonical(values.barcode) || undefined;
  const old =
    code && S.custom.find((x) => SytoScan.equivalent(x.barcode, code));
  const pack = parsed.pack,
    serving = parsed.serving;
  const portions = [
    ...(pack?.unit === parsed.unit && pack?.amount >= 1 && pack.amount <= 5000
      ? [
          {
            id: "pack",
            label: "Упаковка",
            factor: pack.amount,
            origin: "Этикетка",
          },
        ]
      : []),
    ...(serving?.unit === parsed.unit &&
    serving?.amount >= 1 &&
    serving.amount <= 5000
      ? [
          {
            id: "serving",
            label: "Порция",
            factor: serving.amount,
            origin: "Этикетка",
          },
        ]
      : []),
  ];
  const payload = {
    id: old?.id,
    // The first OCR line is often a fragment of ingredients or a corrupted heading.
    name: old?.name || (form.dataset.ocrLowConfidence==="true" ? "" : SytoScan.readableName(parsed.name)) || "",
    unit: parsed.unit || old?.unit || "g",
    category23: old?.category23,
    portions,
    barcode: code,
    ...Object.fromEntries(
      C.keys.map((key) => [key, parsed.fields[key] ?? null]),
    ),
    extras: Object.fromEntries(
      Object.entries(parsed.fields).filter(([key]) =>
        Object.hasOwn(Food.fields, key),
      ),
    ),
  };
  resetOCR();
  productForm(payload, code, true);
  rememberScanDraft();
});
