"use strict";
const familyModules=[
 ["nutrition","Питание","Дневник, калории и нутриенты","food"],
 ["kitchen","Кухня","Рецепты и планирование меню","food"],
 ["athlete","Тренировки","Упражнения, программы и история","sport"],
 ["recovery","Восстановление","Сон и самочувствие","chart"],
 ["body","Тело","Вес, замеры и состав тела","chart"]
];
const familyModuleIds=familyModules.map(m=>m[0]);
const familyModuleKey="syto-workspace-modules-v1";
const familyModuleOrderKey="syto-workspace-order-v1";
function familyNormalizeOrder(raw){
 if(!Array.isArray(raw))return [...familyModuleIds];
 const known=[...new Set(raw.filter(id=>familyModuleIds.includes(id)))];
 return [...known,...familyModuleIds.filter(id=>!known.includes(id))];
}
function familyNormalizeModules(raw){
 if(!Array.isArray(raw)||!raw.length||raw.some(x=>!familyModuleIds.includes(x)))return [...familyModuleIds];
 return familyModuleIds.filter(x=>raw.includes(x));
}
const familyWorkspacePresets={
 full:["Все возможности",familyModuleIds],
 nutrition:["Только питание",["nutrition"]],
 kitchen:["Только кухня",["kitchen"]],
 athlete:["Только тренировки",["athlete"]],
 recovery:["Только восстановление",["recovery"]],
 body:["Только тело",["body"]],
 performance:["Спорт и восстановление",["athlete","recovery","body"]]
};
function familyPresetModules(id){
 return Object.hasOwn(familyWorkspacePresets,id)?[...familyWorkspacePresets[id][1]]:null;
}
function familyApplyPreset(form,id){
 const modules=familyPresetModules(id);
 if(!modules)return false;
 for(const key of familyModuleIds)form.elements[key].checked=modules.includes(key);
 return true;
}
let familyEnabledModules=[...familyModuleIds];
try{familyEnabledModules=familyNormalizeModules(JSON.parse(localStorage.getItem(familyModuleKey)));}catch{}
let familyModuleOrder=[...familyModuleIds];
try{familyModuleOrder=familyNormalizeOrder(JSON.parse(localStorage.getItem(familyModuleOrderKey)));}catch{}
function familyOrderedModules(enabled=familyEnabledModules,order=familyModuleOrder){return familyNormalizeOrder(order).filter(id=>enabled.includes(id));}
function familyCustomOrder(){return familyModuleOrder.some((id,i)=>id!==familyModuleIds[i]);}
function familyHasModule(id){return familyEnabledModules.includes(id);}
function familyFullWorkspace(){return familyEnabledModules.length===familyModuleIds.length;}
function familyModulePageAllowed(screen,enabled=familyEnabledModules){
 const has=k=>enabled.includes(k);
 return ["home","settings"].includes(screen)||(screen==="progress"&&enabled.some(k=>k!=="kitchen"))||(screen==="food"&&(has("nutrition")||has("kitchen")))||(screen==="planner"&&has("kitchen"))||(screen==="sport"&&has("athlete"));
}
function familyDefaultProgress(enabled=familyEnabledModules){
 const relevant=enabled.filter(id=>id!=="kitchen");
 const routes={nutrition:"progress-nutrition",athlete:"progress-sport",recovery:"progress-recovery",body:"progress-body"};
 return relevant.length===1?routes[relevant[0]]||"progress-comparison":"progress-comparison";
}
const familyModuleSections={
 "food-journal":"nutrition","food-nutrients":"nutrition","food-recipes":"kitchen",
 "progress-nutrition":"nutrition","progress-body":"body","progress-measurements":"body","progress-sport":"athlete","progress-recovery":"recovery"
};
function familyModuleSectionAllowed(key,enabled=familyEnabledModules){
 if(key==="progress-comparison")return enabled.some(x=>x!=="kitchen");
 if(key==="progress-report")return familyModuleIds.every(x=>enabled.includes(x));
 return !familyModuleSections[key]||enabled.includes(familyModuleSections[key]);
}
const familyChartModules={
 food:"nutrition",protein:"nutrition",fatIntake:"nutrition",carbs:"nutrition",fiber:"nutrition",
 weight:"body",fat:"body",waist:"body",workout:"athlete",sleep:"recovery",mood:"recovery",energy:"recovery"
};
const familyHealthMetricModules={
 weight:"body",fat:"body",waist:"body",hips:"body",chest:"body",arm:"body",fatMass:"body",leanMass:"body",
 workSets:"athlete",implementVolume:"athlete",addedVolume:"athlete",rpeLoad:"athlete",minutes:"athlete",activeEnergy:"athlete",sessions:"athlete",
 sleep:"recovery",quality:"recovery",feeling:"recovery",energy:"recovery",readiness:"recovery",fatigue:"recovery",soreness:"recovery",stress:"recovery",pulse:"recovery",
 imported_steps:"athlete",imported_distance:"athlete",imported_active:"athlete",imported_workout:"athlete",imported_weight:"body",imported_fat:"body",
 imported_sleep:"recovery",imported_heart:"recovery",imported_resting:"recovery",imported_hrv:"recovery"
};
function familyChartKeys(labels,enabled=familyEnabledModules){
 return Object.keys(labels).filter(k=>enabled.includes(familyChartModules[k]));
}
function familyHealthKeys(metrics,enabled=familyEnabledModules){
 return Object.entries(metrics).filter(([k,v])=>enabled.includes(v.nutrition?"nutrition":familyHealthMetricModules[k])).map(([k])=>k);
}
function familyMetricPair(keys,a,b){
 const first=keys.includes(a)?a:keys[0];
 return [first,keys.includes(b)&&b!==first?b:keys.find(k=>k!==first)??null];
}
function familyModuleSettings(){
 return '<section class="card signature-section family-module-settings" id="settings-modules" tabindex="-1"><h2>Моё рабочее пространство</h2><p class="muted">Выберите только нужные инструменты. Скрытие раздела не удаляет историю. Вернуть его можно в любой момент.</p><form id="familyModulesForm"><p class="muted">Быстрый выбор (можно изменить вручную)</p><div class="grid">'+Object.entries(familyWorkspacePresets).map(([id,[label]])=>'<button type="button" class="btn secondary" data-family-preset="'+id+'">'+esc(label)+'</button>').join("")+'</div><p class="muted">Порядок на главном экране</p><div class="family-module-order">'+familyOrderedModules(familyModuleIds).map(id=>{const [,,desc]=familyModules.find(m=>m[0]===id);return '<div class="family-module-order-row" data-module-order="'+id+'">'+atelierSwitch(id,familyModules.find(m=>m[0]===id)[1],desc,familyHasModule(id))+'<div class="family-order-actions"><button type="button" data-family-move="up" aria-label="Выше: '+esc(id)+'">↑</button><button type="button" data-family-move="down" aria-label="Ниже: '+esc(id)+'">↓</button></div></div>';}).join("")+'</div><button type="submit" class="btn full">Сохранить модули</button></form></section>';
}
function familyModuleHome(){
 const title=day===today()?"Сегодня":dateLabel(day);
 const tiles=new Map();
 if(familyHasModule("nutrition")){
  const t=recorded(day)?totals(day):null,g=goalsAt(day);
  tiles.set("nutrition",'<section class="family-module-nutrition">'+(orbitEnabled()?orbitEnergyCard(t,g,typeof homeStyle!=="undefined"?homeStyle:null):atelierEnergyRing(t,g))+'<div class="grid"><button class="btn full" data-action="addfood">Записать еду</button><button class="btn secondary" data-action="scan-direct">Штрихкод</button></div>'+everydayWater(day)+'</section>');
 }
 if(familyHasModule("kitchen"))tiles.set("kitchen",familyModuleTile("kitchen","Мои рецепты",num(S.recipes.length)+" рецептов","food","food-recipes")+'<button class="btn secondary full" data-action="open-planner">План питания</button>');
 if(familyHasModule("athlete"))tiles.set("athlete",familyModuleTile("athlete","Тренировки",daySport(day).length?num(daySport(day).length)+" зан.":"Нет записей","sport","sport-today")+'<button class="btn secondary full" data-action="athlete-start">Начать тренировку</button>');
 if(familyHasModule("recovery")){
   const v=orbitReading(day);
   tiles.set("recovery",'<button class="family-module-tile" data-action="family-recovery"><span class="family-module-symbol">☾</span><span><b>Сон и восстановление</b><small>'+esc(orbitSleepText(v.sleep))+'</small></span>'+icon("right")+'</button>');
 }
 if(familyHasModule("body")){
   const weight=byDate("weights",day)[0]?.kg;
   tiles.set("body",familyModuleTile("body","Вес и состав тела",weight==null?"Нет измерения за день":num(weight,1)+" кг","progress","progress-body")+'<button class="btn secondary full" data-action="weight">Записать вес</button>');
 }
 return '<div class="orbit-screen family-module-home"><section class="orbit-day-control"><div class="row between"><h1>'+esc(title)+'</h1>'+(day!==today()?'<button class="btn secondary" data-action="today">К сегодняшнему дню</button>':"")+'</div>'+adaptiveWeek(true)+'</section>'+familyOrderedModules().map(id=>tiles.get(id)).filter(Boolean).join("")+familyTrainingContext()+familyWeekDigest()+(showWidget("coach")&&familyEnabledModules.some(id=>id!=="kitchen")?'<details class="card coach-panel" data-orbit-remember="coach"><summary>Персональный помощник</summary>'+coach22()+'</details>':"")+'<button class="family-module-tile" data-action="nav" data-page="settings" data-section="settings-modules"><span class="family-module-symbol">'+icon("gear")+'</span><span><b>Моё рабочее пространство</b><small>Настроить модули</small></span>'+icon("right")+'</button></div>';
}
function familyModuleTile(id,label,detail,screen,section){
 return '<button class="family-module-tile" data-module="'+id+'" data-action="nav" data-page="'+screen+'" data-section="'+section+'"><span class="family-module-symbol">'+icon(familyModules.find(m=>m[0]===id)[3])+'</span><span><b>'+esc(label)+'</b><small>'+esc(detail)+'</small></span>'+icon("right")+'</button>';
}
function familyFilterWorkspace(){
 for(const [key] of Object.entries(familyModuleSections).concat([["progress-comparison"],["progress-report"]])){
  if(familyModuleSectionAllowed(key))continue;
  document.getElementById(key)?.remove();
  document.querySelectorAll('[data-signature-target="'+key+'"],[data-atelier-companion="'+key+'"]').forEach(el=>el.remove());
 }
 if(!familyHasModule("kitchen"))document.querySelectorAll('#main [data-action="open-planner"]').forEach(el=>el.remove());
 if(!familyHasModule("athlete"))document.querySelectorAll('#main [data-action="schedule-training"]').forEach(el=>el.remove());
 if(!familyHasModule("nutrition")){
   document.querySelectorAll('#main [data-action="addcustom"],#main [data-action="addfood"],#main [data-action="scan-direct"],#main [data-action="plan-log"]').forEach(el=>el.remove());
   const draft=document.getElementById("foodDraftResume");if(draft&&loadScanDraft()?.mode!=="recipeForm")draft.remove();
 }
}
document.addEventListener("click",event=>{
 const move=event.target.closest("[data-family-move]");
 if(move){const row=move.closest("[data-module-order]"),sibling=move.dataset.familyMove==="up"?row?.previousElementSibling:row?.nextElementSibling;if(sibling?.matches("[data-module-order]")){if(move.dataset.familyMove==="up")sibling.before(row);else sibling.after(row);row.querySelector("[data-family-move='"+move.dataset.familyMove+"']")?.focus();}return;}
 const button=event.target.closest("[data-family-preset]");
 const form=button?.closest("#familyModulesForm");
 if(!form)return;
 familyApplyPreset(form,button.dataset.familyPreset);
});
document.addEventListener("submit",event=>{
 const form=event.target;if(form.id!=="familyModulesForm")return;
 event.preventDefault();
 const selected=familyModuleIds.filter(id=>form.elements[id].checked);
 if(!selected.length){notify("Оставьте хотя бы один модуль.");return;}
 const order=familyNormalizeOrder([...form.querySelectorAll("[data-module-order]")].map(row=>row.dataset.moduleOrder));
 try{localStorage.setItem(familyModuleKey,JSON.stringify(selected));localStorage.setItem(familyModuleOrderKey,JSON.stringify(order));}catch{notify("Не удалось сохранить настройки модулей.");return;}
 familyEnabledModules=selected;familyModuleOrder=order;adaptiveFocus="fuel";
 atelierSelected.progress=familyDefaultProgress(selected);
 render();notify("Настройки разделов сохранены. Ваши записи остались на месте.");
});
