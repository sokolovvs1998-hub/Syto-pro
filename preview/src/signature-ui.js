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
  return '<section class="card signature-index"><h2>Разделы аналитики</h2><nav aria-label="Разделы аналитики" class="signature-action-grid">'+sections.map(([key,label,detail])=>'<button class="signature-action" data-signature-target="'+key+'"><b>'+esc(label)+'</b><span>'+esc(detail)+'</span></button>').join("")+'</nav></section>';
}
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-signature-target]");
  if(!button)return;
  const target=document.getElementById(button.dataset.signatureTarget);
  if(!target)return;
  uxSection=target.id;uxSectionOwner=page;render();window.scrollTo(0,0);document.getElementById(uxSection)?.focus({preventScroll:true});
});
document.addEventListener("change",event=>{
  const field=event.target;
  if(field.name!=="date"||field.form?.id!=="weightForm")return;
  const row=byDate("weights",field.value)[0];
  // Never silently carry the weight of the previous date into a new entry.
  field.form.elements.kg.value=row?.kg??"";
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
function signatureSettingsIndex(){
  const health=SytoHealthData.state(S).records.length;
  const sections=[
    ["settings-profile","Личные данные",S.person.goal?"Профиль и активность":"Настроить профиль"],
    ["settings-energy","Расчёт и рекомендации","Энергия и история целей"],
    ["settings-targets","Ориентиры","Калории, БЖУ и вода"],
    ["settings-view","Оформление","Тема и виджеты"],
    ["settings-health","Здоровье и часы",health?num(health)+" импорт. записей":"Источники и доступ"],
    ["settings-backup","Резервные копии","Сохранение и перенос"]
  ];
  const visible=sections.filter(([id])=>page==="profile"?["settings-profile","settings-energy","settings-targets"].includes(id):!["settings-profile","settings-energy","settings-targets"].includes(id));
  return '<section class="card signature-index"><h2>'+(page==="profile"?"Личная карточка":"Настройки приложения")+'</h2><nav aria-label="Разделы" class="signature-action-grid">'+visible.map(([key,label,detail])=>'<button class="signature-action" data-signature-target="'+key+'"><b>'+esc(label)+'</b><span>'+esc(detail)+'</span></button>').join("")+'</nav></section>';
}


function syncSignatureTheme(){
  const color=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if(/^#[0-9a-f]{6}$/i.test(color))document.querySelector('meta[name="theme-color"]')?.setAttribute("content",color);
}
const signatureThemeMedia=matchMedia("(prefers-color-scheme: dark)");
signatureThemeMedia.addEventListener?.("change",syncSignatureTheme);

function applyUXSection(){
 const main=$("#main");if(!main)return;
 if(uxSectionOwner!==page){uxSection=null;uxSectionOwner=null;}
 const menu=main.querySelector(".signature-index,.evo-section-nav");
 if(!menu||!["food","progress","profile","settings"].includes(page))return;
 const buttons=[...menu.querySelectorAll("[data-signature-target]")];
 const ids=new Set(buttons.map(b=>b.dataset.signatureTarget));
 const all=[...main.children].filter(el=>/^(food-|progress-|settings-)/.test(el.id));
 if(!ids.has(uxSection))uxSection=null;
 if(page==="food"&&!uxSection)uxSection="food-journal";
 if(page==="profile"&&!uxSection)uxSection="settings-profile";
 if(uxSection)uxSectionOwner=page;
 for(const el of all)el.hidden=el.id!==uxSection;
 for(const b of buttons)b.setAttribute("aria-pressed",String(b.dataset.signatureTarget===uxSection));
 // Profile is separate from application settings; only the requested page is visible.
 if(uxSection&&page!=="food"&&page!=="profile"){
   menu.hidden=true;
   const back=document.createElement("button");back.className="btn plain ux-section-back";back.type="button";back.textContent=page==="profile"?"← Личная карточка":"← Все разделы";
   back.onclick=()=>{uxSection=null;uxSectionOwner=page; if(page==="profile"){page="home";} render();window.scrollTo(0,0);};
   main.insertBefore(back,menu);
 }
}
