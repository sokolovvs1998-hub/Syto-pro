"use strict";

function signatureQuickActions(){
  const weight = day <= today() ? byDate("weights",day)[0] : null;
  const r = day <= today() ? recoveryDay(day) : {};
  const actions=[
    {label:"План питания",detail:"Меню и покупки",action:"open-planner"},
    {label:"Штрихкод",detail:"Найти продукт",action:"scan-direct"}
  ];
  if(day<=today()){
    actions.push({label:"Вес",detail:weight?num(weight.kg,1)+" кг":"Нет записи",action:"weight"});
    if(showWidget("recovery"))actions.push({label:"Восстановление",detail:r.sleep==null?"Сон и состояние":num(r.sleep,1)+" ч сна",action:"athlete-recovery"});
  }
  return '<section class="card signature-quick"><h2>Быстрые действия</h2><div class="signature-action-grid">'+actions.map(x=>'<button class="signature-action" data-action="'+x.action+'"><b>'+esc(x.label)+'</b><span>'+esc(x.detail)+'</span></button>').join("")+'</div></section>';
}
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
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start",behavior:"auto"});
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
