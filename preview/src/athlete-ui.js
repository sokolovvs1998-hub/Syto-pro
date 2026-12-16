"use strict";

const Athlete = window.SytoAthlete;
const Exercises = window.SytoExercises;
const workoutDraftKey = "syto-active-workout-v1";
let liveWorkout = null;
let liveReturn = null;
let choiceIndex = -1;
let exerciseOffset = 0;

function readLive() {
  try {
    const value = JSON.parse(localStorage.getItem(workoutDraftKey));
    return Athlete.validDraft(value, validDate) &&
      !S.sport.some((w) => w.id === value.id)
      ? value
      : null;
  } catch {
    return null;
  }
}
function persistLive(next, expected) {
  try {
    const raw = JSON.parse(localStorage.getItem(workoutDraftKey));
    if (
      expected
        ? raw?.id !== expected.id || raw.rev !== expected.rev
        : next &&
          Athlete.validDraft(raw, validDate) &&
          !S.sport.some((w) => w.id === raw.id)
    ) {
      notify("Тренировка изменилась в другой вкладке. Откройте её снова.");
      return false;
    }
    if (next) {
      next.rev = (expected?.rev ?? -1) + 1;
      localStorage.setItem(workoutDraftKey, JSON.stringify(next));
    } else localStorage.removeItem(workoutDraftKey);
    return true;
  } catch {
    notify("Не удалось сохранить черновик. Освободите место и повторите.");
    return false;
  }
}
function patchLive(update, redraw = true) {
  const next = structuredClone(liveWorkout);
  if (update(next) === false || !Athlete.validDraft(next, validDate))
    return false;
  if (!persistLive(next, liveWorkout)) return false;
  liveWorkout = next;
  if (redraw) drawLive();
  return true;
}
function athletePanel() {
  const d=readLive(),a=Athlete.state(S);
  const date=day,logs=daySport(date),minutes=logs.reduce((sum,w)=>sum+(Number.isFinite(w.minutes)?w.minutes:0),0);
  const p=d?Athlete.progress(d):null;
  return `${orbitEnabled()?orbitTrainingHero()+athleteCalendar():""}<section class="card atelier-sport-hero ${orbitEnabled()?"orbit-sport-secondary":""}"><div class="atelier-sport-kicker">${d?"Тренировка в процессе":"Тренировочный дневник"}</div><h2>${d?esc(d.name||"Силовая тренировка"):"Время для движения"}</h2>
    <div class="atelier-sport-stats"><div><strong>${d?num(p.done):logs.length}<small>${d?" / "+p.total:""}</small></strong><span>${d?"Подходы":"Занятий за день"}</span></div><div><strong>${d?athleteTime(Athlete.elapsed(d,Date.now())):num(minutes)}<small>${d?"":" мин"}</small></strong><span>${d?"Длительность":"Записано за день"}</span></div></div>
    ${d?'<p class="muted">'+esc(dateLabel(d.date))+' · черновик сохранён на устройстве</p>':""}
    ${orbitEnabled()?"":`<button class="btn full atelier-sport-start" data-action="athlete-start">${d?"Продолжить тренировку":"Начать тренировку"} ${icon("right")}</button>`}
    <div class="atelier-sport-shortcuts"><button class="btn secondary" data-action="athlete-library">Библиотека упражнений</button>${!d?'<button class="btn secondary" data-action="athlete-repeat">Повторить занятие</button>':""}<button class="btn secondary" data-action="addsport">Записать активность</button></div>
    ${a.templates.length?`<details class="atelier-sport-templates"><summary>Мои программы · ${a.templates.length}</summary>${a.templates.map(t=>`<div class="entry row"><button class="btn secondary grow" data-action="athlete-template" data-id="${esc(t.id)}">${esc(t.name)}</button><button class="iconbtn" data-action="athlete-template-edit" data-id="${esc(t.id)}" aria-label="Изменить шаблон">${icon("edit")}</button></div>`).join("")}</details>`:""}</section>
    ${!orbitEnabled()&&typeof athleteCalendar==="function"?athleteCalendar():""}
    ${typeof familyExerciseGoalsPanel==="function"?familyExerciseGoalsPanel():""}
    ${typeof athleteRecoveryPanel==="function"&&familyHasModule("recovery")?athleteRecoveryPanel():""}
    ${typeof athleteStrengthPanel==="function"?athleteStrengthPanel():""}
    ${typeof athleteNutritionCard==="function"&&familyHasModule("nutrition")?athleteNutritionCard(day):""}`;
}
function beginLive(name, rows = [], slot = null, date = day) {
  if (readLive()) return showLive();
  if (date > today()) {
    notify("Начать занятие можно в день тренировки или позже.");
    return;
  }
  const d = Athlete.makeDraft(id(), date, name, rows, Date.now(), slot);
  if (!persistLive(d, null)) return;
  showLive();
}
function showLive() {
  liveWorkout = readLive();
  if (!liveWorkout) {
    notify("Активной тренировки нет.");
    return;
  }
  liveReturn = "workout";
  openSheet(
    "Тренировка",
    `<div class="athlete-livebar everyday-workout-bar"><div class="everyday-workout-time"><small>Длительность</small><b id="athlete-clock"></b></div><button class="btn secondary" data-action="athlete-pause">Пауза</button><div class="everyday-workout-progress"><small id="athlete-progress"></small><progress id="athlete-progress-meter" max="1" value="0" aria-label="Выполненные подходы"></progress></div><div class="everyday-rest" id="athlete-rest-panel" hidden><div class="atelier-rest-reading"><svg class="orbit-rest-dial" viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="98" class="orbit-rest-track"/><circle cx="110" cy="110" r="98" pathLength="100" id="orbitRestFill" stroke-dasharray="0 100" transform="rotate(-90 110 110)"/></svg><small id="athlete-rest-label">Отдых между подходами</small><div id="athlete-rest" role="timer"></div></div><div class="athlete-rest-actions" id="athlete-rest-actions" hidden><button class="btn secondary" data-action="athlete-rest-more">+30 с</button><button class="btn plain" data-action="athlete-rest-end">Закончить отдых</button></div></div></div>
    <details class="everyday-workout-settings"><summary>${esc(liveWorkout.name || "Тренировка")} · ${esc(dateLabel(liveWorkout.date))}</summary><label>Название занятия<input id="athlete-name" maxlength="120" value="${esc(liveWorkout.name)}"></label><button class="btn plain" data-action="athlete-discard">Удалить черновик</button></details><div id="athlete-rows"></div><button class="btn secondary full everyday-workout-add" data-action="athlete-add">+ Добавить упражнение</button>
    <div class="athlete-live-footer everyday-workout-footer"><div class="evo-next-set"><div class="atelier-next-heading"><small>Следующий подход</small><p id="athlete-next-label"></p></div><button class="btn full" data-action="athlete-check-next" aria-describedby="athlete-next-label">Отметить подход</button></div><button class="btn secondary" data-action="athlete-next">К подходу</button><button class="btn plain" data-action="athlete-review">Завершить</button></div>`,
  );
  drawLive();
}
function athleteTime(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
let highlightedSet=null;
function refreshLiveClock() {
  const el = $("#athlete-clock");
  if (!el || !$("#sheet").open || !liveWorkout) return;
  el.textContent =
    (liveWorkout.paused === null ? "" : "Пауза · ") +
    athleteTime(Athlete.elapsed(liveWorkout, Date.now()));
  const rest = liveWorkout.restUntil;
  const now=Date.now(),restActive=rest!==null&&rest>now;
  $("#athlete-rest").textContent=rest===null?"":restActive?athleteTime(rest-now):"0:00";
  $("#athlete-rest-label").textContent=restActive?"Отдых между подходами":"Отдых завершён";
  $("#athlete-rest-panel").dataset.finished=String(rest!==null&&!restActive);
  const restFill=$("#orbitRestFill"),base=liveWorkout.restStartedAt;
  if(restFill){const valid=restActive&&Number.isFinite(base)&&rest>base;const fraction=valid?Math.max(0,Math.min(1,(rest-now)/(rest-base))):0;restFill.setAttribute("stroke-dasharray",fraction*100+" 100");restFill.style.visibility=fraction>0?"visible":"hidden";}
  $('[data-action="athlete-pause"]').textContent =
    liveWorkout.paused === null ? "Пауза" : "Продолжить";
  $("#athlete-rest-panel").hidden=rest===null;
  $("#athlete-rest-actions").hidden=rest===null;
  const p=Athlete.progress(liveWorkout);
  $("#athlete-progress").textContent="Подходы: "+p.done+" / "+p.total;
  const meter=$("#athlete-progress-meter");
  meter.max=Math.max(1,p.total);meter.value=p.done;
  const active=p.next?$('#athlete-rows [data-ex-index="'+p.next.i+'"] [data-set-index="'+p.next.j+'"]'):null;
  if(active!==highlightedSet){
    highlightedSet?.classList.remove("everyday-next-set");
    highlightedSet?.removeAttribute("aria-current");
    if(active){active.classList.add("everyday-next-set");active.setAttribute("aria-current","step");}
    highlightedSet=active;
  }
  $('[data-action="athlete-next"]').disabled=p.next===null;
  $('[data-action="athlete-check-next"]').disabled = !p.next || liveWorkout.paused !== null;
  const label = $("#athlete-next-label");
  const e=p.next?liveWorkout.exercises[p.next.i]:null;
  const s=e?e.sets[p.next.j]:null;
  const target=s&&s.reps!=null&&(e.mode==="body"||s.load!=null)? " · "+num(s.reps,1)+(e.unit==="seconds"?" с":" повт.")+(e.mode==="body"?" · вес тела":" · "+num(s.load,1)+" кг"):"";
  for(const b of document.querySelectorAll("#athlete-rows .family-set-repeat,#athlete-rows [data-action='athlete-range-save']"))b.disabled=liveWorkout.paused!==null;
  const caption = p.next ? "Подход " + (p.next.j + 1) + " · " + e.name+target
    : p.total ? "Все подходы отмечены" : "Добавьте упражнение";
  if (label.textContent !== caption) label.textContent = caption;
}
setInterval(refreshLiveClock, 1000);
document.addEventListener("visibilitychange", refreshLiveClock);

const athleteOptions = (values, selected) =>
  Object.entries(values)
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${v === selected ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
const liveNumber=(key,label,value,min,max,step=1)=>
  `<label>${label}<input type="number" inputmode="${step===1?"numeric":"decimal"}" data-athlete-value="${key}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${value??""}"></label>`;
function atelierWorkoutStepper(e,s){
  const label=e.unit==="seconds"?"время":"повторы";
  return `<div class="atelier-set-steppers" role="group" aria-label="Быстрая настройка подхода"><div><span>${label}</span><button type="button" data-atelier-set-step="-1" data-set-field="reps" aria-label="Уменьшить ${label}">−</button><button type="button" data-atelier-set-step="1" data-set-field="reps" aria-label="Увеличить ${label}">+</button></div>${e.mode!=="body"?'<div><span>Вес · кг</span><button type="button" data-atelier-set-step="-1" data-set-field="load" aria-label="Уменьшить вес">−</button><button type="button" data-atelier-set-step="1" data-set-field="load" aria-label="Увеличить вес">+</button></div>':""}</div>`;
}
function atelierWorkoutStep(value,delta,key,unit){
  if(!Number.isFinite(value)||![-1,1].includes(delta)||!["reps","load"].includes(key))return null;
  const step=key==="load"?2.5:unit==="seconds"?5:1,min=key==="load"?0:1;
  const next=Math.round((value+step*delta)*10)/10;
  return next>=min&&next<=1000?next:null;
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-atelier-set-step]");if(!b||!liveWorkout||liveWorkout.paused!==null)return;
  const row=b.closest("[data-set-index]"),ex=row?.closest("[data-ex-index]");
  const exercise=liveWorkout.exercises[Number(ex?.dataset.exIndex)],set=exercise?.sets[Number(row?.dataset.setIndex)];
  const key=b.dataset.setField,input=row?.querySelector('[data-athlete-value="'+key+'"]');
  if(!set||set.done||!input||input.value===""||!input.validity.valid)return;
  const next=atelierWorkoutStep(Number(input.value),Number(b.dataset.atelierSetStep),key,exercise.unit);
  if(next===null)return;
  input.value=String(next);input.dispatchEvent(new Event("input",{bubbles:true}));
});
// Only use a completed set of the same exercise, load mode, unit and set kind.
function athleteRepeatValues(row,index,history){
  const target=row?.sets[index];
  if(!target||target.done)return null;
  const usable=s=>s?.done===true&&s.kind===target.kind&&Athlete.validSet(s);
  const current=row.sets.slice(0,index).reverse().find(usable);
  const prior=current?null:(history?.sets||[]).slice().reverse().find(usable);
  const source=current||prior;
  return source?{reps:source.reps,load:row.mode==="body"?0:source.load,origin:current?"current":"history",date:current?null:history.date}:null;
}
function athleteRepeatButton(row,index,history){
  const v=athleteRepeatValues(row,index,history);
  if(!v)return "";
  const label=num(v.reps)+(row.unit==="seconds"?" с":" повт.")+(row.mode==="body"?"":" · "+num(v.load,1)+" кг");
  return '<button type="button" class="btn secondary family-set-repeat" data-action="athlete-repeat-values"><span>Как '+(v.origin==="current"?"предыдущий подход":"в прошлый раз")+'</span><b>'+esc(label)+'</b></button>';
}
function athleteCompletedSetLabel(row,set,index){
  return "Подход "+(index+1)+" · "+num(set.reps,1)+(row.unit==="seconds"?" с":" повт.")+(row.mode==="body"?" · вес тела":" · "+num(set.load,1)+" кг");
}
function drawLive() {
  const root = $("#athlete-rows");
  if (!root || !liveWorkout) return;
  const openSets = new Set(
    [...root.querySelectorAll("details[open]")].map((e) => e.dataset.detail),
  );
  const catalog=new Map(Exercises.search("",{custom:Athlete.state(S).custom}).map(e=>[e.id,e]));
  const keys=new Set(liveWorkout.exercises.map(e=>JSON.stringify([e.exerciseId,e.mode,e.unit])));
  const last=new Map(), progressionHistory=new Map();
  for(const w of S.sport){
    if(w.date>liveWorkout.date)continue;
    for(const e of w.exercises||[]){
      const key=JSON.stringify([e.exerciseId||"legacy:"+e.name,e.mode||"implement",e.unit||"reps"]);
      if(keys.has(key)){
        if(!last.has(key)||last.get(key).date<=w.date)last.set(key,{date:w.date,sets:e.sets});
        if(!progressionHistory.has(key))progressionHistory.set(key,[]);
        progressionHistory.get(key).push({date:w.date,sets:e.sets});
      }
    }
  }
  root.innerHTML =
    liveWorkout.exercises
      .map((e, i) => {
        const prior = last.get(JSON.stringify([e.exerciseId,e.mode,e.unit]));
        const exercise = catalog.get(e.exerciseId);
        const light=e.sets.some(s=>s.kind==="light")&&!e.sets.some(s=>s.kind==="work");
        const history=progressionHistory.get(JSON.stringify([e.exerciseId,e.mode,e.unit]))||[];
        const opts={mode:e.mode,unit:e.unit,asOf:liveWorkout.date,recovery:familyHasModule("recovery")?Athlete.state(S).recovery:[],...Athlete.repRange(e)};
        const advice=light?{title:"Облегчённая нагрузка",reason:"В этой тренировке не предлагается повышать вес.",...Athlete.repRange(e)}:Athlete.progression(history,opts);
        return `<section class="entry athlete-exercise" data-ex-index="${i}"><div class="row between wrap"><h3>${esc(e.name)}</h3><span class="muted">${e.sets.filter(s=>s.done).length}/${e.sets.length} подх.</span></div>
      <p class="muted">${prior ? "Прошлый раз · " + dateLabel(prior.date) + " · " + prior.sets.slice(0,4).map((s) => s.reps + (e.unit === "seconds" ? " с" : " повт.") + (s.load ? " × " + num(s.load, 1) + " кг" : "")).join(" · ") + (prior.sets.length>4?" · ещё "+(prior.sets.length-4):"") : "Для этого варианта пока нет истории"}</p>
      <details data-detail="${i}-progression" ${openSets.has(i+"-progression")?"open":""}><summary>Прогрессия · ${esc(advice.title)}</summary><p>${esc(advice.reason)}</p><p class="muted">${e.unit==="reps"?`Ориентир ${advice.min}–${advice.max} повторений для обычных рабочих подходов. `:""}Вес не изменяется автоматически.</p>${familyProgressionEvidence(Athlete.progressionEvidence(history,opts),e.unit,e.mode)}${e.unit==="reps"?`<div class="family-range-editor"><div class="grid"><label>Минимум повторений<input type="number" aria-label="Минимум повторений" min="1" max="100" step="1" data-family-range="min" value="${advice.min}"></label><label>Максимум повторений<input type="number" aria-label="Максимум повторений" min="1" max="100" step="1" data-family-range="max" value="${advice.max}"></label></div><button type="button" class="btn secondary full" data-action="athlete-range-save">Применить диапазон</button><small class="muted">Только для текущего упражнения. Вес и выполненные подходы не изменятся.</small></div>`:""}</details>
      <details class="everyday-exercise-options" data-detail="${i}-options" ${openSets.has(i+"-options")?"open":""}><summary>Настройки упражнения</summary><div class="row wrap"><button class="btn plain" data-action="athlete-replace">Заменить</button><button class="iconbtn" data-action="athlete-up" aria-label="Поднять упражнение" ${i === 0 ? "disabled" : ""}>↑</button><button class="iconbtn" data-action="athlete-down" aria-label="Опустить упражнение" ${i === liveWorkout.exercises.length - 1 ? "disabled" : ""}>↓</button><button class="iconbtn" data-action="athlete-remove" aria-label="Удалить упражнение">×</button></div>
      ${(exercise?.techniqueRu||exercise?.technique) ? `<details data-detail="${i}-tech" ${openSets.has(i + "-tech") ? "open" : ""}><summary>Техника</summary><p>${esc(exercise.techniqueRu||exercise.technique)}</p></details>` : ""}
      <div class="grid"><label>Как учитывать вес<select data-athlete-row="mode">${athleteOptions(Athlete.loadModes, e.mode)}</select></label><label>Суперсет (группа упражнений)<select data-athlete-row="group">${athleteOptions({ "": "Нет", A: "A", B: "B", C: "C", D: "D" }, e.group)}</select></label></div></details>
      ${e.sets
        .map(
          (
            s,
            j,
          ) => `<div class="athlete-set ${s.done ? "athlete-set-done" : ""}" data-set-index="${j}">${s.done?`<details class="family-completed-set" data-detail="${i}-${j}-completed" ${openSets.has(i+"-"+j+"-completed")?"open":""}><summary>✓ ${esc(athleteCompletedSetLabel(e,s,j))}</summary>`:""}<div class="athlete-set-main"><span>${j + 1}</span>
        ${liveNumber("reps", e.unit === "seconds" ? "Секунды" : "Повторы", s.reps, 1, 1000)}
        ${e.mode !== "body" ? liveNumber("load", "Кг", s.load, 0, 1000, 0.1) : '<span class="muted">Вес тела</span>'}
        <button class="iconbtn" data-action="athlete-check" aria-pressed="${s.done}" aria-label="${s.done?"Снять отметку с подхода":"Отметить подход"} ${j + 1}">✓</button>
      </div>${s.done?"":atelierWorkoutStepper(e,s)+athleteRepeatButton(e,j,prior)}<details data-detail="${i}-${j}" ${openSets.has(i + "-" + j) ? "open" : ""}><summary>${Athlete.setKinds[s.kind]} подход · параметры</summary>
      <label>Тип подхода<select data-athlete-value="kind">${athleteOptions(Athlete.setKinds, s.kind)}</select></label>
      <div class="grid">${liveNumber("rest", "Отдых, с", s.rest, 0, 3600)}${liveNumber("rpe", "Усилие, RPE", s.rpe, 1, 10, 0.5)}${liveNumber("rir", "Повторы в запасе", s.rir, 0, 10)}</div>
      <button class="btn plain" data-action="athlete-set-remove" ${e.sets.length === 1 ? "disabled" : ""}>Удалить подход</button></details>${s.done?"</details>":""}</div>`,
        )
        .join("")}
      <button class="btn plain" data-action="athlete-set-add">Добавить подход</button>
    </section>`;
      })
      .join("") ||
    '<p class="empty">Добавьте упражнение. Каждый выполненный подход отметьте галочкой.</p>';
  refreshLiveClock();
}
// Local, licensed muscle artwork with traced overlays; unrepresented zones are never guessed.
const atelierAnatomyGroups={chest:["chest"],back:["lats","upper_back","lower_back"],legs:["quads"],posterior:["hamstrings"],glutes:["glutes"],shoulders:["shoulders"],biceps:["biceps"],triceps:["triceps"],core:["abs","obliques"],calves:["calves"],forearms:["forearms"]};
let atelierAnatomyGender=null;
// Load the selected illustration only when the exercise browser needs it.
function familyAnatomyLoader(load,ready){
 const pending=new Map();
 return model=>{
   if(!["male","female"].includes(model))return Promise.reject(Error("Unknown anatomy model"));
   if(ready(model))return Promise.resolve();
   if(!pending.has(model)){
     const request=Promise.resolve().then(()=>load(model)).then(()=>{if(!ready(model))throw Error("Missing artwork");}).finally(()=>pending.delete(model));
     pending.set(model,request);
   }
   return pending.get(model);
 };
}
const familyLoadAnatomy=familyAnatomyLoader(model=>new Promise((resolve,reject)=>{
 const script=document.createElement("script");
 script.src="./src/anatomy-"+model+".js";
 script.onload=()=>{script.remove();resolve();};
 script.onerror=()=>{script.remove();reject(Error("Artwork unavailable"));};
 document.head.append(script);
}),model=>!!window.SytoAtelierAnatomy?.[model]);
function atelierAnatomyModel(){
  return atelierAnatomyGender||(S.person?.sex==="f"?"female":"male");
}
function atelierMuscleFigure(side,active="",secondary=[]){
  const assets=window.SytoAtelierAnatomy?.[atelierAnatomyModel()];
  if(!assets)return "";
  const theme=S.view?.theme==="dark"||(S.view?.theme!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light";
  const main=atelierAnatomyGroups[active]||[],other=secondary.flatMap(k=>atelierAnatomyGroups[k]||[]);
  const paths=assets.regions.filter(r=>r.side===side&&(main.includes(r.group)||other.includes(r.group))).map(r=>`<path class="atelier-anatomy-highlight ${main.includes(r.group)?"is-primary":"is-secondary"}" d="${r.d}" transform="translate(${r.x} ${r.y})"/>`).join("");
  return `<svg class="atelier-muscle-figure atelier-anatomy-art" viewBox="0 0 361.16 541.87" data-art-theme="${theme}" aria-hidden="true"><image width="361.16" height="541.87" href="${assets.images[side+"-"+theme]}"/>${paths}</svg>`;
}
function atelierMuscleFilter(){
  const quick=["",...Object.keys(Exercises.muscles)];
  return '<section class="atelier-exercise-map atelier-anatomy-map"><div class="atelier-anatomy-head"><div><b>Группы мышц</b><p class="muted">Выберите основную группу упражнения</p></div><div class="atelier-anatomy-model" role="group" aria-label="Анатомическая модель"><button type="button" data-atelier-anatomy-model="male" aria-pressed="'+(atelierAnatomyModel()==="male")+'">М</button><button type="button" data-atelier-anatomy-model="female" aria-pressed="'+(atelierAnatomyModel()==="female")+'">Ж</button></div></div><div class="atelier-map-art"><div><div id="atelier-muscle-front"></div><small>Спереди</small></div><div><div id="atelier-muscle-back"></div><small>Сзади</small></div></div><p id="atelier-anatomy-note" class="muted" role="status">Выберите группу для подсветки.</p><div class="atelier-muscle-chips">'+quick.map(k=>'<button type="button" data-atelier-muscle="'+k+'" aria-pressed="'+(k==="")+'">'+esc(k?Exercises.muscles[k]:"Все")+'</button>').join("")+'</div></section>';
}
function atelierSyncMuscleFilter(){
  const value=$("#athlete-muscle")?.value||"";
  const front=$("#atelier-muscle-front"),back=$("#atelier-muscle-back"),note=$("#atelier-anatomy-note");
  const model=atelierAnatomyModel(),key=model+"/"+value+"/"+(S.view?.theme||"system")+"/"+matchMedia("(prefers-color-scheme: dark)").matches;
  const map=front?.closest(".atelier-anatomy-map");
  if(map&&window.SytoAtelierAnatomy?.[model]){
    delete map.dataset.loadingModel;delete map.dataset.failedModel;
    for(const [node,side] of [[front,"front"],[back,"back"]])if(node&&node.dataset.artKey!==key){node.innerHTML=atelierMuscleFigure(side,value);node.dataset.artKey=key;}
    if(note)note.textContent=!value?"Выберите группу для подсветки.":atelierAnatomyGroups[value]?"Основная группа: "+Exercises.muscles[value]:"Для этой группы отдельной подсветки пока нет; фильтр работает.";
  }else if(map){
    for(const node of [front,back])if(node){node.replaceChildren();delete node.dataset.artKey;}
    if(map.dataset.failedModel!==model&&map.dataset.loadingModel!==model){
      map.dataset.loadingModel=model;
      if(note)note.textContent="Загружаем иллюстрацию. Фильтры уже доступны.";
      const stillHere=()=>map.isConnected&&$("#sheet").open&&$("#atelier-muscle-front")===front&&atelierAnatomyModel()===model;
      familyLoadAnatomy(model).then(()=>{
        if(stillHere())atelierSyncMuscleFilter();
      }).catch(()=>{
        if(!stillHere())return;
        delete map.dataset.loadingModel;map.dataset.failedModel=model;
        if(note){note.textContent="Иллюстрация недоступна. Поиск и фильтры работают. ";const retry=document.createElement("button");retry.type="button";retry.className="btn plain";retry.textContent="Повторить";retry.onclick=()=>{delete map.dataset.failedModel;atelierSyncMuscleFilter();};note.append(retry);}
      });
    }
  }
  document.querySelectorAll("[data-atelier-muscle]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.atelierMuscle===value)));
  document.querySelectorAll("[data-atelier-anatomy-model]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.atelierAnatomyModel===atelierAnatomyModel())));
}
document.addEventListener("click",e=>{
  const model=e.target.closest("[data-atelier-anatomy-model]");
  if(model&&["male","female"].includes(model.dataset.atelierAnatomyModel)){atelierAnatomyGender=model.dataset.atelierAnatomyModel;atelierSyncMuscleFilter();return;}
  const b=e.target.closest("[data-atelier-muscle]"),select=$("#athlete-muscle");
  if(!b||!select)return;
  const value=b.dataset.atelierMuscle;
  if(value!==""&&!Object.hasOwn(Exercises.muscles,value))return;
  select.value=value;exerciseOffset=0;drawExerciseBrowser();
});
function showExerciseBrowser(context = "browse", index = -1) {
  liveReturn = context;
  choiceIndex = index;
  exerciseOffset = 0;
  openSheet(
    index >= 0 ? "Замена упражнения" : "Библиотека упражнений",
    `
    <label class="atelier-search-label"><span>Поиск упражнения</span><span class="atelier-search-input"><input id="athlete-search" type="search" placeholder="Например, жим лёжа"></span></label>${atelierMuscleFilter()}<details class="atelier-exercise-filters"><summary>Оборудование, библиотека и другие фильтры</summary>
    <label>Библиотека<select id="athlete-source"><option value="curated">СЫТО PRO · русские описания</option><option value="reference">Free Exercise DB · расширенный справочник</option></select></label>
    <p class="muted">Внешний справочник содержит варианты, которые могут совпадать с основной базой. Часть карточек доступна только для просмотра.</p>
    <div class="grid"><label>Оборудование<select id="athlete-gear">${athleteOptions({ "": "Всё", ...Exercises.equipment }, "")}</select></label>
    <label>Основные мышцы<select id="athlete-muscle">${athleteOptions({ "": "Все", ...Exercises.muscles }, "")}</select></label></div>
    <div class="row wrap"><label class="atelier-switch-row"><span class="atelier-switch-copy"><b>Избранное</b></span><input class="atelier-switch" type="checkbox" role="switch" id="athlete-favorites"><span class="atelier-switch-track" aria-hidden="true"></span></label>${index >= 0 ? '<label class="atelier-switch-row"><span class="atelier-switch-copy"><b>Похожие движения</b></span><input class="atelier-switch" type="checkbox" role="switch" id="athlete-related" checked><span class="atelier-switch-track" aria-hidden="true"></span></label>' : ""}</div></details><button class="btn plain" data-action="athlete-custom">Своё упражнение</button>
    ${context === "workout" ? '<button class="btn plain" data-action="athlete-back-live">Вернуться к тренировке</button>' : ""}
    <p class="muted" id="athlete-match-count" role="status"></p><div id="athlete-exercises"></div>`,
  );
  drawExerciseBrowser();
}
function drawExerciseBrowser() {
  const list = $("#athlete-exercises");
  if (!list) return;
  atelierSyncMuscleFilter();
  const a = Athlete.state(S),
    all = Exercises.search("", { custom: a.custom });
  let hits = Exercises.search($("#athlete-search").value, {
    custom: a.custom,
    source: $("#athlete-source").value,
    gear: $("#athlete-gear").value,
    primary: $("#athlete-muscle").value,
    favorites: $("#athlete-favorites").checked ? a.favorites : null,
  });
  const old = all.find(
    (e) => e.id === liveWorkout?.exercises[choiceIndex]?.exerciseId,
  );
  if ($("#athlete-related")?.checked && old) {
    const order=new Map(Exercises.related(old,{custom:a.custom}).map((e,i)=>[e.id,i]));
    hits=hits.filter(e=>order.has(e.id)).sort((x,y)=>order.get(x.id)-order.get(y.id));
  }
  if(old)hits=hits.filter(e=>e.id!==old.id);
  $("#athlete-match-count").textContent="Найдено: "+hits.length+(old&&$("#athlete-related")?.checked?" · то же движение, мышцы и единица учёта":"");
  const useCounts=new Map();
  for(const w of S.sport)for(const key of new Set((w.exercises||[]).map(e=>e.exerciseId)))useCounts.set(key,(useCounts.get(key)||0)+1);
  list.innerHTML =
    hits
      .slice(0, exerciseOffset + 25)
      .map((e) => {
        const uses=useCounts.get(e.id)||0;
        return `<article class="entry atelier-exercise-card"><div class="atelier-exercise-card-head"><div class="atelier-exercise-name"><b>${esc(e.name)}</b><small>${esc(Exercises.muscles[e.primary]||"Не классифицировано")} · ${esc(Exercises.equipment[e.gear]||"Другое оборудование")}</small></div><button class="iconbtn" data-action="athlete-star" data-id="${esc(e.id)}" aria-label="Избранное: ${esc(e.name)}" aria-pressed="${a.favorites.includes(e.id)}">${a.favorites.includes(e.id) ? "★" : "☆"}</button></div>
    <p class="muted">${e.unit==="seconds"?"Секунды":"Повторы"}${uses ? " · занятий: " + uses : ""}</p>${old&&e.loadMode!==old.loadMode?'<p class="notice">Другой способ учёта нагрузки. Вес нужно задать заново.</p>':""}
    ${e.reference?`<p class="muted">${esc(e.source)} · ${esc(({beginner:"Начальный",intermediate:"Средний",expert:"Продвинутый"})[e.level]||"")} · ${e.techniqueRu?"русская памятка":"техника на английском"}${e.originalName?" · "+esc(e.originalName):""}</p>`:e.source?`<p class="muted">${esc(e.source)}</p>`:""}<details><summary>Техника и варианты</summary><p>${esc(e.techniqueRu || e.technique || "Своё упражнение")}</p>${e.techniqueRu?`<p class="muted">Общая памятка по технике. Учитывайте свои возможности и ограничения.</p><details><summary>Инструкция на английском</summary><p style="white-space:pre-line">${esc(e.technique)}</p></details>`:""}<p class="muted">${Exercises.related(
      e,
    )
      .slice(0, 4)
      .map((x) => esc(x.name))
      .join(" · ")}</p></details>
    ${e.reference&&!e.eligible?'<p class="notice">Упражнение доступно для просмотра, но пока не для записи подходов.</p>':`<button class="btn secondary" data-action="${liveReturn === "workout" ? "athlete-pick" : "athlete-ex-history"}" data-id="${esc(e.id)}">${liveReturn === "workout" ? "Выбрать" : "История упражнения"}</button>`}</article>`;
      })
      .join("") || '<p class="empty">Упражнения не найдены.</p>';
  if (hits.length > exerciseOffset + 25)
    list.insertAdjacentHTML(
      "beforeend",
      '<button class="btn plain" data-action="athlete-ex-more">Показать ещё</button>',
    );
}
function createExerciseForm() {
  openSheet(
    "Своё упражнение",
    `<form id="athleteCustom"><label>Название<input name="name" required maxlength="120"></label><label>Другие названия<input name="alias" maxlength="120"></label><label>Оборудование<select name="gear">${athleteOptions(Exercises.equipment, "body")}</select></label>
    <label>Основная группа мышц<select name="primary">${athleteOptions(Exercises.muscles, "core")}</select></label><label>Вспомогательная группа<select name="secondary">${athleteOptions({ "": "Не указана", ...Exercises.muscles }, "")}</select></label>
    <div class="grid"><label>Единица<select name="unit">${athleteOptions({ reps: "Повторы", seconds: "Секунды" }, "reps")}</select></label><label>Как учитывать вес<select name="loadMode">${athleteOptions(Athlete.loadModes, "body")}</select></label></div><label>Тип нагрузки<select name="type">${athleteOptions({ strength: "Силовая", functional: "Функциональная" }, "strength")}</select></label><label>Техника<textarea name="technique" maxlength="500"></textarea></label><button class="btn full">Сохранить упражнение</button></form>`,
  );
}
function workoutReviewRows(draft){
 return draft.exercises.map(row=>({
   name:row.name,unit:row.unit,mode:row.mode,total:row.sets.length,
   sets:row.sets.map((s,i)=>({...s,index:i+1})).filter(s=>s.done===true&&Athlete.validSet(s))
 })).filter(row=>row.sets.length);
}
function workoutReviewCards(draft){
 return workoutReviewRows(draft).map(row=>'<section class="family-review-exercise"><div class="row between wrap"><b>'+esc(row.name)+'</b><small>'+row.sets.length+' / '+row.total+' подх.</small></div>'+row.sets.map(s=>{
   const load=row.mode==="body"?"Вес тела":(row.mode==="assist"?"Помощь ":row.mode==="added"?"+ ":"")+num(s.load,1)+" кг";
   return '<div class="family-review-set"><small>№ '+s.index+' · '+esc(Athlete.setKinds[s.kind])+'</small><b>'+num(s.reps)+(row.unit==="seconds"?" с":" повт.")+' · '+esc(load)+'</b></div>';
 }).join("")+'</section>').join("");
}
function showWorkoutReview() {
  const doneRows = Athlete.completed(liveWorkout);
  if (!doneRows.length) {
    notify("Отметьте хотя бы один выполненный подход.");
    return;
  }
  const all = liveWorkout.exercises.reduce(
    (total, e) => total + e.sets.length,
    0,
  );
  const completed = doneRows.reduce((total, e) => total + e.sets.length, 0);
  openSheet(
    "Итоги тренировки",
    `<form id="athleteFinish"><section class="family-workout-summary"><div><small>Упражнений</small><strong>${doneRows.length}</strong></div><div><small>Подходов</small><strong>${completed} / ${all}</strong></div></section>${completed<all?`<p class="notice" id="familyUnfinishedSets">Неотмеченные подходы (${all-completed}) не попадут в историю. Можно вернуться и завершить их.</p>`:""}<div class="family-review-list">${workoutReviewCards(liveWorkout)}</div>
    <label>Продолжительность, мин<input name="minutes" type="number" min="1" max="1440" required value="${Math.max(1, Math.min(1440, Math.round(Athlete.elapsed(liveWorkout, Date.now()) / 60000)))}"></label>
    <label>Ощущаемая тяжесть тренировки, RPE (необязательно)<input name="rpe" type="number" min="1" max="10" step="0.5"></label>
    <label>Вес тела для расчёта расхода калорий, кг<input name="kg" type="number" min="25" max="400" step="0.1" value="${latestAthleteWeight(liveWorkout.date) ?? ""}"></label>
    <label>Интенсивность<select name="intensity">${athleteOptions({ 0: "Лёгкая", 1: "Умеренная", 2: "Высокая" }, "1")}</select></label>
    <p class="notice">Расход калорий рассчитан приблизительно по длительности и интенсивности занятия. Цель питания автоматически не увеличивается.</p>
    <label>Сохранить также как шаблон<input name="template" maxlength="120" placeholder="Название шаблона"></label>
    <button class="btn full">Сохранить тренировку</button><button type="button" class="btn plain" data-action="athlete-back-live">Вернуться к подходам</button></form>`,
  );
}
function latestAthleteWeight(date) {
  return (
    S.weights
      .filter((w) => w.date <= date)
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1)?.kg ?? (date === today() ? S.person.weight : null)
  );
}
function athleteHistoryForm(w) {
  openSheet(
    "Подходы тренировки",
    `<form id="athleteHistory" data-id="${esc(w.id)}"><p>${esc(w.name)} · ${dateLabel(w.date)} · ${w.minutes} мин</p>
  ${w.exercises
    .map(
      (e, i) =>
        `<section class="entry"><h3>${esc(e.name)}</h3>${e.sets
          .map(
            (
              s,
              j,
            ) => `<div class="grid"><label>${e.unit === "seconds" ? "Секунды" : "Повторы"} · ${j + 1}<input required type="number" min="1" max="1000" name="reps-${i}-${j}" value="${s.reps}"></label>
    ${e.mode !== "body" ? `<label>Кг<input required type="number" min="0" max="1000" step="0.1" name="load-${i}-${j}" value="${s.load}"></label>` : ""}</div>`,
          )
          .join("")}</section>`,
    )
    .join("")}
  <p class="notice">Оценка энергозатрат останется такой, какой её записали при завершении занятия.</p><button class="btn full">Сохранить подходы</button><button type="button" class="btn danger" data-action="athlete-history-delete" data-id="${esc(w.id)}">Удалить тренировку</button></form>`,
  );
}

let lastQuickCompletion;
function nextSetControl() {
  const next = Athlete.progress(liveWorkout).next;
  return next ? $('#athlete-rows [data-ex-index="' + next.i + '"] [data-set-index="' + next.j + '"] [data-action="athlete-check"]') : null;
}

document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action^='athlete-']");
  if (!b) return;
  const action = b.dataset.action,
    key = b.dataset.id;
  const i = Number(b.closest("[data-ex-index]")?.dataset.exIndex),
    j = Number(b.closest("[data-set-index]")?.dataset.setIndex);
  const a = Athlete.state(S);
  const entry = () =>
    Exercises.search("", { custom: a.custom }).find((e) => e.id === key);
  if (action === "athlete-start") beginLive("Силовая тренировка");
  else if (action === "athlete-repeat") {
    const last = [...S.sport]
      .reverse()
      .filter((w) => w.date <= day && w.exercises?.length)
      .sort((x, y) => y.date.localeCompare(x.date))[0];
    if (last) beginLive(last.name, last.exercises);
    else notify("В истории пока нет силовых тренировок.");
  } else if (action === "athlete-template") {
    const t = a.templates.find((x) => x.id === key);
    if (t) beginLive(t.name, t.exercises);
  } else if (action === "athlete-library") showExerciseBrowser();
  else if (action === "athlete-back-live") showLive();
  else if (action === "athlete-add") showExerciseBrowser("workout");
  else if (action === "athlete-replace") {
    if(!liveWorkout.exercises[i].sets.some(s=>s.done)||confirm("Выполненные подходы останутся в тренировке. Остальные будут заменены новым упражнением без переноса веса. Продолжить?"))showExerciseBrowser("workout",i);
  }
  else if (action === "athlete-custom") createExerciseForm();
  else if (action === "athlete-ex-more") {
    exerciseOffset += 25;
    drawExerciseBrowser();
  } else if (action === "athlete-star" && entry()) {
    if (
      await change((s) => {
        const w = Athlete.writable(s);
        w.favorites = w.favorites.includes(key)
          ? w.favorites.filter((v) => v !== key)
          : [...w.favorites, key];
      })
    )
      drawExerciseBrowser();
  } else if (action === "athlete-pick" && entry()) {
    if (
      patchLive((d) => {
        if (choiceIndex >= 0)
          return Athlete.replaceExercise(d,choiceIndex,entry());
        else if (d.exercises.length < 50)
          d.exercises.push(Athlete.exerciseRow(entry()));
        else return false;
      }, false)
    )
      showLive();
  } else if (action === "athlete-remove") {
    if (
      !liveWorkout.exercises[i].sets.some((s) => s.done) ||
      confirm("Удалить упражнение с выполненными подходами?")
    )
      patchLive((d) => {
        d.exercises.splice(i, 1);
      });
  } else if (action === "athlete-up" || action === "athlete-down")
    patchLive((d) => {
      const other = action === "athlete-up" ? i - 1 : i + 1;
      if (other < 0 || other >= d.exercises.length) return false;
      [d.exercises[i], d.exercises[other]] = [
        d.exercises[other],
        d.exercises[i],
      ];
    });
  else if (action === "athlete-repeat-values") {
    if(!liveWorkout||liveWorkout.paused!==null)return;
    const row=liveWorkout.exercises[i],target=row?.sets[j];
    if(!target||target.done)return;
    let prior=null;
    for(const w of S.sport){
      if(w.date>liveWorkout.date)continue;
      for(const e of w.exercises||[]){
        if((e.exerciseId||"legacy:"+e.name)!==row.exerciseId||(e.mode||"implement")!==row.mode||(e.unit||"reps")!==row.unit)continue;
        if(!prior||prior.date<=w.date)prior={date:w.date,sets:e.sets};
      }
    }
    const v=athleteRepeatValues(row,j,prior);if(!v)return;
    patchLive(d=>{const s=d.exercises[i].sets[j];s.reps=v.reps;s.load=v.load;s.rpe=null;s.rir=null;});
  }
  else if(action==="athlete-range-save"){
    if(!liveWorkout||liveWorkout.paused!==null)return;
    const row=liveWorkout.exercises[i],section=b.closest(".family-range-editor");
    const lo=section?.querySelector('[data-family-range="min"]'),hi=section?.querySelector('[data-family-range="max"]');
    if(!row||!lo||!hi||!lo.value||!hi.value||!lo.validity.valid||!hi.validity.valid||!Athlete.validRepRange({min:Number(lo.value),max:Number(hi.value)})){notify("Диапазон: от 1 до 100 повторений, минимум не больше максимума.");return;}
    if(patchLive(d=>Athlete.setRepRange(d.exercises[i],Number(lo.value),Number(hi.value))))notify("Диапазон повторений сохранён.");
  }
  else if (action === "athlete-set-add")
    patchLive((d) => {
      const sets = d.exercises[i].sets;
      if (sets.length >= 100) return false;
      sets.push(Athlete.freshSet(sets.at(-1)));
    });
  else if (action === "athlete-set-remove"){
    if(!liveWorkout.exercises[i].sets[j].done||confirm("Удалить выполненный подход?"))patchLive((d) => {
      if (d.exercises[i].sets.length > 1) d.exercises[i].sets.splice(j, 1);
    });
  }
  else if (action === "athlete-next") {
    const control = nextSetControl();
    if (control) {
      control.focus({ preventScroll: true });
      control.closest("[data-set-index]").scrollIntoView({ block: "center", behavior: "auto" });
    }
  }
  else if (action === "athlete-check-next") {
    const control = nextSetControl();
    if (!control || liveWorkout.paused !== null) return;
    const time = performance.now();
    if (lastQuickCompletion?.id === liveWorkout.id && time - lastQuickCompletion.time < 450) return;
    const revision = liveWorkout.rev;
    control.click();
    if (liveWorkout.rev !== revision) lastQuickCompletion = { id: liveWorkout.id, time };
  }
  else if (action === "athlete-rest-more"||action==="athlete-rest-end")
    patchLive(d=>Athlete.adjustRest(d,action==="athlete-rest-more"?30:0,Date.now()),false)&&refreshLiveClock();
  else if (action === "athlete-check") {
    if(!validLiveInputs(b.closest("[data-set-index]")))return;
    patchLive((d) => {
      if (d.paused !== null) {
        notify("Сначала продолжите тренировку.");
        return false;
      }
      if (!Athlete.toggleSet(d, i, j, Date.now())) {
        notify("Введите повторы или время и вес подхода.");
        return false;
      }
    });
  }
  else if (action === "athlete-pause")
    patchLive((d) => Athlete.togglePause(d, Date.now()),false)&&refreshLiveClock();
  else if (action === "athlete-review") {
    if(validLiveInputs($("#athlete-rows")))showWorkoutReview();
  }
  else if (
    action === "athlete-discard" &&
    confirm("Удалить незавершённую тренировку?") &&
    persistLive(null, liveWorkout)
  )
    done("Черновик удалён");
  else if (
    action === "athlete-history-delete" &&
    confirm("Удалить тренировку?") &&
    (await change((s) => {
      s.sport = s.sport.filter((w) => w.id !== key);
    }))
  )
    done("Тренировка удалена");
  else if (
    action === "athlete-ex-history" &&
    entry() &&
    typeof openStrengthHistory === "function"
  )
    openStrengthHistory(entry());
});
// An invalid visible value must never be replaced by an older draft value
// during check/review. Optional empty inputs are valid; model checks required
// repetitions and load. A completed set must have valid visible values too.
function validLiveInputs(scope){
  if(!scope)return false;
  for(const field of scope.querySelectorAll('input[type="number"]')){
    const required=["reps","load"].includes(field.dataset.athleteValue);
    if(!field.validity.valid||(required&&field.value==="")){
      for(let detail=field.closest("details");detail;detail=detail.parentElement?.closest("details"))detail.open=true;
      field.focus();
      notify("Проверьте число в поле «"+field.getAttribute("aria-label")+"».");
      return false;
    }
  }
  return true;
}
function syncCompletedSetEditor(field){
  const row=field.closest("[data-set-index]"),ex=row?.closest("[data-ex-index]");
  const exercise=liveWorkout.exercises[Number(ex?.dataset.exIndex)],j=Number(row?.dataset.setIndex),set=exercise?.sets[j];
  const summary=row?.querySelector(".family-completed-set > summary");
  if(!set||!summary)return;
  summary.textContent=set.done?"✓ "+athleteCompletedSetLabel(exercise,set,j):"Подход "+(j+1)+" · уточните значения";
  row.classList.toggle("athlete-set-done",set.done);
  const button=row.querySelector('[data-action="athlete-check"]');
  if(button){button.setAttribute("aria-pressed",String(set.done));button.setAttribute("aria-label",(set.done?"Снять отметку с подхода":"Отметить подход")+" "+(j+1));}
}
function workoutInput(ev) {
  const t = ev.target;
  if (!$("#sheet").open) return;
  if (
    [
      "athlete-search",
      "athlete-gear",
      "athlete-muscle",
      "athlete-favorites",
      "athlete-related",
    ].includes(t.id)
  ) {
    exerciseOffset = 0;
    drawExerciseBrowser();
    return;
  }
  if (t.id === "athlete-name") {
    if(patchLive((d) => {d.name=t.value;},false)) {
      const summary=t.closest("details")?.querySelector("summary");
      if(summary)summary.textContent=(liveWorkout.name||"Тренировка")+" · "+dateLabel(liveWorkout.date);
    }
  }
  if (
    t.dataset.athleteValue === undefined &&
    t.dataset.athleteRow === undefined
  )
    return;
  if (t.type === "number" && t.value !== "" && !t.validity.valid) {
    // Invalid required numeric input invalidates the saved value rather than
    // silently preserving a completed set with old repetitions or load.
    if(["reps","load"].includes(t.dataset.athleteValue)){
      const i=Number(t.closest("[data-ex-index]").dataset.exIndex),j=Number(t.closest("[data-set-index]").dataset.setIndex);
      if(patchLive(d=>{const set=d.exercises[i].sets[j];set[t.dataset.athleteValue]=null;set.done=false;},false)){
        const button=t.closest("[data-set-index]").querySelector('[data-action="athlete-check"]');
        button.setAttribute("aria-pressed","false");
        button.closest(".athlete-set").classList.remove("athlete-set-done");
        syncCompletedSetEditor(t);refreshLiveClock();
      }
    }
    return;
  }
  const i = Number(t.closest("[data-ex-index]").dataset.exIndex);
  const updated=patchLive(
    (d) => {
      if (t.dataset.athleteRow !== undefined) {
        d.exercises[i][t.dataset.athleteRow] = t.value;
        if (t.dataset.athleteRow === "mode" && t.value === "body")
          d.exercises[i].sets.forEach((s) => {
            s.load = 0;
          });
        return;
      }
      const j = Number(t.closest("[data-set-index]").dataset.setIndex);
      const set = d.exercises[i].sets[j];
      set[t.dataset.athleteValue] =
        t.type === "number"
          ? t.value === ""
            ? null
            : Number(t.value)
          : t.value;
      if (set.done && !Athlete.validSet(set)) set.done = false;
    },
    t.dataset.athleteRow !== undefined || t.dataset.athleteValue === "kind",
  );
  if(updated&&t.isConnected){syncCompletedSetEditor(t);refreshLiveClock();}
}
document.addEventListener("input", workoutInput);
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (!["athleteCustom", "athleteFinish", "athleteHistory"].includes(f.id))
    return;
  ev.preventDefault();
  if (!f.reportValidity()) return;
  const d = Object.fromEntries(new FormData(f));
  if (f.id === "athleteCustom") {
    const e = {
      id: "custom-" + id(),
      name: d.name.trim(),
      aliases: d.alias.trim() ? [d.alias.trim()] : [],
      gear: d.gear,
      primary: d.primary,
      secondary: d.secondary ? [d.secondary] : [],
      unit: d.unit,
      loadMode: d.loadMode,
      technique: d.technique.trim(),
      type: d.type,
      movement: "",
    };
    if (
      await change((s) => {
        Athlete.writable(s).custom.push(e);
      })
    )
      showExerciseBrowser(liveReturn, choiceIndex);
  } else if (f.id === "athleteFinish") {
    const fresh = readLive();
    if (
      !fresh ||
      fresh.id !== liveWorkout.id ||
      fresh.rev !== liveWorkout.rev
    ) {
      notify("Черновик уже изменён. Откройте тренировку снова.");
      return;
    }
    const exercises = Athlete.completed(fresh),
      minutes = Number(d.minutes);
    const record = {
      id: fresh.id,
      date: fresh.date,
      name: fresh.name.trim() || "Силовая тренировка",
      minutes,
      sets: 0,
      reps: 0,
      load: 0,
      exercises,
      athlete: {
        version: 1,
        rpe: d.rpe ? Number(d.rpe) : null,
        slot: fresh.slot,
      },
      energy: Sport.snapshot(
        null,
        { ...d, type: "strength" },
        S.person.restricted ? null : S.person.age,
      ),
      details: Sport.activityDetails({ ...d, type: "strength" }),
    };
    if (
      await change((s) => {
        if (s.sport.some((w) => w.id === record.id)) return;
        s.sport.push(record);
        if (d.template.trim())
          Athlete.writable(s).templates.push({
            id: id(),
            name: d.template.trim(),
            exercises,
          });
      })
    ) {
      persistLive(null, fresh);
      done("Тренировка сохранена");
    }
  } else if (
    await change((s) => {
      const w = s.sport.find((x) => x.id === f.dataset.id);
      if (!w) return;
      w.exercises.forEach((e, i) =>
        e.sets.forEach((set, j) => {
          set.reps = Number(d["reps-" + i + "-" + j]);
          if (d["load-" + i + "-" + j] !== undefined)
            set.load = Number(d["load-" + i + "-" + j]);
        }),
      );
    })
  )
    done("Подходы сохранены");
});

function athletePerformanceText(w) {
  const d = w.details,
    p = Sport.performance(w),
    extras = d?.special || {};
  if (!d) return "";
  const parts = [];
  if (d.type === "hockey" && extras.kind)
    parts.push(extras.kind === "match" ? "матч" : "тренировка");
  if (p && ["run", "walk", "ski"].includes(d.type))
    parts.push(athleteTime(p.pace * 60000) + " мин/км");
  if (p && d.type === "bike") parts.push(num(p.speed, 1) + " км/ч");
  if (p && d.type === "swim")
    parts.push(athleteTime(p.pace * 6000) + " / 100 м");
  if (extras.ascent != null) parts.push("набор " + extras.ascent + " м");
  if (extras.power != null) parts.push(extras.power + " Вт");
  if (extras.pulse != null) parts.push("пульс " + extras.pulse);
  if (extras.lengths != null) parts.push("отрезков: " + extras.lengths);
  if (extras.intervals != null) parts.push("интервалов: " + extras.intervals);
  if (extras.goals != null) parts.push("голов: " + extras.goals);
  if (extras.assists != null) parts.push("передач: " + extras.assists);
  if (d.rpe != null) parts.push("RPE " + d.rpe);
  return parts.length ? " · " + parts.join(" · ") : "";
}

document.addEventListener("change",e=>{if(e.target.id==="athlete-source"){exerciseOffset=0;if($("#athlete-related"))$("#athlete-related").checked=false;drawExerciseBrowser();}});
