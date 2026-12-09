let profileDraft;

function profileStep(step) {
  if (step === 1) profileDraft = { ...S.person, name: S.profile.name };
  const p = profileDraft;
  const options = (values, current) =>
    '<option value="">Выберите</option>' +
    Object.entries(values)
      .map(
        ([value, label]) =>
          `<option value="${value}" ${value === current ? "selected" : ""}>${esc(label)}</option>`,
      )
      .join("");
  const extra = step === 2;
  openSheet(
    extra ? "Цель и движение" : "О вас",
    `<form id="onboardingForm" data-step="${step}">
    <p class="muted">Шаг ${step} из 2</p>
    ${
      extra
        ? `<label>Ваша цель<select name="goal" required>${options(Object.fromEntries(Object.entries(E.G).map(([k, v]) => [k, v[0]])), p.goal)}</select></label>
    <label>Движение вне тренировок<select name="pal" required>${options(Object.fromEntries(Object.entries(E.PAL).map(([k, v]) => [k, v[0]])), p.pal)}</select></label>
    <label>Тренировок в неделю<input type="number" min="0" max="14" name="trainFreq" value="${p.trainFreq ?? ""}"></label>
    <label class="check"><input type="checkbox" name="restricted" ${p.restricted ? "checked" : ""}>Медицинские ограничения, беременность, кормление или восстановление</label>
    <p class="muted">При ограничениях доступны записи дневника и ручные ориентиры. Дополнительные параметры есть в профиле.</p>`
        : `<label>Имя, если хотите<input name="name" maxlength="80" value="${esc(p.name)}"></label>
    <label>Пол для расчёта обмена<select name="sex" required>${options({ m: "Мужской", f: "Женский" }, p.sex)}</select></label>
    <div class="grid"><label>Возраст, лет<input name="age" type="number" required min="13" max="100" value="${p.age ?? ""}"></label>
    <label>Рост, см<input name="height" type="number" required min="100" max="250" value="${p.height ?? ""}"></label>
    <label>Масса тела, кг<input name="weight" type="number" required min="25" max="400" step="0.1" value="${p.weight ?? ""}"></label></div>`
    }
    <button class="btn full">${extra ? "Сохранить профиль" : "Продолжить"}</button>
    <button class="btn plain full" type="button" data-action="profile-skip">Перейти к дневнику</button></form>`,
  );
}
document.addEventListener("click", (event) => {
  const action = event.target.closest("button")?.dataset.action;
  if (action === "profile-start") profileStep(1);
  if (action === "profile-skip") closeSheet();
});
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id !== "onboardingForm") return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (form.dataset.step === "1") {
    Object.assign(profileDraft, {
      name: data.name.trim(),
      sex: data.sex,
      age: Number(data.age),
      height: Number(data.height),
      weight: Number(data.weight),
    });
    profileStep(2);
    return;
  }
  const { name, ...base } = profileDraft;
  const person = {
    ...base,
    goal: data.goal,
    pal: data.pal,
    restricted: data.restricted === "on",
    trainFreq: data.trainFreq === "" ? null : Number(data.trainFreq),
  };
  if (
    await change((state) => {
      state.person = person;
      state.profile.name = name;
    })
  ) {
    page = "profile";
    done("Профиль сохранён");
  }
});

function optionalProfilePrompt(){
 if(S.person.goal)return "";
 try{if(localStorage.getItem("syto-ux-profile-dismissed")==="1")return "";}catch{}
 return '<section class="card ux-profile-prompt"><div class="row between"><div><b>Настроить личную карточку</b><p class="muted">Необязательно. Поможет рассчитать ориентиры питания.</p></div><button type="button" class="iconbtn" data-action="profile-dismiss" aria-label="Пропустить настройку профиля">×</button></div><button class="btn secondary full" data-action="profile-start">Заполнить профиль</button></section>';
}
document.addEventListener("click",event=>{
 const action=event.target.closest("button")?.dataset.action;
 if(!["profile-dismiss","profile-skip"].includes(action))return;
 try{localStorage.setItem("syto-ux-profile-dismissed","1");}catch{}
 if(action==="profile-skip")closeSheet();
 render();
});
