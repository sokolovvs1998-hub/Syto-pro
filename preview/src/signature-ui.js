"use strict";

function signatureProgressIndex(p){
  const sections=[
    ["progress-comparison","Графики","Сопоставить показатели"],
    ["progress-nutrition","Питание",p.confirmed+" полных дн."],
    ["progress-body","Вес и состав тела","Измерения и тенденция"],
    ["progress-measurements","Замеры","Обхваты и доля жира"],
    ["progress-sport","Спорт",p.ws.length+" зан."],
    ["progress-recovery","Восстановление","Сон и самочувствие"],
    ["progress-report","Отчёт","CSV и PDF"]
  ];
  const visible=sections.filter(([key])=>familyModuleSectionAllowed(key));
  return '<section class="card signature-index family-progress-index"><nav aria-label="Разделы аналитики" data-atelier-group="progress"><label for="familyProgressSection">Раздел аналитики</label><select id="familyProgressSection" aria-label="Раздел аналитики">'+visible.map(([key,label])=>'<option data-signature-target="'+key+'" value="'+key+'">'+esc(label)+'</option>').join("")+'</select></nav></section>';
}
// Keep sections mounted so unsaved fields survive switching within a page.
const atelierSelected={progress:familyDefaultProgress(),settings:"settings-profile",food:"food-journal",sport:"sport-today"};
const familyNavigationSections={
 food:["food-journal","food-recipes","food-nutrients"],
 sport:["sport-today","sport-history","sport-plans"],
 progress:["progress-comparison","progress-nutrition","progress-body","progress-measurements","progress-sport","progress-recovery","progress-report"],
 settings:["settings-profile","settings-energy","settings-targets","settings-view","settings-health","settings-backup","settings-modules"]
};
function familySectionRoute(page,section){
 return Object.hasOwn(familyNavigationSections,page)&&familyNavigationSections[page].includes(section)&&familyModuleSectionAllowed(section)?section:null;
}
function atelierMotion(element,direction=0){
  if(!element?.animate||matchMedia("(prefers-reduced-motion: reduce)").matches||(typeof orbitEnabled==="function"&&orbitEnabled()&&!orbitEffects))return;
  for(const animation of element.getAnimations?.()||[])if(animation.id==="atelier-motion")animation.cancel();
  const animation=element.animate([{opacity:.5,transform:"translate3d("+(direction*12)+"px,5px,0)"},{opacity:1,transform:"translate3d(0,0,0)"}],{duration:210,easing:"cubic-bezier(.2,.75,.25,1)"});
  animation.id="atelier-motion";
}
function atelierActivate(nav,key,animate=false){
  const group=nav.dataset.atelierGroup;
  const buttons=[...nav.querySelectorAll("[data-signature-target]")];
  if(!buttons.some(b=>b.dataset.signatureTarget===key&&document.getElementById(key)))return false;
  const previous=atelierSelected[group],direction=Math.sign(buttons.findIndex(b=>b.dataset.signatureTarget===key)-buttons.findIndex(b=>b.dataset.signatureTarget===previous));
  atelierSelected[group]=key;
  for(const b of buttons){
    const id=b.dataset.signatureTarget,panel=document.getElementById(id),selected=id===key;
    if(b.tagName==="OPTION")b.selected=selected;
    else b.setAttribute("aria-pressed",String(selected));
    if(panel){panel.hidden=!selected;panel.classList.add("atelier-section-panel");}
    document.querySelectorAll('[data-atelier-companion="'+id+'"]').forEach(el=>{el.hidden=!selected;el.classList.add("atelier-section-panel");});
  }
  if(group==="settings"&&orbitEnabled())orbitSettingsView(animate||orbitSettingsOpen);
  if(animate&&previous!==key)atelierMotion(document.getElementById(key),direction);
  return true;
}
function atelierRestoreSections(){
  for(const nav of document.querySelectorAll("[data-atelier-group]")){
    const group=nav.dataset.atelierGroup;
    if(!atelierActivate(nav,atelierSelected[group])){
      const first=nav.querySelector("[data-signature-target]");
      if(first)atelierActivate(nav,first.dataset.signatureTarget);
    }
  }
}
document.addEventListener("click",event=>{
  const button=event.target.closest("button[data-signature-target]");
  if(!button)return;
  const target=document.getElementById(button.dataset.signatureTarget);
  if(!target)return;
  const nav=button.closest("[data-atelier-group]");
  if(nav&&atelierActivate(nav,button.dataset.signatureTarget,true)){
    if(nav.dataset.atelierGroup==="settings"&&orbitEnabled()){target.focus({preventScroll:true});window.scrollTo(0,0);}
    else button.scrollIntoView({block:"nearest",inline:"nearest",behavior:"auto"});
    return;
  }
  for(const candidate of document.querySelectorAll("[data-atelier-group]")){
    const parent=[...candidate.querySelectorAll("[data-signature-target]")].find(b=>{const p=document.getElementById(b.dataset.signatureTarget);return p&&(p===target||p.contains(target));});
    if(parent)atelierActivate(candidate,parent.dataset.signatureTarget,true);
  }
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start",behavior:"auto"});
});
document.addEventListener("change",event=>{
  const field=event.target;
  if(field.id==="familyProgressSection"){
    const nav=field.closest("[data-atelier-group]");
    if(nav)atelierActivate(nav,field.value,true);
    return;
  }
  if(field.name!=="date"||field.form?.id!=="weightForm")return;
  const row=byDate("weights",field.value)[0];
  // Never silently carry the weight of the previous date into a new entry.
  field.form.elements.kg.value=row?.kg??"";
  const prior=$("#weightPreviousHint");if(prior)prior.hidden=true;
  const hint=$("#weightDateHint");
  if(hint)hint.textContent=row?"Сохранение обновит измерение за выбранную дату.":"За выбранную дату ещё нет измерения.";
});


function signatureBackupCounts(state){
  return {food:state.food.length,sport:state.sport.length,weights:state.weights.length,health:SytoHealthData.state(state).records.length};
}
function signatureBackupText(state){
  const n=signatureBackupCounts(state);
  return "Питание: "+num(n.food)+"; тренировки: "+num(n.sport)+"; измерения веса: "+num(n.weights)+"; импорт здоровья: "+num(n.health)+".";
}
function signatureBackupSummary(state){
  const n=signatureBackupCounts(state);
  return '<div class="signature-backup-grid">'+[["Питание",n.food],["Тренировки",n.sport],["Измерения веса",n.weights],["Импорт здоровья",n.health]].map(([label,count])=>'<div><span class="muted">'+label+'</span><b>'+num(count)+'</b></div>').join("")+'</div>';
}
let orbitSettingsOpen=false;
function orbitSettingsView(open){
  const index=document.querySelector(".orbit-settings-index"),back=document.querySelector("[data-orbit-settings-back]");
  if(!index||!back)return;
  orbitSettingsOpen=open;index.hidden=open;back.hidden=!open;
  const nav=index.querySelector("[data-atelier-group]");
  for(const b of nav.querySelectorAll("[data-signature-target]")){
    const panel=document.getElementById(b.dataset.signatureTarget);
    if(panel)panel.hidden=!open||b.dataset.signatureTarget!==atelierSelected.settings;
  }
}
function signatureSettingsIndex(){
  const health=SytoHealthData.state(S).records.length;
  const sections=[
    ["settings-profile","Личные данные",S.person.goal?"Профиль и активность":"Настроить профиль"],
    ["settings-energy","Расчёт и рекомендации","Энергия и история целей"],
    ["settings-targets","Ориентиры","Калории, БЖУ и вода"],
    ["settings-view","Оформление","Тема и виджеты"],
    ["settings-health","Здоровье и часы",SytoPlatform.healthProvider()?watchStatus(SytoPlatform.healthProvider()):health?num(health)+" импорт. записей":"Источники и доступ"],
    ["settings-backup","Резервные копии","Сохранение и перенос"],
    ["settings-modules","Мои модули","Выбрать рабочее пространство"]
  ];
  const orbit=orbitEnabled();
  const profile=orbitOrganic()?'<button type="button" class="summit-profile" data-signature-target="settings-profile"><i>'+icon("user")+'</i><span><b>'+esc(S.profile.name||"Мой профиль")+'</b><small>'+(S.person?.goal?"Данные и активность":"Настроить личные данные")+'</small></span>'+icon("right")+'</button>':"";
  return '<section class="card signature-index '+(orbit?"orbit-settings-index":"")+'"><h2>Настройки приложения</h2><nav aria-label="Разделы настроек" class="atelier-section-tabs" data-atelier-group="settings">'+sections.map(([key,label,detail],i)=>i===0&&profile?profile:'<button class="signature-action" data-signature-target="'+key+'">'+(orbit?'<span class="orbit-settings-icon">'+icon(["user","chart","food","edit","watch","backup","modules"][i])+'</span><span class="orbit-settings-label"><b>'+esc(label)+'</b><small>'+esc(detail)+'</small></span>'+icon("right"):'<b>'+esc(label)+'</b><span>'+esc(detail)+'</span>')+'</button>').join("")+'</nav></section>'+(orbit?'<button type="button" class="btn plain orbit-settings-back" data-orbit-settings-back data-action="orbit-settings-back" hidden>'+icon("left")+' Все настройки</button>':"");
}


function syncSignatureTheme(){
  const color=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if(/^#[0-9a-f]{6}$/i.test(color))document.querySelector('meta[name="theme-color"]')?.setAttribute("content",color);
}
const signatureThemeMedia=matchMedia("(prefers-color-scheme: dark)");
signatureThemeMedia.addEventListener?.("change",syncSignatureTheme);
