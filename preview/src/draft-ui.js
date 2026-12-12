"use strict";
const scanDraftKey = "syto-food-draft-v1";
let draftWarned = false;
const draftForms = [
  "batchForm",
  "scanForm",
  "ocrForm",
  "productForm",
  "recipeForm",
];

// A corrupt or older session copy must not hide a recoverable persistent draft.
function selectScanDraft(rawCopies,now=Date.now()){
 const candidates=[];
 for(const raw of rawCopies){
   try{
     const d=JSON.parse(raw);
     if(!d||d.version!==1||!draftForms.includes(d.mode)||!d.fields||typeof d.fields!=="object"||Array.isArray(d.fields)||!Number.isFinite(d.saved)||d.saved<=0||now-d.saved>=7*86400000)continue;
     if(d.mode==="batchForm"&&(!d.meal||!Array.isArray(d.meal.items)))continue;
     if(d.mode==="recipeForm"&&(!d.recipe||!Array.isArray(d.recipe.items)))continue;
     candidates.push(d);
   }catch{}
 }
 return candidates.sort((a,b)=>b.saved-a.saved)[0]??null;
}
function loadScanDraft() {
 const copies=[];
 try{copies.push(sessionStorage.getItem(scanDraftKey));}catch{}
 try{copies.push(localStorage.getItem(scanDraftKey));}catch{}
 return selectScanDraft(copies);
}
function clearScanDraft() {
  try {
    sessionStorage.removeItem(scanDraftKey);
  } catch {}
  try {
    localStorage.removeItem(scanDraftKey);
  } catch {}
}
function rememberScanDraft() {
  const form = $("#sheet[open] form");
  const mode = form?.id;
  if (!draftForms.includes(mode)) return true;
  if(mode==="batchForm"&&!cart.length&&!editedMeal&&!cartPlan?.slot){
    const previous=loadScanDraft();
    if(previous?.mode==="batchForm"&&previous.meal?.day===cartDay&&previous.meal?.meal===form.elements.meal.value&&!previous.meal?.editing&&!previous.meal?.plan?.slot)clearScanDraft();
    return true;
  }
  const fields = Object.fromEntries(
    [...new FormData(form)]
      .filter(
        ([name, value]) => typeof value === "string" && name !== "verifiedOCR",
      )
      .map(([name, value]) => [name, value.slice(0, 16000)]),
  );
  if(mode==="ocrForm")fields.contrast=form.elements.contrast.checked?"on":"";
  const draft = {
    version: 1,
    saved: Date.now(),
    mode,
    fields,
    revision,
    meal:
      mode === "batchForm"
        ? {
            meal: form.elements.meal.value,
            items: structuredClone(cart),
            editing: editedMeal,
            ids: [...editedProducts],
            day: cartDay,
            plan: cartPlan,
            search: mealSearchContext(),
          }
        : returnToMeal,
    ocr: form.dataset.ocr === "1",
    recipe: mode === "recipeForm" ? { id: recipeId, items: recipeDraft } : null,
  };
  const raw = JSON.stringify(draft);
  // Avoid storing file bytes or data URLs in draft storage.
  if (raw.length > 400_000) {
    notify("Черновик слишком большой. Сохраните запись или уменьшите количество позиций.");
    return false;
  }
  let stored = false;
  try {
    localStorage.setItem(scanDraftKey, raw);
    stored = true;
  } catch {}
  try {
    sessionStorage.setItem(scanDraftKey, raw);
    stored = true;
  } catch {}
  if (!stored && !draftWarned) {
    notify("Браузер не смог сохранить черновик. Оставьте форму открытой.");
    draftWarned = true;
  }
  return stored;
}
function resumeDraftPanel() {
  return '<div id="foodDraftResume">'+(loadScanDraft()
    ? '<button class="btn secondary" data-action="resume-food-draft">Продолжить черновик</button>'
    : "")+'</div>';
}
function refreshDraftResume(){
 const el=document.getElementById("foodDraftResume");
 if(el)el.innerHTML=loadScanDraft()?'<button class="btn secondary" data-action="resume-food-draft">Продолжить черновик</button>':"";
}
function restoreSavedForm(form, fields) {
  for (const [name, value] of Object.entries(fields || {})) {
    const input = form.elements.namedItem(name);
    if (
      input instanceof HTMLInputElement ||
      input instanceof HTMLTextAreaElement ||
      input instanceof HTMLSelectElement
    ) {
      if(input.type==="checkbox"&&form.id==="ocrForm"&&name==="contrast")input.checked=value==="on";
      else if (!["file", "checkbox", "hidden"].includes(input.type))
        input.value = value;
    }
  }
}
function resumeScanDraft() {
  const draft = loadScanDraft();
  if (!draft) return;
  if(draft.meal?.plan){
    const p=draft.meal.plan;
    const existing=planState().slots.find(s=>s.id===Plan.slotId(p.date,p.meal));
    if(!Plan.sameSlot(p.slot,existing)){
      notify("План изменился после сохранения черновика. Откройте актуальный приём пищи.");
      return;
    }
  }
  const sourceEdit =
    draft.fields?.recordId ||
    draft.meal?.editing ||
    draft.meal?.plan?.slot ||
    draft.recipe?.id;
  if (sourceEdit && draft.revision !== revision) {
    notify(
      "Дневник изменился после сохранения черновика. Откройте запись заново.",
    );
    return;
  }
  returnToMeal = draft.meal || null;
  if (draft.mode === "batchForm" && returnToMeal) restoreMealDraft();
  if (draft.mode === "scanForm") openScanner(draft.fields.code);
  if (draft.mode === "ocrForm")
    openLabelOCR(draft.fields.barcode, draft.fields.text, draft.fields.basis);
  if (draft.mode === "productForm") {
    const product = S.custom.find((x) => x.id === draft.fields.recordId);
    productForm(product, draft.fields.barcode, draft.ocr);
  }
  if (draft.mode === "recipeForm") {
    recipeForm(S.recipes?.find((x) => x.id === draft.recipe.id));
    recipeDraft = draft.recipe.items;
    drawRecipe();
  }
  const form = $("#" + draft.mode);
  if (!form) return;
  restoreSavedForm(form, draft.fields);
  if (form.id === "recipeForm") recipeTotals();
}
document.addEventListener("input", rememberScanDraft);
document.addEventListener("change", rememberScanDraft);
document.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "resume-food-draft") {
    resumeScanDraft();
    return;
  }
  if (
    [
      "cartadd",
      "cartdel",
      "repeat-meal",
      "copy-meal",
      "recipe-add",
      "recipe-remove",
      "scan-food",
      "ocr-open",
      "label-food",
      "scan-edit",
      "scan-manual",
    ].includes(action)
  )
    rememberScanDraft();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) rememberScanDraft();
});
window.addEventListener("pagehide", rememberScanDraft);
