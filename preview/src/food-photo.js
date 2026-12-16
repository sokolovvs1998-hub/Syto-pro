"use strict";

// Future providers may return candidate product IDs and confidence only.
// The user must confirm composition and quantity in the regular meal editor.
const foodPhotoProviders = new Map();
function registerFoodPhotoProvider(provider) {
  if (
    typeof provider?.id !== "string" ||
    typeof provider.identify !== "function"
  )
    throw new Error("provider");
  foodPhotoProviders.set(provider.id, provider);
}
function validFoodPhotos(entries) {
  return (
    entries === undefined ||
    (Array.isArray(entries) &&
      entries.length <= 100 &&
      entries.every(
        (x) =>
          x &&
          validDate(x.date) &&
          MEALS.includes(x.meal) &&
          typeof x.image === "string" &&
          x.image.length <= 450000 &&
          /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(x.image),
      ) &&
      new Set(entries.map((x) => x.date + "|" + x.meal)).size ===
        entries.length)
  );
}
function mealPhotoButton(date, meal) {
  const photo = S.foodPhotos?.find((x) => x.date === date && x.meal === meal);
  return `<button class="btn plain" type="button" data-action="food-photo" data-date="${date}" data-meal="${meal}">${photo ? "Фото" : "Фото блюда"}</button>`;
}
let pendingFoodImage = null;
let foodPhotoRequest = 0;
function openFoodPhoto(date, meal, inCart = false) {
  foodPhotoRequest++;
  pendingFoodImage = null;
  if (inCart) saveMealDraft();
  const previous = S.foodPhotos?.find(
    (x) => x.date === date && x.meal === meal,
  );
  openSheet(
    "Фото блюда",
    `<form id="foodPhotoForm" data-date="${date}" data-meal="${meal}">
    <p class="muted">${dateLabel(date)} · ${meal}. Состав и количество укажите в конструкторе.</p>
    <div class="row wrap scan-actions">
    <label class="btn secondary scan-file">Сфотографировать блюдо<input name="camera" type="file" accept="image/*" capture="environment"></label>
    <label class="btn secondary scan-file">Из галереи<input name="gallery" type="file" accept="image/*"></label>
    </div>
    <img id="foodPhotoPreview" alt="Фото блюда" ${previous ? `src="${previous.image}"` : "hidden"}>
    <p id="foodPhotoStatus" class="muted" role="status">Фото сохраняется только по вашему выбору и входит в резервную копию.</p>
    <button class="btn secondary full" type="submit" disabled>Сохранить фото на устройстве</button>
    ${previous ? '<button class="btn plain full" type="button" data-action="delete-food-photo">Удалить фото</button>' : ""}
    <button class="btn full" type="button" data-action="food-photo-compose">${returnToMeal ? "Вернуться к приёму пищи" : "Открыть конструктор"}</button>
    </form>`,
  );
}
document.addEventListener("change", async (event) => {
  const field = event.target,
    form = field.form;
  if (form?.id !== "foodPhotoForm" || field.type !== "file" || !field.files[0])
    return;
  const request = ++foodPhotoRequest;
  pendingFoodImage = null;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  const status = form.querySelector("#foodPhotoStatus");
  try {
    const canvas = await SytoImages.canvasFrom(field.files[0], { max: 1000 });
    const image = canvas.toDataURL("image/jpeg", 0.65);
    if (!form.isConnected || request !== foodPhotoRequest) return;
    if (image.length > 450000) throw new Error("size");
    pendingFoodImage = image;
    const preview = form.querySelector("img");
    preview.hidden = false;
    preview.src = image;
    submit.disabled = false;
  } catch {
    if (form.isConnected && request === foodPhotoRequest)
      status.textContent =
        "Не удалось открыть фото. Выберите другое изображение.";
  }
});
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id !== "foodPhotoForm") return;
  event.preventDefault();
  if (!pendingFoodImage) return;
  const { date, meal } = form.dataset,
    image = pendingFoodImage,
    request = foodPhotoRequest;
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  for(const input of form.querySelectorAll('input[type="file"]'))input.disabled=true;
  if (
    await change((state) => {
      state.foodPhotos = (state.foodPhotos || []).filter(
        (x) => x.date !== date || x.meal !== meal,
      );
      state.foodPhotos.push({ date, meal, image });
    })
  ) {
    if(request===foodPhotoRequest){foodPhotoRequest++;pendingFoodImage=null;}
    render();
    notify("Фото сохранено на устройстве");
  }
  if(form.isConnected){
    for(const input of form.querySelectorAll('input[type="file"]'))input.disabled=false;
    submit.disabled=!pendingFoodImage;
  }
});
document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { action, date, meal } = button.dataset;
  if (action === "food-photo") {
    returnToMeal = null;
    openFoodPhoto(date, meal);
  }
  if (action === "food-photo-cart")
    openFoodPhoto(cartDay, $("#batchForm").elements.meal.value, true);
  if (action === "food-photo-compose") {
    if (returnToMeal) restoreMealDraft();
    else foodPicker(button.form.dataset.meal);
  }
  if (action === "delete-food-photo") {
    foodPhotoRequest++;
    pendingFoodImage = null;
    const { date, meal } = button.form.dataset;
    if (
      await change((state) => {
        state.foodPhotos = (state.foodPhotos || []).filter(
          (x) => x.date !== date || x.meal !== meal,
        );
      })
    ) {
      render();
      openFoodPhoto(date, meal);
    }
  }
});
