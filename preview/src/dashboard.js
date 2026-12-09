// Personal appearance is device-local and never part of diary mutations.
const HOME_STYLE_KEY="syto-home-style-v1";
const HOME_PRESETS=[["plain","Без изображения"],["forest","Лес"],["mountain","Горы"],["sea","Море"],["graphite","Графит"],["photo","Моё фото"]];
const HOME_ACCENTS=[["sage","Шалфей"],["teal","Бирюза"],["blue","Серо-синий"],["lilac","Лаванда"],["silver","Серебро"]];
const homeStyleDefaults=()=>({preset:"plain",photo:"",blur:0,dim:65,position:50,accent:"sage"});
function normalizeHomeStyle(o){
  const d=homeStyleDefaults(),limit=(x,min,max,f)=>Number.isFinite(x)?Math.max(min,Math.min(max,Math.round(x))):f;
  if(!o||typeof o!=="object")return d;
  d.photo=typeof o.photo==="string"&&o.photo.length<=450000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(o.photo)?o.photo:"";
  d.preset=HOME_PRESETS.some(([k])=>k===o.preset)&&!(o.preset==="photo"&&!d.photo)?o.preset:"plain";
  d.accent=HOME_ACCENTS.some(([k])=>k===o.accent)?o.accent:"sage";
  d.blur=limit(o.blur,0,12,0);d.dim=limit(o.dim,60,90,65);d.position=limit(o.position,0,100,50);
  return d;
}
let homeStyle=homeStyleDefaults();
try{homeStyle=normalizeHomeStyle(JSON.parse(localStorage.getItem(HOME_STYLE_KEY)||"null"));}catch{}
function applyAdaptiveAccent(){document.documentElement.dataset.homeAccent=homeStyle.accent;}
function adaptiveBackdrop(p=homeStyle){
  p=normalizeHomeStyle(p);
  return '<div class="home-backdrop" aria-hidden="true" data-preset="'+p.preset+'" style="--home-blur:'+p.blur+'px;--home-dim:'+p.dim/100+';--home-position:'+p.position+'%">'+(p.preset==="photo"?'<img src="'+p.photo+'" alt="">':'')+'</div>';
}
let homeStyleDraft=null;
function homeStylePreview(){
  const t=recorded(day)?totals(day):null,g=goalsAt(day),p=homeStyleDraft||homeStyle;
  return '<div class="home-style-preview evo-energy" data-preview-accent="'+p.accent+'">'+adaptiveBackdrop(p)+'<div class="home-preview-content"><small>Предпросмотр · '+esc(dateLabel(day))+'</small><div class="evo-energy-reading"><strong>'+fmt(t?.k)+'</strong><span> / '+(g.k?num(g.k):"—")+' ккал</span></div><div class="evo-macros">'+[["p","Белки"],["f","Жиры"],["c","Углеводы"]].map(([k,label])=>'<div><span>'+label+'</span><strong>'+fmt(t?.[k],1)+' г</strong></div>').join("")+'</div><div class="home-preview-cta">Записать еду</div></div></div>';
}
function openHomeStyle(){
  homeStyleDraft={...homeStyle};
  openSheet("Стиль главного экрана",'<form id="homeStyleForm"><p class="muted">Фон только внутри главной карточки. Фото остаётся на устройстве.</p><div id="homeStylePreview">'+homeStylePreview()+'</div><fieldset><legend>Фон карточки</legend><div class="home-presets">'+HOME_PRESETS.map(([k,label])=>'<button type="button" data-home-preset="'+k+'" aria-pressed="'+(homeStyleDraft.preset===k)+'"><span class="home-swatch" data-preset="'+k+'"></span>'+label+'</button>').join("")+'</div><label>Загрузить своё фото<input id="homeStylePhoto" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"></label><p id="homeStyleStatus" role="status" class="muted"></p></fieldset><fieldset><legend>Настройка изображения</legend>'+[["blur","Размытие",0,12," px"],["dim","Затемнение",60,90,"%"],["position","Положение по горизонтали",0,100,"%"]].map(([k,label,min,max,unit])=>'<label>'+label+' <output id="homeStyle-'+k+'">'+homeStyleDraft[k]+unit+'</output><input type="range" name="'+k+'" min="'+min+'" max="'+max+'" value="'+homeStyleDraft[k]+'"></label>').join("")+'</fieldset><fieldset><legend>Акцент приложения</legend><div class="home-accents">'+HOME_ACCENTS.map(([k,label])=>'<button type="button" data-home-color="'+k+'" aria-pressed="'+(homeStyleDraft.accent===k)+'" aria-label="'+label+'"><span></span>'+label+'</button>').join("")+'</div></fieldset><button type="submit" class="btn full">Сохранить стиль</button><button type="button" class="btn plain full" data-home-reset>Сбросить оформление</button><p class="muted">Эти настройки не входят в резервную копию дневника.</p></form>');
}
function patchHomeStyle(){
  const f=document.getElementById("homeStyleForm");if(!f||!homeStyleDraft)return;
  document.getElementById("homeStylePreview").innerHTML=homeStylePreview();
  f.querySelectorAll("[data-home-preset]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homePreset===homeStyleDraft.preset)));
  f.querySelectorAll("[data-home-color]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homeColor===homeStyleDraft.accent)));
  for(const [k,u] of [["blur"," px"],["dim","%"],["position","%"]]){
    f.elements[k].value=homeStyleDraft[k];document.getElementById("homeStyle-"+k).textContent=homeStyleDraft[k]+u;
  }
}
document.addEventListener("click",e=>{
  if(e.target.closest("[data-home-style]")){openHomeStyle();return;}
  const f=document.getElementById("homeStyleForm");if(!f||!homeStyleDraft)return;
  const preset=e.target.closest("[data-home-preset]"),color=e.target.closest("[data-home-color]");
  if(preset){
    if(preset.dataset.homePreset==="photo"&&!homeStyleDraft.photo){document.getElementById("homeStylePhoto").click();return;}
    homeStyleDraft.preset=preset.dataset.homePreset;patchHomeStyle();
  }
  if(color){homeStyleDraft.accent=color.dataset.homeColor;patchHomeStyle();}
  if(e.target.closest("[data-home-reset]")){Object.assign(homeStyleDraft,homeStyleDefaults());patchHomeStyle();}
});
document.addEventListener("input",e=>{
  if(!e.target.closest("#homeStyleForm")||e.target.type!=="range"||!homeStyleDraft)return;
  if(["blur","dim","position"].includes(e.target.name)){homeStyleDraft[e.target.name]=Number(e.target.value);patchHomeStyle();}
});
document.addEventListener("change",async e=>{
  if(e.target.id!=="homeStylePhoto"||!e.target.files?.[0]||!homeStyleDraft)return;
  const input=e.target,f=input.form,status=document.getElementById("homeStyleStatus"),draft=homeStyleDraft;
  const save=f.querySelector('[type="submit"]');input.disabled=true;save.disabled=true;status.textContent="Подготавливаем фото…";
  try{
    const canvas=await SytoImages.canvasFrom(input.files[0],{max:1000});
    let photo=canvas.toDataURL("image/jpeg",.76);
    for(let q=.60;photo.length>450000&&q>=.24;q-=.12)photo=canvas.toDataURL("image/jpeg",q);
    if(photo.length>450000||!photo.startsWith("data:image/jpeg;base64,"))throw Error("size");
    if(!f.isConnected||homeStyleDraft!==draft)return;
    draft.photo=photo;draft.preset="photo";patchHomeStyle();status.textContent="Фото готово. Нажмите «Сохранить стиль».";
  }catch{if(f.isConnected)status.textContent="Не удалось открыть фото. Попробуйте JPEG, PNG или другое изображение до 20 МБ.";}
  finally{if(f.isConnected){input.disabled=false;save.disabled=false;input.value="";}}
});
document.addEventListener("submit",e=>{
  if(e.target.id!=="homeStyleForm")return;
  e.preventDefault();if(!homeStyleDraft||e.target.querySelector('[type="submit"]').disabled)return;
  const next=normalizeHomeStyle(homeStyleDraft);
  try{localStorage.setItem(HOME_STYLE_KEY,JSON.stringify(next));}
  catch{document.getElementById("homeStyleStatus").textContent="Не удалось сохранить оформление. Освободите место на устройстве или выберите фон без фото.";return;}
  homeStyle=next;homeStyleDraft=null;closeSheet();render();notify("Стиль сохранён");
});
// Seven-day strip is separate from the dashboard focus, but shares the diary date.
let adaptiveWeekStart=null;
function adaptiveWeek(){
  if(!adaptiveWeekStart||day<adaptiveWeekStart||day>shift(adaptiveWeekStart,6)){
    adaptiveWeekStart=shift(day,-5);
  }
  const days=Array.from({length:7},(_,i)=>shift(adaptiveWeekStart,i));
  const label=d=>new Date(d+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"short"});
  return '<section class="adaptive-week" aria-label="История по дням"><div class="adaptive-week-head"><button class="iconbtn" data-home-week="-7" aria-label="Предыдущая неделя">'+icon("left")+'</button><span>'+esc(dateLabel(days[0]))+' — '+esc(dateLabel(days[6]))+'</span><button class="iconbtn" data-home-week="7" aria-label="Следующая неделя">'+icon("right")+'</button></div><div class="adaptive-week-days">'+days.map(d=>'<button type="button" data-home-day="'+d+'" aria-pressed="'+(day===d)+'" '+(d===today()?'aria-current="date" ':'')+'aria-label="'+esc(dateLabel(d)+(d===today()?", сегодня":d===shift(today(),-1)?", вчера":d===shift(today(),1)?", завтра":"")+(recorded(d)?", есть записи питания":", нет записей питания"))+'"><small>'+esc(label(d))+'</small><b>'+Number(d.slice(-2))+'</b><i class="'+(recorded(d)?"has-food":"")+'" aria-hidden="true"></i></button>').join("")+'</div></section>';
}
document.addEventListener("click",e=>{
  const d=e.target.closest("[data-home-day]"),w=e.target.closest("[data-home-week]");
  if(d&&validDate(d.dataset.homeDay)){day=d.dataset.homeDay;render();document.querySelector('[data-home-day="'+day+'"]')?.focus({preventScroll:true});}
  else if(w&&["-7","7"].includes(w.dataset.homeWeek)){
    const delta=Number(w.dataset.homeWeek);adaptiveWeekStart=shift(adaptiveWeekStart||shift(day,-5),delta);day=shift(day,delta);render();
    document.querySelector('[data-home-week="'+delta+'"]')?.focus({preventScroll:true});
  }
});

const widgetNames = {
  water: "Вода",
  sport: "Тренировки",
  coach: "Подбор еды",
  recovery: "Самочувствие",
};

function viewOptions() {
  const prefs = S.view || {};
  return `<section class="card"><h2>Оформление</h2><button class="btn secondary full" type="button" data-home-style>Стиль главного экрана</button><form id="viewForm">
  <label>Тема<select name="theme">${[
    ["system", "Как на устройстве"],
    ["light", "Светлая"],
    ["dark", "Тёмная"],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}" ${(prefs.theme || "system") === value ? "selected" : ""}>${label}</option>`,
    )
    .join("")}</select></label>
  <label class="check"><input type="checkbox" name="dense" ${prefs.dense ? "checked" : ""}>Компактный режим</label>
  <fieldset><legend>На главной</legend>${Object.entries(widgetNames)
    .map(
      ([key, label]) =>
        `<label class="check"><input type="checkbox" name="${key}" ${!prefs.hidden?.includes(key) ? "checked" : ""}>${label}</label>`,
    )
    .join("")}</fieldset>
  <button class="btn full">Сохранить оформление</button></form></section>`;
}
function showWidget(name) {
  return !S.view?.hidden?.includes(name);
}
// The focus changes presentation only; all values come from existing state.
let adaptiveFocus = "fuel";
function adaptiveContext() {
  return '<div class="adaptive-context" role="group" aria-label="Фокус главной">' +
    [["fuel","Питание"],["train","Нагрузка"],["recover","Восстановление"]].map(([id,label]) =>
      '<button type="button" data-adaptive-focus="'+id+'" aria-pressed="'+(adaptiveFocus===id)+'">'+label+'</button>').join("") +
    '</div>';
}
function adaptiveMetric(label,value,detail,action,attributes="") {
  return '<button type="button" class="adaptive-metric" data-action="'+action+'" '+attributes+'><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></button>';
}
function adaptiveMetrics(date) {
  const workouts=daySport(date),past=date<=today(),r=past?recoveryDay(date):{},w=past?byDate("weights",date)[0]:null;
  const minutes=workouts.reduce((sum,x)=>sum+(Number.isFinite(x.minutes)?x.minutes:0),0);
  const tiles=[];
  if(showWidget("sport")) tiles.push(adaptiveMetric("Тренировки",workouts.length?num(minutes)+" мин":"—",workouts.length?num(workouts.length)+" зан.":"Нет записей","nav",'data-page="sport"'));
  if(showWidget("water")){
    const water=S.water[date]||0, goal=goalsAt(date).water;
    tiles.push('<div class="adaptive-water"><div class="water-reading"><small>Вода</small><strong>'+num(water)+' <span>мл</span></strong>'+(goal>0?'<small class="water-target">из '+num(goal)+' мл</small><meter min="0" max="'+goal+'" value="'+Math.min(water,goal)+'" aria-label="Выполнение цели по питьевой воде"></meter>':'<small class="water-target">Цель не задана</small>')+'</div><button class="iconbtn water-minus" data-action="water" data-delta="-250" aria-label="Убрать 250 мл" '+(water===0?'disabled':'')+'>−</button><button class="btn secondary" data-action="water" data-delta="250">+250 мл</button></div>');
  }
  if(past&&showWidget("recovery"))tiles.push(adaptiveMetric("Сон",r.sleep==null?"—":num(r.sleep,1)+" ч","Записать состояние","athlete-recovery"));
  if(past)tiles.push(adaptiveMetric("Вес",w?num(w.kg,1)+" кг":"—","Записать измерение","weight"));
  return tiles.length?'<div class="adaptive-metric-grid">'+tiles.join("")+'</div>':"";
}
function adaptiveFocusPanel(date) {
  if(adaptiveFocus==="fuel")return "";
  const past=date<=today(),training=daySport(date),r=past?recoveryDay(date):{};
  const minutes=training.reduce((sum,x)=>sum+(Number.isFinite(x.minutes)?x.minutes:0),0);
  const train=adaptiveFocus==="train";
  const title=train?"Нагрузка за день":"Восстановление";
  const value=train?(training.length?num(minutes):"—"):(r.sleep==null?"—":num(r.sleep,1));
  const unit=train?"мин записано":"ч сна";
  const description=train?(training.length?num(training.length)+" записанных занятий":"Тренировки за день не записаны"):(past?(r.sleep==null?"Нет записи сна":"Сон по вашей записи"):"За будущую дату нет наблюдений");
  const detail=train?"Откройте журнал тренировок, чтобы записать занятие или посмотреть историю.":(past?(r.readiness==null?"Готовность не отмечена.":"Самооценка готовности: "+num(r.readiness,1)+"/5."):"Восстановление можно записать за текущую или прошедшую дату.");
  const action=train?'<button class="hero-button full" data-action="nav" data-page="sport">Открыть тренировки</button>':(past?'<button class="hero-button full" data-action="athlete-recovery">Записать самочувствие</button>':"");
  return '<section class="evo-energy adaptive-summary home-main-hero" aria-label="'+title+'">'+adaptiveBackdrop()+'<div class="evo-energy-head"><h2>'+title+'</h2><button class="hero-link" data-home-style aria-label="Настроить фон карточки">'+icon("gear")+'</button></div><div class="evo-energy-reading"><strong>'+value+'</strong><span>'+unit+'</span></div><p class="evo-energy-context">'+description+'</p><p class="adaptive-detail">'+detail+'</p>'+action+'</section>';
}
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-adaptive-focus]");
  if(!button||!["fuel","train","recover"].includes(button.dataset.adaptiveFocus))return;
  adaptiveFocus=button.dataset.adaptiveFocus;
  render();
  document.querySelector('[data-adaptive-focus="'+adaptiveFocus+'"]')?.focus({preventScroll:true});
});

function homeActiveWorkout(){
  const workout=readLive();
  if(!workout)return "";
  const progress=Athlete.progress(workout);
  return '<section class="card premium-home-workout"><div><small class="muted">'+(workout.paused===null?"Тренировка в процессе":"Тренировка на паузе")+'</small><h2>'+esc(workout.name||"Силовая тренировка")+'</h2><p class="muted">'+esc(dateLabel(workout.date))+' · '+progress.done+' из '+progress.total+' подходов</p></div><button class="btn secondary" data-action="athlete-start">Продолжить</button></section>';
}
function home() {
  const actual = recorded(day) ? totals(day) : null;
  const goals = goalsAt(day);
  const calories = actual?.k ?? null;
  const target = goals.k;
  const visibleDate = new Date(day + "T12:00:00").toLocaleDateString("ru-RU", {
    weekday: "long", day: "numeric", month: "long",
  });
  const grouped = new Map(MEALS.map((meal) => [meal, []]));
  for (const item of dayFood(day)) grouped.get(item.meal).push(item);
  const statuses = MEALS.map((meal) => {
    const food = grouped.get(meal) || [];
    const energy = food.length ? E.sum(food).k : null;
    const preview=food.slice(0,2).map(x=>x.product.name.split(" · ")[0]).join(", ");
    return `<div class="meal-line premium-meal-row"><button class="meal-open" data-action="${food.length ? "edit-meal" : "addfood"}" data-meal="${meal}"><span>${meal}</span><small>${food.length?esc(preview)+(food.length>2?" и ещё "+(food.length-2):""):"Добавить продукты"}</small></button>
      <span class="meal-reading">${food.length ? (energy === null ? "—" : num(energy) + " <small>ккал</small>") : "—"}</span>
      <button class="iconbtn" data-action="addfood" data-meal="${meal}" aria-label="Добавить продукты, ${meal}">${icon("plus")}</button></div>`;
  }).join("");
  const macros = [["p", "Белки"], ["f", "Жиры"], ["c", "Углеводы"]].map(([key, label]) => {
    const entries = actual?.[key] ?? null;
    const goal = goals[key];
    return `<div><span>${label}</span><strong>${fmt(entries, 1)} <small>г</small></strong>
      ${goal ? `<small>Ориентир ${num(goal)} г</small>` : ""}${goal > 0 && entries !== null ? `<span class="adaptive-macro-track" role="img" aria-label="${label}: ${num(entries,1)} из ${num(goal)} г"><i style="width:${Math.max(0,Math.min(100,entries/goal*100))}%"></i></span>` : ""}</div>`;
  }).join("");
  const energyHint = target && calories !== null
    ? (calories <= target ? "Осталось " + num(target - calories) : "Выше на " + num(calories - target)) + " ккал"
    : actual && calories === null ? "Часть калорий не указана" : target ? "Нет записей за день" : "";
  const noEntries=!actual;
  const displayCalories=noEntries?0:calories;
  const progress = target > 0 && displayCalories !== null
    ? `<meter class="evo-meter" min="0" max="${target}" value="${Math.min(target, displayCalories)}" aria-label="Доля дневного ориентира калорий"></meter>`
    : "";
  return `<div class="evo-day-heading"><div><p class="evo-date-label">${esc(visibleDate)}</p><h1>${day === today() ? "Сегодня" : day === shift(today(),-1) ? "Вчера" : day === shift(today(),1) ? "Завтра" : "Дневник"}</h1></div><div class="ux-home-date"><label class="date-field" aria-label="Выбрать дату"><span aria-hidden="true">Календарь</span><input id="dateInput" type="date" value="${day}" aria-label="Выбрать дату"></label>${day!==today()?'<button class="btn secondary ux-today" data-action="today">Сегодня</button>':""}</div></div>
    ${adaptiveWeek()}
    ${optionalProfilePrompt()}
    ${homeActiveWorkout()}
    ${resumeDraftPanel()?`<div class="home-draft-resume">${resumeDraftPanel()}</div>`:""}
    <div class="evo-day-layout adaptive-home">
    ${adaptiveContext()}${adaptiveFocusPanel(day)}
    ${adaptiveFocus==="fuel"?`<section class="evo-energy home-main-hero" aria-label="Питание за день" style="--adaptive-fill:${target > 0 && calories !== null ? Math.max(0,Math.min(100,calories/target*100)) : 0}%">
      ${adaptiveBackdrop()}<div class="evo-energy-head"><h2>Питание за день</h2><div class="home-hero-actions"><button class="hero-link" data-action="scan-direct">Штрихкод</button><button class="hero-link" data-home-style aria-label="Настроить фон карточки">${icon("gear")}</button></div></div>
      <div class="evo-energy-reading"><strong>${target > 0 && displayCalories !== null ? num(Math.abs(target-displayCalories)) : fmt(displayCalories)}</strong><span>${target > 0 && displayCalories !== null ? (displayCalories>target?"ккал сверх ориентира":"ккал осталось") : "ккал записано"}</span></div>
      <div class="evo-energy-context">
        ${target ? `<span class="hero-target">Ориентир ${num(target)} ккал</span>` : '<button class="hero-link" data-action="nav" data-page="profile">Задать ориентиры</button>'}
        ${target > 0 && displayCalories !== null ? `<span>${noEntries?"Пока нет записей":"Записано "+num(displayCalories)+" ккал"}</span>` : energyHint ? `<span>${energyHint}</span>` : ""}
      </div>
      ${progress}
      <div class="evo-macros">${macros}</div>
      <button class="hero-button full" data-action="addfood">${icon("plus")} Записать еду</button>
    </section>`:""}
    <section class="card meal-overview evo-meals"><div class="row between wrap"><h2>Приёмы пищи</h2><div class="row wrap"><button class="btn plain" data-action="open-planner">План питания</button><button class="btn plain" data-action="nav" data-page="food">Все записи</button></div></div>${statuses}</section>
    ${adaptiveMetrics(day)}
    <details class="card ux-day-more"><summary>План, рекомендации и состояние</summary>${dayWorkspace(day)}</details>
    </div>`;
}

function dayWorkspace(date) {
  const training = daySport(date);
  const weight = date <= today() ? byDate("weights", date)[0] : null;
  const r = date <= today() ? recoveryDay(date) : {};
  const minutes = training.reduce((sum, w) => sum + w.minutes, 0);
  return `<section class="card signature-quick evo-day-tasks"><h2>План и состояние</h2>
      <div class="evo-task-list">
        ${showWidget("sport") ? `<button class="evo-task" data-action="nav" data-page="sport"><span>Тренировки</span><small>${training.length ? num(minutes) + " мин" : "Открыть журнал"}</small>${icon("right")}</button>` : ""}
        ${date <= today() ? `<button class="evo-task" data-action="weight"><span>Вес</span><small>${weight ? num(weight.kg, 1) + " кг" : "Записать"}</small>${icon("right")}</button>` : ""}
        ${showWidget("recovery") && date <= today() ? `<button class="evo-task" data-action="athlete-recovery"><span>Восстановление</span><small>${r.sleep == null ? "Сон и состояние" : num(r.sleep, 1) + " ч сна"}</small>${icon("right")}</button>` : ""}
      </div>
    </section>

    ${completion22()}
    ${intelligenceWeekPanel()}
    ${showWidget("coach") ? '<details class="card coach-panel"><summary>Подбор еды</summary>' + coach22() + '</details>' : ""}`;
}

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id !== "viewForm") return;
  event.preventDefault();
  const data = new FormData(form);
  const view = {
    theme: data.get("theme"),
    dense: data.has("dense"),
    hidden: Object.keys(widgetNames).filter((key) => !data.has(key)),
  };
  if (await change((state) => (state.view = view))) {
    render();
    notify("Оформление сохранено");
  }
});
