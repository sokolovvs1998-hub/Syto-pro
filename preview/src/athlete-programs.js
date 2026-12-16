"use strict";

const programWeekdays = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
];
const timePattern = "([01][0-9]|2[0-3]):[0-5][0-9]";
let athleteWeek = null;

function programSlots(date) {
  return Athlete.state(S).schedule.filter((s) => s.date === date);
}
function scheduledTraining(date) {
  return programSlots(date).filter((slot) => slot.template !== null);
}
function currentSlotStatus(slot){
 const a=Athlete.state(S);
 return Athlete.slotStatus(slot,a.templates,S.sport,readLive(),today());
}
function slotPreview(slot){
 const a=Athlete.state(S),status=currentSlotStatus(slot);
 const template=a.templates.find(t=>t.id===slot?.template);
 const saved=slot&&S.sport.find(w=>w.athlete?.slot===slot.id);
 if(!slot||(!template&&!saved))return;
 const program=a.programs.find(p=>p.id===slot.program),plan=saved?{rows:saved.exercises||[],light:false}:Athlete.plannedRows(template.exercises,slot,program);
 const count=plan.rows.reduce((n,e)=>n+e.sets.length,0);
 const captions={ready:"Можно начать",future:"Запланировано",active:"Тренировка в процессе",blocked:"Сначала завершите текущую тренировку",completed:"Занятие выполнено",missing:"Шаблон недоступен"};
 openSheet("План занятия",`<section class="family-slot-summary"><small>${esc(dateLabel(slot.date))}${slot.time?" · "+esc(slot.time):""}</small><h3>${esc(saved?.name||template.name)}</h3><p>${plan.rows.length} упр. · ${count} подх.</p><small>${captions[status]}${saved?" · фактические подходы "+dateLabel(saved.date):""}</small></section>
 ${plan.light?'<p class="notice">Облегчённая неделя: количество рабочих подходов уменьшено. Проверьте вес самостоятельно.</p>':""}
 <div class="family-slot-exercises">${plan.rows.map(row=>`<section class="family-review-exercise"><b>${esc(row.name)}</b><small>${row.sets.length} подх. · ${esc(Athlete.loadModes[row.mode])}</small>${row.sets.map((s,i)=>`<div class="family-review-set"><small>№ ${i+1} · ${esc(Athlete.setKinds[s.kind])}</small><b>${s.reps} ${row.unit==="seconds"?"с":"повт."}${row.mode==="body"?"":s.load>0?" · "+num(s.load,1)+" кг":" · вес уточнить"}</b></div>`).join("")}</section>`).join("")}</div>
 ${["ready","active"].includes(status)?`<button class="btn full" data-action="athlete-slot-start" data-id="${esc(slot.id)}">${status==="active"?"Продолжить тренировку":"Начать тренировку"}</button>`:""}
 <button class="btn plain full" data-action="close">К календарю</button>`);
}
function programCycleCard(program){
 const a=Athlete.state(S),r=Athlete.programProgress(program,a.schedule,S.sport,a.templates,today(),readLive());
 if(!r)return "";
 const total=r.total,progress=total.planned?Math.round(total.completed/total.planned*100):0;
 const next=r.next&&a.templates.find(t=>t.id===r.next.template);
 return '<section class="entry family-cycle-card"><div class="row between"><b>'+esc(program.name)+'</b><small>'+program.weeks+' нед.</small></div><div class="row between"><span class="muted">'+(r.currentWeek?"Неделя "+r.currentWeek+" из "+program.weeks:today()<program.start?"Цикл ещё не начался":"Календарный цикл завершён")+'</span><strong>'+progress+'%</strong></div><progress max="'+Math.max(1,total.planned)+'" value="'+total.completed+'" aria-label="Выполнено занятий цикла"></progress><p class="muted">Выполнено '+total.completed+'/'+total.planned+' · в процессе '+total.active+' · пропущено '+total.overdue+(total.unavailable?' · шаблон недоступен '+total.unavailable:'')+'</p><details><summary>Прогресс по неделям</summary>'+r.weeks.map(w=>'<div class="family-cycle-week"><span>Нед. '+w.week+(w.light?' · облегч.':'')+'</span><progress max="'+Math.max(1,w.planned)+'" value="'+w.completed+'" aria-label="Неделя '+w.week+'"></progress><b>'+w.completed+'/'+w.planned+'</b></div>').join("")+(r.outside.planned?'<p class="muted">Вне текущих недель: '+r.outside.completed+'/'+r.outside.planned+' занятий.</p>':"")+'</details>'+(next?'<button class="btn secondary full" data-action="athlete-slot-preview" data-id="'+esc(r.next.id)+'">'+(r.next.status==="overdue"?"Невыполненное занятие":"Ближайшее занятие")+' · '+esc(dateLabel(r.next.date))+'</button>':"")+'<button class="btn plain full" data-action="athlete-program-edit" data-id="'+esc(program.id)+'">Изменить программу</button></section>';
}
function athleteCalendar() {
  const a=Athlete.state(S),week=monday(athleteWeek||day),dates=Array.from({length:7},(_,i)=>shift(week,i));
  const names=new Map(a.templates.map(t=>[t.id,t.name])),programs=new Map(a.programs.map(p=>[p.id,p])),finished=new Set(S.sport.map(w=>w.athlete?.slot).filter(Boolean));
  const slots=dates.map(date=>({date,entries:programSlots(date)}));
  const scheduled=slots.flatMap(x=>x.entries).filter(s=>s.template),done=scheduled.filter(s=>finished.has(s.id)).length;
  return `<section class="card atelier-program-card"><div class="atelier-program-title"><div><small>Ваш план</small><h2>${orbitEnabled()?"Программа на неделю":"Программы и календарь"}</h2></div><button class="iconbtn" data-action="athlete-program-new" aria-label="Создать программу">${icon("plus")}</button></div>
    <div class="atelier-program-week"><button class="iconbtn" data-action="athlete-week-prev" aria-label="Предыдущая неделя">‹</button><b>${dateLabel(dates[0])} — ${dateLabel(dates[6])}</b><button class="iconbtn" data-action="athlete-week-next" aria-label="Следующая неделя">›</button></div>
    <div class="atelier-program-strip" aria-label="Расписание недели">${slots.map(({date,entries},i)=>`<button type="button" data-atelier-program-date="${date}" aria-label="${programWeekdays[i]}, ${dateLabel(date)}, занятий: ${entries.filter(s=>s.template).length}" ${date===today()?'aria-current="date"':""}><small>${programWeekdays[i].slice(0,2)}</small><b>${Number(date.slice(-2))}</b>${orbitEnabled()?`<span class="orbit-program-day-caption">${entries.some(s=>s.template&&finished.has(s.id))?"✓":entries.some(s=>s.template)?"План":"—"}</span>`:""}<i class="${entries.some(s=>s.template&&!finished.has(s.id))?"planned":entries.some(s=>s.template&&finished.has(s.id))?"done":""}"></i></button>`).join("")}</div>
    <button type="button" class="btn plain full" data-action="athlete-week-today">Текущая неделя</button><div class="atelier-program-progress"><span>Выполнено занятий</span><b>${done} / ${scheduled.length}</b></div>${scheduled.length?`<progress max="${scheduled.length}" value="${done}" aria-label="Выполнено занятий недели"></progress>`:""}
    <div class="atelier-program-days">${slots.map(({date,entries},i)=>`<div class="atelier-program-day" data-atelier-program-row="${date}"><div class="atelier-program-day-label"><b>${programWeekdays[i]}</b><small>${dateLabel(date)}</small></div><div class="atelier-program-day-content">${entries.map(s=>{
      const p=programs.get(s.program),complete=finished.has(s.id),light=Boolean(s.template&&p?.cycle?.lightWeeks.includes(s.cycleWeek??Athlete.cycleWeek(p,s.date))),status=currentSlotStatus(s);
      return `<div class="atelier-program-slot"><b>${esc(names.get(s.template)||(s.template?"Шаблон удалён":"День отдыха"))}</b><small>${[s.time,complete?"Выполнено":"",light?"Облегчённая неделя":"",p?.name||"Программа"].filter(Boolean).map(esc).join(" · ")}</small><div class="row wrap">${s.template&&names.has(s.template)?'<button class="btn secondary" data-action="athlete-slot-preview" data-id="'+esc(s.id)+'">Посмотреть</button>':""}${["ready","active"].includes(status)?'<button class="btn secondary" data-action="athlete-slot-start" data-id="'+esc(s.id)+'">'+(status==="active"?"Продолжить":"Начать")+'</button>':""}${["ready","future","blocked"].includes(status)?'<button class="btn plain" data-action="athlete-slot-move" data-id="'+esc(s.id)+'">Перенести</button>':""}</div></div>`;
    }).join("")||'<small class="muted">Нет плана</small>'}</div></div>`).join("")}</div>
    <div class="atelier-program-actions"><button class="btn secondary" data-action="athlete-preset-library">Готовые программы</button><button class="btn secondary" data-action="athlete-template-new">Создать шаблон</button></div>
    ${a.programs.length?`<details><summary>Мои программы · ${a.programs.length}</summary>${a.programs.map(programCycleCard).join("")}</details>`:""}</section>`;
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-atelier-program-date]");if(!b)return;
  const row=[...document.querySelectorAll("[data-atelier-program-row]")].find(x=>x.dataset.atelierProgramRow===b.dataset.atelierProgramDate);
  if(!row)return;
  row.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  if(typeof atelierMotion==="function")atelierMotion(row);
});
function presetLibrary(){
  openSheet("Готовые тренировочные программы", '<label>Найти программу<input id="athletePresetSearch" type="search" placeholder="Хоккей, гантели, бег…"></label>' + Athlete.programPresets().map(p=>`<section class="entry atelier-preset-card" data-preset-text="${esc(p.name+" "+p.level+" "+p.equipment)}"><h3>${esc(p.name)}</h3><p class="muted">${esc(p.level)} · ${esc(p.equipment)} · ${p.weeks} нед.</p><button class="btn secondary" data-action="athlete-preset-preview" data-id="${esc(p.id)}">Посмотреть программу</button></section>`).join("")+'<p class="notice">Это редактируемые примеры, а не персональное назначение нагрузки. Выбирайте посильный вариант.</p>');
}
document.addEventListener("input",event=>{
  if(event.target.id!=="athletePresetSearch")return;
  const words=C.normalize(event.target.value).split(" ").filter(Boolean);
  for(const entry of $("#sheetbody").querySelectorAll("[data-preset-text]")){
    const title=C.normalize(entry.dataset.presetText);
    entry.hidden=!words.every(word=>title.includes(word));
  }
});
function cycleFields(cycle){
  return `<details ${cycle?.lightWeeks?.length?"open":""}><summary>Облегчённые недели</summary><label>Номера недель через запятую<input name="lightWeeks" placeholder="Например, 4, 8" value="${esc((cycle?.lightWeeks||[]).join(", "))}"></label><label>Рабочие подходы от обычного объёма<select name="cycleVolume">${athleteOptions({"50":"50%","60":"60%","70":"70%","80":"80%"},String(cycle?.volume||60))}</select></label><p class="muted">По желанию. В эти недели уменьшается число рабочих подходов, исключаются интенсивные типы подходов; вес автоматически не меняется. Минимум один подход.</p></details>`;
}
function parseCycle(d,weeks){
  const raw=String(d.lightWeeks||"").trim();
  if(!raw)return {lightWeeks:[],volume:60};
  if(!/^\d+(?:\s*,\s*\d+)*$/.test(raw))return null;
  const cycle={lightWeeks:[...new Set(raw.split(",").map(Number))].sort((a,b)=>a-b),volume:Number(d.cycleVolume)};
  return Athlete.validCycle(cycle)&&cycle.lightWeeks.every(w=>w<=weeks)?cycle:null;
}
function presetForm(key){
  const p=Athlete.presetPreview(key);
  if(!p)return;
  const catalog=new Map(Exercises.exercises.map(e=>[e.id,e]));
  const start=monday(today());
  const nextStart=start<today()?shift(start,7):start;
  openSheet(p.name,`<form id="athletePreset" data-id="${esc(key)}">
    <p class="muted">${esc(p.level)} · ${esc(p.equipment)}</p>
    <p>${p.days.map((index,i)=>index===null?"":esc(programWeekdays[i])+": "+esc(p.sessions[index].name)).filter(Boolean).join(" · ")}</p>
    ${p.sessions.map(t=>`<section class="entry"><h3>${esc(t.name)}</h3>${t.rows.map(([key,count,reps,rest])=>{const e=catalog.get(key);return `<p>${esc(e.name)} · ${count} × ${reps} ${e.unit==="seconds"?"с":"повт."} · отдых ${rest} с</p>`}).join("")}</section>`).join("")}
    <div class="grid"><label>Начало недели<input name="start" type="date" required min="${nextStart}" value="${nextStart}"></label><label>Недель<input name="weeks" type="number" min="1" max="52" required value="${p.weeks}"></label></div>
    ${cycleFields()}
    <p class="notice">Будут созданы отдельные шаблоны и расписание. Выберите подходящий рабочий вес самостоятельно. После добавления можно изменить упражнения и дни.</p>
    <button class="btn full" type="submit">Добавить в календарь</button><button class="btn plain" type="button" data-action="athlete-preset-library">К программам</button></form>`);
}
function programForm(p) {
  const a = Athlete.state(S);
  if (!a.templates.length) {
    notify("Сначала создайте хотя бы один шаблон.");
    templateForm();
    return;
  }
  const opts = {
    "": "Отдых",
    ...Object.fromEntries(a.templates.map((t) => [t.id, t.name])),
  };
  openSheet(
    p ? "Изменить программу" : "Новая программа",
    `<form id="athleteProgram" data-id="${esc(p?.id || "")}">
    <label>Название<input name="name" required maxlength="120" value="${esc(p?.name || "")}"></label>
    <label>Формат<select name="kind">${athleteOptions(Athlete.planKinds, p?.kind || "custom")}</select></label>
    <div class="grid"><label>Начало недели<input type="date" name="start" required value="${p?.start || monday(day)}"></label><label>Недель в цикле<input type="number" name="weeks" required min="1" max="52" value="${p?.weeks || 4}"></label></div>
    ${programWeekdays.map((label, i) => `<label>${label}<select name="day-${i}">${athleteOptions(opts, p?.days[i] || "")}</select></label>`).join("")}
    ${cycleFields(p?.cycle)}
    <p class="notice">Шаблоны повторяются каждую неделю цикла с понедельника. Прошедшие и выполненные занятия сохраняются в календаре.</p>
    <button class="btn full">Сохранить программу</button></form>`,
  );
}
let templateDraft = null;
function templateForm(old,copy=false) {
  templateDraft = structuredClone(old || { id: "", name: "", exercises: [] });
  if(copy){templateDraft.id="";templateDraft.name=(templateDraft.name+" — копия").slice(0,120);}
  templateDraft.exercises=templateDraft.exercises.map(Athlete.rowFromLegacy);
  openSheet(
    copy ? "Копия шаблона" : old ? "Изменить шаблон" : "Новый шаблон",
    `<form id="athleteTemplateForm"><label>Название<input name="name" required maxlength="120" value="${esc(templateDraft.name)}"></label>
    <label>Добавить упражнение<input id="athlete-template-query" type="search" placeholder="Например, присед"></label>
    <div id="athlete-template-results"></div><div id="athlete-template-rows"></div>
    <button class="btn full">Сохранить шаблон</button>
    ${old&&!copy ? '<button type="button" class="btn secondary full" data-action="athlete-template-copy">Создать копию</button><button type="button" class="btn danger" data-action="athlete-template-remove">Удалить шаблон</button>' : ""}</form>`,
  );
  drawTemplateRows();
}
function templateSetFields(e,s,j){
 const number=(key,label,min,max,step=1)=>'<label>'+label+'<input type="number" aria-label="'+label+'" data-template-set-prop="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" '+(key==="rest"?"":"required")+' value="'+(s[key]??"")+'"></label>';
 return '<div class="family-template-set" data-template-set-index="'+j+'"><div class="row between"><b>Подход '+(j+1)+'</b><button type="button" class="btn plain" data-action="athlete-template-set-remove" '+(e.sets.length===1?"disabled":"")+' aria-label="Удалить подход '+(j+1)+'">×</button></div><label>Тип подхода<select data-template-set-prop="kind">'+athleteOptions(Athlete.setKinds,s.kind)+'</select></label><div class="grid">'+number("reps",e.unit==="seconds"?"Секунды":"Повторы",1,1000)+(e.mode==="body"?"":number("load","Вес, кг",0,1000,.1))+number("rest","Отдых, с",0,3600)+'</div></div>';
}
function drawTemplateRows(){
 const root=$("#athlete-template-rows");
 const opened=new Set([...root.querySelectorAll("details[open]")].map(x=>x.closest("[data-template-index]")?.dataset.templateIndex));
 root.innerHTML=templateDraft.exercises.map((e,i)=>'<section class="entry family-template-exercise" data-template-index="'+i+'"><div class="row between"><strong>'+esc(e.name)+'</strong><small class="muted">'+e.sets.length+' подх.</small></div><div class="row wrap"><button type="button" class="iconbtn" data-action="athlete-template-up" aria-label="Поднять упражнение" '+(i===0?"disabled":"")+'>↑</button><button type="button" class="iconbtn" data-action="athlete-template-down" aria-label="Опустить упражнение" '+(i===templateDraft.exercises.length-1?"disabled":"")+'>↓</button><button type="button" class="btn plain" data-action="athlete-template-row-remove">Убрать</button></div><label>Группа суперсета<select data-template-row-prop="group">'+athleteOptions({"":"Нет",A:"A",B:"B",C:"C",D:"D"},e.group)+'</select></label>'+
 (e.unit==="reps"?'<div class="grid"><label>Диапазон от<input type="number" min="1" max="100" required data-rep-bound="min" value="'+Athlete.repRange(e).min+'"></label><label>Диапазон до<input type="number" min="1" max="100" required data-rep-bound="max" value="'+Athlete.repRange(e).max+'"></label></div>':"")+
 '<details class="family-template-sets" '+(opened.has(String(i))||templateDraft.exercises.length===1?"open":"")+'><summary>Подходы · '+e.sets.length+'</summary>'+e.sets.map((s,j)=>templateSetFields(e,s,j)).join("")+'<button type="button" class="btn secondary full" data-action="athlete-template-set-add" '+(e.sets.length>=100?"disabled":"")+'>Добавить подход</button></details></section>').join("")||'<p class="empty">Выберите упражнения для шаблона.</p>';
}
function templateFieldsValid(){
 const root=$("#athlete-template-rows");if(!root)return false;
 for(const field of root.querySelectorAll("input,select")){
   if(!field.checkValidity()){const detail=field.closest("details");if(detail)detail.open=true;field.reportValidity();return false;}
 }
 for(const el of root.querySelectorAll("[data-template-index]")){
   const row=templateDraft.exercises[Number(el.dataset.templateIndex)];
   if(row.unit==="reps"&&!Athlete.validRepRange({min:Number(el.querySelector("[data-rep-bound=min]").value),max:Number(el.querySelector("[data-rep-bound=max]").value)})){notify("Проверьте диапазон повторений.");return false;}
 }
 return true;
}
function templateSearch() {
  const query = $("#athlete-template-query").value.trim();
  $("#athlete-template-results").innerHTML =
    query.length >= 2
      ? Exercises.search(query, { custom: Athlete.state(S).custom })
          .slice(0, 8)
          .map(
            (e) =>
              `<button class="btn plain" type="button" data-action="athlete-template-pick" data-id="${esc(e.id)}">${esc(e.name)}</button>`,
          )
          .join("") || '<p class="empty">Упражнения не найдены.</p>'
      : "";
}
function familyProgressionEvidence(rows,unit,mode){
 if(!rows.length)return '<p class="muted">Нет подтверждённых обычных рабочих подходов для сравнения.</p>';
 return '<div class="family-progression-evidence"><h4>На чём основана подсказка</h4>'+rows.map(r=>'<div class="family-progression-day"><b>'+esc(dateLabel(r.date))+'</b><span>'+r.count+' подх. · '+num(r.total)+(unit==="seconds"?" с":" повт.")+(mode==="body"?" · вес тела":" · "+num(r.loadMin,1)+(r.loadMin===r.loadMax?"":"–"+num(r.loadMax,1))+" кг")+'</span><small>Усилие записано: '+r.effort+'/'+r.count+(r.hard?" · близко к отказу: "+r.hard:"")+(r.atTarget===null?"":" · верхняя граница: "+r.atTarget+"/"+r.count)+'</small></div>').join("")+'</div>';
}
function progressionCard(result,unit){
  return `<section class="entry"><h3>Ориентир для следующей тренировки</h3><b>${esc(result.title)}</b><p>${esc(result.reason)}</p><p class="muted">${result.lastDate?"Последняя запись: "+dateLabel(result.lastDate)+" · ":""}${result.dates||0} дн. с рабочими подходами${unit==="reps"?" · ориентир "+result.min+"–"+result.max+" повт.":""}. Это подсказка, не назначение веса.</p></section>`;
}
function strengthRecordCards(records,mode,unit){
  const weightLabel=mode==="added"?"Максимальный доп. вес":"Максимальный рабочий вес";
  const repLabel=unit==="seconds"?"Лучшее время подхода":"Максимум повторений";
  const card=(label,record,suffix)=>'<div class="family-strength-record"><small>'+label+'</small><strong>'+(record?num(record.value,1)+' <small>'+suffix+'</small>':"—")+'</strong><span>'+(record?esc(dateLabel(record.date)):"Нет подтверждённых данных")+'</span></div>';
  return '<div class="family-strength-records">'+(records.metric==="kg"?card(weightLabel,records.bestLoad,"кг"):"")+card(repLabel,records.bestReps,unit==="seconds"?"с":"повт.")+'</div>';
}
function strengthTrend(records){
 const daily=records.daily,scale=Math.max(1,...daily.map(p=>p.value));
 const unit=records.metric==="kg"?"кг":records.metric==="seconds"?"с":"повт.";
 if(!daily.length)return "";
 return '<section class="family-strength-trend"><h3>Динамика результатов</h3><p class="muted">'+(records.metric==="kg"?"Максимальный вес":"Лучший результат подхода")+' за каждую дату · '+daily.length+' дн.</p>'+daily.map(p=>'<div class="family-strength-point"><span>'+esc(dateLabel(p.date))+'</span><div class="family-track" aria-hidden="true"><i style="width:'+p.value/scale*100+'%"></i></div><b>'+num(p.value,1)+' '+unit+'</b></div>').join("")+'</section>';
}
function familyGoalTargetText(g){
 const amount=num(g.reps)+(g.unit==="seconds"?" с":" повт.");
 return amount+(g.mode==="body"?" · вес тела":g.mode==="assist"?" · помощь не более "+num(g.load,1)+" кг":g.mode==="added"?" · доп. вес от "+num(g.load,1)+" кг":" · вес от "+num(g.load,1)+" кг");
}
function familyGoalProgressText(g,r){
 if(!r||!r.observations)return "Пока нет подтверждённых рабочих подходов.";
 const unit=g.unit==="seconds"?" с":" повт.";
 const achieved=r.achieved?"Цель достигнута "+dateLabel(r.achieved.date):"Цель ещё не достигнута";
 const best=r.bestReps?"Лучший результат при целевой нагрузке: "+num(r.bestReps.reps)+unit+" · "+dateLabel(r.bestReps.date):"Нет подходов при целевой нагрузке.";
 return achieved+". "+best;
}
function familyExerciseGoalForm(exercise,mode,asOf){
 const goal=Athlete.exerciseGoals(S).find(g=>g.exerciseId===exercise.id&&g.mode===mode&&g.unit===exercise.unit);
 const r=goal?Athlete.exerciseGoalProgress(goal,S.sport,asOf):null;
 return '<section class="entry family-exercise-goal"><h3>Личная цель</h3>'+(goal?'<b>'+esc(familyGoalTargetText(goal))+'</b><p class="muted">'+esc(familyGoalProgressText(goal,r))+'</p>'+(r?.ratio!=null?'<progress max="1" value="'+r.ratio+'" aria-label="Доля целевых повторений при целевой нагрузке"></progress>':'')+(r?.bestLoad?'<p class="muted">'+(mode==="assist"?"Минимальная помощь":"Лучший вес")+' при целевом числе повторений или времени: '+num(r.bestLoad.load,1)+' кг.</p>':''):"<p class=\"muted\">Задайте результат, который хотите выполнить за один подход.</p>")+
 '<form id="athleteGoalForm" data-id="'+esc(exercise.id)+'" data-mode="'+esc(mode)+'"><div class="grid"><label>'+(exercise.unit==="seconds"?"Цель, секунд":"Цель, повторений")+'<input name="reps" type="number" min="1" max="1000" step="1" required value="'+(goal?.reps??"")+'"></label>'+(mode==="body"?"":'<label>'+(mode==="assist"?"Помощь не более, кг":mode==="added"?"Доп. вес от, кг":"Вес от, кг")+'<input name="load" type="number" min="0" max="1000" step="0.1" required value="'+(goal?.load??"")+'"></label>')+'</div><button class="btn full" type="submit">Сохранить цель</button>'+(goal?'<button class="btn plain full" type="button" data-action="athlete-goal-remove" data-id="'+esc(exercise.id)+'" data-mode="'+esc(mode)+'">Удалить цель</button>':'')+'</form><p class="muted">Учитывается вся история обычных выполненных рабочих подходов по выбранную дату. Оба условия должны выполняться в одном подходе. Цель задаёте вы, приложение не назначает нагрузку.</p></section>';
}
function familyExerciseGoalsPanel(){
 const goals=Athlete.exerciseGoals(S),end=day>today()?today():day;
 const catalog=new Map(Exercises.search("",{custom:Athlete.state(S).custom}).map(e=>[e.id,e]));
 return '<section class="card family-exercise-goals"><h2>Мои спортивные цели</h2><p class="muted">Результаты по '+esc(dateLabel(end))+'</p>'+(goals.length?goals.map(g=>{const r=Athlete.exerciseGoalProgress(g,S.sport,end);return '<div class="family-goal-item"><b>'+esc(g.name)+'</b><span>'+esc(familyGoalTargetText(g))+'</span><small>'+esc(familyGoalProgressText(g,r))+'</small>'+(r?.ratio!=null?'<progress max="1" value="'+r.ratio+'" aria-label="Прогресс цели"></progress>':'')+(catalog.has(g.exerciseId)?'<button type="button" class="btn secondary full" data-action="athlete-goal-open" data-id="'+esc(g.exerciseId)+'" data-mode="'+esc(g.mode)+'">История и цель</button>':'<button type="button" class="btn plain full" data-action="athlete-goal-remove" data-id="'+esc(g.exerciseId)+'" data-mode="'+esc(g.mode)+'" data-unit="'+esc(g.unit)+'">Удалить цель недоступного упражнения</button>')+'</div>';}).join(""):'<p class="empty">Поставьте личную цель в истории любого упражнения.</p>')+'<button class="btn secondary full" data-action="athlete-library">Выбрать упражнение</button></section>';
}
function openStrengthHistory(exercise, mode = exercise.loadMode) {
  const asOf=day>today()?today():day;
  const rows = Athlete.history(S.sport, exercise.id, mode, exercise.unit).filter(row=>row.date<=asOf)
    .map(row=>({...row,sets:row.sets.filter(s=>s.done===true&&Athlete.validSet(s))})).filter(row=>row.sets.length);
  const stats = Athlete.stats(rows, mode, exercise.unit),records=Athlete.strengthRecords(rows,mode,exercise.unit,asOf);
  const advice=Athlete.progression(rows,{mode,unit:exercise.unit,asOf,recovery:familyHasModule("recovery")?Athlete.state(S).recovery:[]});
  openSheet(
    "История упражнения",
    `<h3>${esc(exercise.name)}</h3><label>Способ учёта веса<select id="athlete-strength-mode" data-id="${esc(exercise.id)}">${athleteOptions(Athlete.loadModes, mode)}</select></label>
    <p class="muted">Результаты по ${esc(dateLabel(asOf))} · только подтверждённые подходы без разминки в рекордах.</p>
    ${strengthRecordCards(records,mode,exercise.unit)}
    ${familyExerciseGoalForm(exercise,mode,asOf)}
    ${strengthTrend(records)}
    ${rows.length?`<p>Записей: ${stats.sessions} · подходов без разминки: ${records.sets}</p>
    ${stats.volume !== null&&records.sets? `<p>Суммарный объём · ${num(stats.volume, 1)} кг·повт.</p>` : ""}
    ${stats.estimate > 0 ? `<p class="muted">Расчётный максимум на одно повторение · ${num(stats.estimate, 1)} кг. Оценка Эпли по подходам до 10 повторов, не фактический рекорд.</p>` : ""}
    ${progressionCard(advice,exercise.unit)}
    ${familyProgressionEvidence(Athlete.progressionEvidence(rows,{mode,unit:exercise.unit,asOf}),exercise.unit,mode)}
    <h3>История подходов</h3>
    ${rows.slice(0,40).map(r=>`<div class="entry family-strength-history"><b>${dateLabel(r.date)}</b>${exerciseNutritionText(r.date)}<p class="muted">${r.sets.map(s=>`${s.reps} ${exercise.unit==="seconds"?"с":"повт."}${mode==="body"?" · вес тела":mode==="assist"?" · помощь "+num(s.load,1)+" кг":mode==="added"?" · доп. "+num(s.load,1)+" кг":" · "+num(s.load,1)+" кг"}${s.kind==="warmup"?" (разминка)":""}`).join(" / ")}</p></div>`).join("")}`:'<p class="empty">Нет подтверждённых подходов для этого упражнения и варианта нагрузки.</p>'}
    <button class="btn plain" data-action="athlete-library">К упражнениям</button>`,
  );
}
function exerciseNutritionText(date) {
  if (!familyHasModule("nutrition")||!completeDay(date)) return "";
  const coverage = Food.coverage(dayFood(date), daySupp(date));
  if (![coverage.k, coverage.p, coverage.c].every((c) => c.complete)) return "";
  return `<p class="muted">Подтверждённое питание в этот день · ${num(coverage.k.total)} ккал · Б ${num(coverage.p.total)} г · У ${num(coverage.c.total)} г</p>`;
}
let musclePeriod=7;
function athleteStrengthPanel() {
  const recovery=Array.from({length:musclePeriod},(_,i)=>typeof recoveryDay==="function"?recoveryDay(shift(day,-i)):Athlete.state(S).recovery.find(r=>r.date===shift(day,-i))||{date:shift(day,-i)});
  const a=Athlete.muscleAnalytics(S.sport,{end:day,days:musclePeriod,custom:Athlete.state(S).custom,recovery});
  if(!a)return "";
  const max=Math.max(1,...a.groups.map(g=>g.sets));
  const delta=(now,prev)=>now===prev?"без изменения":(now>prev?"+":"")+num(now-prev,1);
  const groupRows=a.groups.filter(g=>g.sets||g.timedSets||g.secondary||g.previous.sets||g.previous.timedSets).map(g=>`<section class="entry"><div class="row between wrap"><b>${esc(g.name)}</b><span>${g.sets} подх. · ${g.frequency} дн.</span></div>
    <meter min="0" max="${max}" value="${g.sets}" aria-label="Подходы: ${esc(g.name)}"></meter>
    <p class="muted">Предыдущий период: ${g.previous.sets} · изменение ${delta(g.sets,g.previous.sets)}${g.light?" · облегчённых "+g.light:""}</p>
    ${g.secondary?`<p class="muted">Вспомогательное участие: ${g.secondary} подх. · ${g.secondaryFrequency} дн. (оценка каталога)</p>`:""}
    ${g.timedSets?`<p>Упражнения на время: ${g.timedSets} подх. · ${num(g.seconds/60,1)} мин</p>`:""}
    ${g.weightedSets?`<p class="muted">Учтённый внешний объём: ${num(g.tonnage,1)} кг·повт. · ${g.weightedSets} подх.</p>`:""}</section>`).join("");
  const rows=a.timeline.map(t=>`<div class="entry"><b>${dateLabel(t.date)}</b><p>${t.sets} подх.${t.timedSets?" · "+t.timedSets+" на время":""}${t.sleep!==null?" · сон "+num(t.sleep,1)+" ч":""}${t.readiness!==null?" · готовность "+t.readiness+"/5":""}${t.fatigue!==null?" · усталость "+t.fatigue+"/5":""}</p></div>`).join("");
  const weeks=Array.from({length:a.days/7},(_,i)=>{const d=a.timeline.slice(i*7,i*7+7);return {start:d[0].date,end:d.at(-1).date,sets:d.reduce((n,t)=>n+t.sets,0),timedSets:d.reduce((n,t)=>n+t.timedSets,0)}});
  const weekMax=Math.max(1,...weeks.map(w=>w.sets));
  const t=a.totals;
  return `<section class="card" id="muscle-analytics"><h2>Нагрузка по мышцам</h2>
    <label>Период<select id="athlete-muscle-period">${athleteOptions({"7":"7 дней","14":"14 дней","28":"28 дней"},String(musclePeriod))}</select></label>
    <p class="muted">${dateLabel(a.start)} — ${dateLabel(a.end)} · сравнение с ${dateLabel(a.priorStart)} — ${dateLabel(a.priorEnd)}</p>
    <div class="grid"><div class="entry"><small>Подходы с повторениями</small><h3>${t.sets}</h3><small class="muted">Изменение: ${delta(t.sets,a.previous.sets)}</small></div><div class="entry"><small>Тренировочных дней</small><h3>${t.frequency}</h3><small class="muted">Занятий: ${a.sessions}</small></div><div class="entry"><small>Подходы на время</small><h3>${t.timedSets}</h3><small class="muted">${num(t.seconds/60,1)} мин</small></div><div class="entry"><small>Объём работы с весом</small><h3>${t.weightedSets?num(t.tonnage,1):"—"}</h3><small class="muted">кг·повт. · ${t.weightedSets} подх.</small></div></div>
    ${t.effortSets?`<p>Усилие записано: ${t.effortSets} рабочих подх. · близко к отказу: ${t.hardSets} (RIR 0–1 или RPE 9–10).</p>`:"<p class=\"muted\">Для рабочих подходов пока не указана субъективная тяжесть (RIR или RPE).</p>"}
    ${weeks.length>1?`<details><summary>Динамика по неделям</summary>${weeks.map(w=>`<div class="entry"><div class="row between"><span>${dateLabel(w.start)} — ${dateLabel(w.end)}</span><b>${w.sets}</b></div><meter min="0" max="${weekMax}" value="${w.sets}" aria-label="Подходы за неделю"></meter><small class="muted">На время: ${w.timedSets} подх.</small></div>`).join("")}</details>`:""}
    ${groupRows||'<p class="empty">В выбранном и предыдущем периодах нет подтверждённых подходов.</p>'}
    <details><summary>Нагрузка и восстановление по дням</summary>${rows}</details>
    <p class="notice">Учитываются отмеченные выполненные подходы без разминки. Основная группа берётся из сохранённой записи, вторичные мышцы — из справочника и не суммируются с прямыми подходами. Объём работы с весом не учитывает вес тела и противовес. Это описательная статистика, не оценка эффективности, безопасности или восстановления мышц.${a.skipped?" Пропущено неподтверждённых или несовместимых подходов: "+a.skipped+".":""}</p>
    <button class="btn secondary" data-action="athlete-library">Рекорды и история упражнений</button></section>`;
}
document.addEventListener("change",ev=>{
  if(ev.target.id==="athlete-muscle-period"&&[7,14,28].includes(Number(ev.target.value))){
    musclePeriod=Number(ev.target.value);
    const panel=document.getElementById("muscle-analytics");
    if(panel)panel.outerHTML=athleteStrengthPanel();
  }
});
function templateInput(ev){
 const t=ev.target;
 if(t.id==="athlete-template-query"){if(ev.type==="input")templateSearch();return;}
 const form=t.closest("#athleteTemplateForm"),el=t.closest("[data-template-index]");
 if(!form||!el||!templateDraft||!t.validity.valid)return;
 const row=templateDraft.exercises[Number(el.dataset.templateIndex)];
 if(!row)return;
 if(t.dataset.repBound&&t.value){
   row.repRange={...(row.repRange||Athlete.repRange(row)),[t.dataset.repBound]:Number(t.value)};
 }else if(t.dataset.templateRowProp==="group"&&["","A","B","C","D"].includes(t.value))row.group=t.value;
 else if(t.dataset.templateSetProp){
   const field=t.dataset.templateSetProp,index=Number(t.closest("[data-template-set-index]")?.dataset.templateSetIndex);
   if(field!=="rest"&&!t.value)return;
   Athlete.templateSetEdit(row,index,field,field==="kind"?t.value:t.value===""?null:Number(t.value));
 }
}
document.addEventListener("input",templateInput);
document.addEventListener("change",templateInput);
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.id !== "athlete-strength-mode") return;
  const exercise = Exercises.search("", {
    custom: Athlete.state(S).custom,
  }).find((e) => e.id === t.dataset.id);
  if (exercise) openStrengthHistory(exercise, t.value);
});
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action^='athlete-']");
  if (!b) return;
  const key = b.dataset.id,
    a = Athlete.state(S);
  switch (b.dataset.action) {
    case "athlete-goal-open": {
      const exercise=Exercises.search("",{custom:a.custom}).find(e=>e.id===key);
      if(exercise&&Object.hasOwn(Athlete.loadModes,b.dataset.mode))openStrengthHistory(exercise,b.dataset.mode);
      break;
    }
    case "athlete-goal-remove": {
      const exercise=Exercises.search("",{custom:a.custom}).find(e=>e.id===key);
      const goal=Athlete.exerciseGoals(S).find(g=>g.exerciseId===key&&g.mode===b.dataset.mode&&g.unit===(b.dataset.unit||exercise?.unit));
      if(!goal||!confirm("Удалить личную цель? История подходов сохранится."))break;
      if(await change(s=>{if(!Athlete.removeExerciseGoal(s,goal))throw Error("Goal no longer exists");})){
        if(exercise&&$("#sheet").open)openStrengthHistory(exercise,goal.mode);
        notify("Цель удалена.");
      }
      break;
    }
    case "athlete-week-today":
      athleteWeek=today();render();break;
    case "athlete-slot-preview":
      slotPreview(a.schedule.find(x=>x.id===key));break;
    case "athlete-week-prev":
    case "athlete-week-next":
      athleteWeek = shift(
        athleteWeek || day,
        b.dataset.action === "athlete-week-prev" ? -7 : 7,
      );
      render();
      break;
    case "athlete-template-new":
      templateForm();
      break;
    case "athlete-template-edit": {
      const t = a.templates.find((x) => x.id === key);
      if (t) templateForm(t);
      break;
    }
    case "athlete-template-copy": {
      if(!templateFieldsValid())break;
      const name=$("#athleteTemplateForm [name=name]").value.trim();
      templateForm({...templateDraft,name},true);break;
    }
    case "athlete-template-set-add":
    case "athlete-template-set-remove":
    case "athlete-template-up":
    case "athlete-template-down": {
      if(!templateFieldsValid())break;
      const index=Number(b.closest("[data-template-index]")?.dataset.templateIndex),row=templateDraft.exercises[index];
      if(!row)break;
      if(b.dataset.action==="athlete-template-set-add")Athlete.templateResize(row,row.sets.length+1);
      else if(b.dataset.action==="athlete-template-set-remove"){
        const j=Number(b.closest("[data-template-set-index]")?.dataset.templateSetIndex);
        if(row.sets.length>1&&Number.isInteger(j)&&row.sets[j])row.sets.splice(j,1);
      }else Athlete.templateMove(templateDraft.exercises,index,b.dataset.action==="athlete-template-up"?-1:1);
      drawTemplateRows();break;
    }
    case "athlete-template-pick": {
      if(!templateFieldsValid())break;
      const exercise = Exercises.search("", { custom: a.custom }).find(
        (e) => e.id === key,
      );
      if (exercise && templateDraft.exercises.length < 50)
        templateDraft.exercises.push(Athlete.exerciseRow(exercise));
      $("#athlete-template-query").value = "";
      templateSearch();
      drawTemplateRows();
      break;
    }
    case "athlete-template-row-remove":
      if(!templateFieldsValid())break;
      templateDraft.exercises.splice(
        Number(b.closest("[data-template-index]").dataset.templateIndex),
        1,
      );
      drawTemplateRows();
      break;
    case "athlete-template-remove":
      if (
        confirm("Удалить шаблон? История выполненных занятий сохранится.") &&
        (await change((s) => {
          const w = Athlete.writable(s);
          w.templates = w.templates.filter((t) => t.id !== templateDraft.id);
          w.programs.forEach((p) => {
            p.days = p.days.map((x) => (x === templateDraft.id ? null : x));
          });
        }))
      )
        done("Шаблон удалён");
      break;
    case "athlete-preset-library":
      presetLibrary();
      break;
    case "athlete-preset-preview":
      presetForm(key);
      break;
    case "athlete-program-new":
      programForm();
      break;
    case "athlete-program-edit": {
      const p = a.programs.find((x) => x.id === key);
      if (p) programForm(p);
      break;
    }
    case "athlete-slot-start": {
      const slot = a.schedule.find((x) => x.id === key),
        template = a.templates.find((x) => x.id === slot?.template);
      const status=currentSlotStatus(slot);
      if(status==="active"){showLive();break;}
      if(status!=="ready"){notify(status==="blocked"?"Сначала завершите текущую тренировку.":"Это занятие сейчас нельзя начать.");break;}
      if(template){
        const program=a.programs.find(p=>p.id===slot.program);
        const planned=Athlete.plannedRows(template.exercises,slot,program);
        if(planned.light&&!confirm("Облегчённая неделя: число подходов уменьшено, вес проверьте самостоятельно. Начать?"))break;
        beginLive(template.name,planned.rows,slot.id,slot.date);
      }
      break;
    }
    case "athlete-slot-move": {
      const slot = a.schedule.find((x) => x.id === key);
      if (!["ready","future","blocked"].includes(currentSlotStatus(slot))) break;
      openSheet(
        "Перенести занятие",
        `<form id="athleteMove" data-id="${esc(key)}"><label>Дата<input name="date" type="date" required value="${slot.date}"></label><label>Время (по желанию)<input name="time" type="time" value="${slot.time}"></label><button class="btn full">Сохранить</button></form>`,
      );
      break;
    }
  }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if(f.id==="athleteGoalForm"){
    ev.preventDefault();
    if(f.dataset.saving==="1"||!f.reportValidity())return;
    const exercise=Exercises.search("",{custom:Athlete.state(S).custom}).find(e=>e.id===f.dataset.id),mode=f.dataset.mode,d=Object.fromEntries(new FormData(f));
    if(!exercise)return;
    const goal={exerciseId:exercise.id,name:exercise.name,mode,unit:exercise.unit,reps:Number(d.reps),load:mode==="body"?null:Number(d.load)};
    if(!Athlete.validExerciseGoal(goal)){notify("Проверьте параметры цели.");return;}
    f.dataset.saving="1";const button=f.querySelector('button[type="submit"]');button.disabled=true;
    try{
      if(await change(s=>{if(!Athlete.putExerciseGoal(s,goal))throw Error("Exercise goal limit");})){
        if(f.isConnected&&$("#sheet").open)openStrengthHistory(exercise,mode);
        notify("Личная цель сохранена.");
      }
    }finally{if(f.isConnected){f.dataset.saving="";button.disabled=false;}}
    return;
  }
  if (!["athleteProgram", "athleteMove", "athleteTemplateForm", "athletePreset"].includes(f.id))
    return;
  ev.preventDefault();
  if (!f.reportValidity()) return;
  const d = Object.fromEntries(new FormData(f));
  if(f.id==="athletePreset"){
    if(f.dataset.saving==="1")return;
    if(!validDate(d.start)||d.start!==monday(d.start)||d.start<today()){
      notify("Выберите понедельник, который ещё не прошёл.");return;
    }
    const cycle=parseCycle(d,Number(d.weeks));
    if(!cycle){notify("Проверьте номера облегчённых недель.");return;}
    const plan=Athlete.instantiatePreset(f.dataset.id,{start:d.start,weeks:Number(d.weeks),makeId:id,shiftDate:shift,cycle});
    if(!plan||!Athlete.addPreset({athlete:Athlete.state(S)},plan,validDate)){
      notify("Не удалось добавить программу: проверьте сроки и лимит записей.");return;
    }
    f.dataset.saving="1";const button=f.querySelector('button[type="submit"]');button.disabled=true;
    try{
      if(await change(s=>{if(!Athlete.addPreset(s,plan,validDate))throw Error("Preset capacity");})){
        athleteWeek=plan.program.start;done("Программа добавлена");
      }
    }finally{if(f.isConnected){f.dataset.saving="";button.disabled=false;}}
    return;
  }
  if (f.id === "athleteMove") {
    const slot=Athlete.state(S).schedule.find(x=>x.id===f.dataset.id);
    if(!["ready","future","blocked"].includes(currentSlotStatus(slot))){notify("Занятие уже начато или выполнено.");return;}
    if (
      !validDate(d.date) ||
      (d.time && !new RegExp("^" + timePattern + "$").test(d.time))
    )
      return;
    if (
      await change((s) => {
        const x = Athlete.writable(s).schedule.find(
          (r) => r.id === f.dataset.id,
        );
        if (x) {
          const program=Athlete.writable(s).programs.find(p=>p.id===x.program);
          const week=x.cycleWeek??(program?Athlete.cycleWeek(program,x.date):null);
          if(week!==null)x.cycleWeek=week;
          x.date = d.date;
          x.time = d.time;
        }
      })
    )
      done("Занятие перенесено");
  } else if (f.id === "athleteTemplateForm") {
    if(!templateFieldsValid())return;
    if (!templateDraft.exercises.length) {
      notify("Выберите хотя бы одно упражнение.");
      return;
    }
    for(const el of f.querySelectorAll("[data-template-index]")){
      const row=templateDraft.exercises[Number(el.dataset.templateIndex)];
      if(row.unit!=="reps")continue;
      const range={min:Number(el.querySelector("[data-rep-bound=min]").value),max:Number(el.querySelector("[data-rep-bound=max]").value)};
      if(!Athlete.validRepRange(range)){notify("Проверьте диапазон повторений.");return;}
      row.repRange=range;
    }
    const next = {
      id: templateDraft.id || id(),
      name: d.name.trim(),
      exercises: templateDraft.exercises.map(Athlete.rowFromLegacy),
    };
    if (
      await change((s) => {
        const a = Athlete.writable(s);
        a.templates = a.templates.filter((x) => x.id !== next.id);
        a.templates.push(next);
      })
    )
      done("Шаблон сохранён");
  } else {
    if (!validDate(d.start)) return;
    const cycle=parseCycle(d,Number(d.weeks));
    if(!cycle){notify("Проверьте номера облегчённых недель.");return;}
    const p = {
      id: f.dataset.id || id(),
      cycle,
      name: d.name.trim(),
      kind: d.kind,
      start: monday(d.start),
      weeks: Number(d.weeks),
      days: programWeekdays.map((_, i) => d["day-" + i] || null),
    };
    if (!p.days.some(Boolean)) {
      notify("Добавьте тренировочный день.");
      return;
    }
    if (
      await change((s) => {
        const a = Athlete.writable(s);
        a.programs = a.programs.filter((x) => x.id !== p.id);
        a.programs.push(p);
        const active=typeof readLive==="function"?readLive():null;
        const doneSlots = new Set(
            s.sport.map((w) => w.athlete?.slot).filter(Boolean),
          ),
          editing = Boolean(f.dataset.id),
          cutoff = today();
        if(active?.slot)doneSlots.add(active.slot);
        a.schedule = a.schedule.filter(
          (x) => x.program !== p.id || x.date < cutoff || doneSlots.has(x.id),
        );
        for (let offset = 0; offset < p.weeks * 7; offset++) {
          const date = shift(p.start, offset);
          const template = p.days[offset % 7];
          if (
            (!editing || date >= cutoff) &&
            !a.schedule.some(
              (x) =>
                x.program === p.id && x.date === date && doneSlots.has(x.id),
            )
          )
            a.schedule.push({
              id: id(),
              date,
              program: p.id,
              template,
              time: "",
              cycleWeek: Math.floor(offset/7)+1,
            });
        }
      })
    ) {
      athleteWeek = p.start;
      done("Программа сохранена");
    }
  }
});
