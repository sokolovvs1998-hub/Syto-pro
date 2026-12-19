// Personal appearance is device-local and never part of diary mutations.
const HOME_STYLE_KEY="syto-home-style-v1";
const HOME_PRESETS=[["plain","Без изображения"],["botanical","Оливковая роща"],["stone","Тёплый камень"],["dusk","Сумерки"],["forest","Лес"],["mountain","Горы"],["sea","Море"],["graphite","Графит"],["photo","Моё фото"]];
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
try{const stored=localStorage.getItem(HOME_STYLE_KEY);homeStyle=normalizeHomeStyle(JSON.parse(stored||"null"));if(stored===null&&!localStorage.getItem("syto-orbit-layout-v1")){homeStyle={...homeStyle,preset:"mountain"};localStorage.setItem(HOME_STYLE_KEY,JSON.stringify(homeStyle));}}catch{}
function applyAdaptiveAccent(){document.documentElement.dataset.homeAccent=homeStyle.accent;}
function adaptiveBackdrop(p=homeStyle){
  p=normalizeHomeStyle(p);
  return '<div class="home-backdrop" aria-hidden="true" data-preset="'+p.preset+'" style="--home-blur:'+p.blur+'px;--home-dim:'+p.dim/100+';--home-position:'+p.position+'%">'+(p.preset==="photo"?'<img src="'+p.photo+'" alt="">':'')+'</div>';
}
let homeStyleDraft=null;
function atelierEnergyRing(actual,goals,p=homeStyle,preview=false){
  const k=actual?.k??null,target=goals.k;
  const hasTarget=Number.isFinite(target)&&target>0,known=Number.isFinite(k);
  const fraction=hasTarget&&known?Math.max(0,Math.min(1,k/target)):0;
  const remaining=hasTarget&&known?Math.abs(target-k):null;
  const note=remaining!==null?(k>target?"Сверх ориентира":"Осталось"):known?"Записано":actual?"Неполные данные":"Нет записей";
  const ringLabel=hasTarget&&known?num(k)+" из "+num(target)+" ккал":known?num(k)+" ккал записано":note;
  return `<div class="atelier-energy-stage" data-preset="${p.preset}" ${preview?'data-preview-accent="'+p.accent+'"':""}>${adaptiveBackdrop(p)}
    ${preview?"":'<button class="atelier-style-button iconbtn" data-home-style aria-label="Изменить фон и оформление">'+icon("gear")+'</button>'}
    <div class="atelier-energy-ring"><svg class="atelier-ring-art" viewBox="0 0 240 240" role="img" aria-label="${esc(ringLabel)}"><circle class="atelier-ring-track" cx="120" cy="120" r="110"/><circle class="atelier-ring-value" cx="120" cy="120" r="110" pathLength="100" stroke-dasharray="${fraction*100} 100" transform="rotate(-90 120 120)"/></svg>
    <div class="atelier-ring-content"><span class="atelier-ring-label">Калории</span><div class="atelier-ring-reading"><strong>${fmt(k)}</strong>${hasTarget?'<span> / '+num(target)+'</span>':""}</div><span class="atelier-ring-unit">ккал</span><div class="atelier-ring-divider"></div><span class="atelier-ring-note">${note}</span>${remaining!==null?'<strong class="atelier-remaining">'+num(remaining)+' <small>ккал</small></strong>':""}${!hasTarget&&!preview?'<button class="atelier-goal-button" data-action="settings">Задать ориентир</button>':""}</div></div></div>`;
}
function homeStylePreview(){
  const p=homeStyleDraft||homeStyle;
  const actual=recorded(day)?totals(day):null,goals=goalsAt(day);
  return typeof orbitEnabled==="function"&&orbitEnabled()?orbitEnergyCard(actual,goals,p,true):atelierEnergyRing(actual,goals,p,true);
}
function openHomeStyle(){
  homeStyleDraft={...homeStyle};
  const orbit=typeof orbitEnabled==="function"&&orbitEnabled();
  openSheet("Стиль главного экрана",'<form id="homeStyleForm"><p class="muted">'+(orbit?"Изображение только внутри карточки питания, не на всём экране.":"Фон только за кругом калорий.")+' Можно убрать изображение совсем. Фото остаётся на устройстве.</p><div id="homeStylePreview">'+homeStylePreview()+'</div><fieldset><legend>'+(orbit?"Фон карточки питания":"Фон круга калорий")+'</legend><div class="home-presets">'+HOME_PRESETS.map(([k,label])=>'<button type="button" data-home-preset="'+k+'" aria-pressed="'+(homeStyleDraft.preset===k)+'"><span class="home-swatch" data-preset="'+k+'"></span>'+label+'</button>').join("")+'</div><label>Загрузить своё фото<input id="homeStylePhoto" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"></label><button type="button" class="btn plain full" data-home-photo-remove '+(homeStyleDraft.photo?"":"hidden")+'>Удалить сохранённое фото</button><p id="homeStyleStatus" role="status" class="muted"></p></fieldset><fieldset><legend>Настройка изображения</legend>'+[["blur","Размытие",0,12," px"],["dim","Приглушение",60,90,"%"],["position","Положение по горизонтали",0,100,"%"]].map(([k,label,min,max,unit])=>'<label>'+label+' <output id="homeStyle-'+k+'">'+homeStyleDraft[k]+unit+'</output><input type="range" name="'+k+'" min="'+min+'" max="'+max+'" value="'+homeStyleDraft[k]+'"></label>').join("")+'</fieldset>'+(orbit?'<p class="muted">Тема и акценты настраиваются в разделе «Оформление».</p>':'<fieldset><legend>Акцент приложения</legend><div class="home-accents">'+HOME_ACCENTS.map(([k,label])=>'<button type="button" data-home-color="'+k+'" aria-pressed="'+(homeStyleDraft.accent===k)+'" aria-label="'+label+'"><span></span>'+label+'</button>').join("")+'</div></fieldset>')+'<button type="submit" class="btn full">Сохранить стиль</button><button type="button" class="btn plain full" data-home-reset>Сбросить оформление</button><p class="muted">Эти настройки не входят в резервную копию дневника.</p></form>');
}
function patchHomeStyle(){
  const f=document.getElementById("homeStyleForm");if(!f||!homeStyleDraft)return;
  document.getElementById("homeStylePreview").innerHTML=homeStylePreview();
  f.querySelectorAll("[data-home-preset]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.homePreset===homeStyleDraft.preset)));
  f.querySelector("[data-home-photo-remove]").hidden=!homeStyleDraft.photo;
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
  if(e.target.closest("[data-home-photo-remove]")){homeStyleDraft.photo="";if(homeStyleDraft.preset==="photo")homeStyleDraft.preset="plain";patchHomeStyle();}
  if(e.target.closest("[data-home-reset]")){Object.assign(homeStyleDraft,homeStyleDefaults());patchHomeStyle();}
});
document.addEventListener("input",e=>{
  if(!e.target.closest("#homeStyleForm")||e.target.type!=="range"||!homeStyleDraft)return;
  if(["blur","dim","position"].includes(e.target.name)){homeStyleDraft[e.target.name]=Number(e.target.value);patchHomeStyle();}
});
document.addEventListener("change",async e=>{
  if(e.target.id!=="homeStylePhoto"||!e.target.files?.[0]||!homeStyleDraft)return;
  const input=e.target,f=input.form,status=document.getElementById("homeStyleStatus"),draft=homeStyleDraft;
  const save=f.querySelector('[type="submit"]'),controls=[...f.querySelectorAll("button,input")].filter(el=>!el.disabled);
  controls.forEach(el=>el.disabled=true);status.textContent="Подготавливаем фото…";
  try{
    const canvas=await SytoImages.canvasFrom(input.files[0],{max:1000});
    let photo=canvas.toDataURL("image/jpeg",.76);
    for(let q=.60;photo.length>450000&&q>=.24;q-=.12)photo=canvas.toDataURL("image/jpeg",q);
    if(photo.length>450000||!photo.startsWith("data:image/jpeg;base64,"))throw Error("size");
    if(!f.isConnected||homeStyleDraft!==draft)return;
    draft.photo=photo;draft.preset="photo";patchHomeStyle();status.textContent="Фото готово. Нажмите «Сохранить стиль».";
  }catch{if(f.isConnected)status.textContent="Не удалось открыть фото. Попробуйте JPEG, PNG или другое изображение до 20 МБ.";}
  finally{if(f.isConnected){controls.forEach(el=>el.disabled=false);input.value="";}}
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
function adaptiveWeek(datePicker=false){
  if(!adaptiveWeekStart||day<adaptiveWeekStart||day>shift(adaptiveWeekStart,6)){
    adaptiveWeekStart=shift(day,-((new Date(day+"T12:00:00").getDay()+6)%7));
  }
  const days=Array.from({length:7},(_,i)=>shift(adaptiveWeekStart,i));
  const label=d=>new Date(d+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"short"});
  const weekLabel=days[0].slice(0,7)===days[6].slice(0,7)?Number(days[0].slice(-2))+'–'+dateLabel(days[6]):dateLabel(days[0])+' – '+dateLabel(days[6]);
  return '<section class="adaptive-week" aria-label="История по дням"><div class="adaptive-week-head"><button class="iconbtn" data-home-week="-7" aria-label="Предыдущая неделя">'+icon("left")+'</button>'+(datePicker?'<label class="date-field orbit-week-date"><span>'+esc(weekLabel)+'</span><input id="dateInput" type="date" value="'+day+'" aria-label="Выбрать дату"></label>':'<span>'+esc(weekLabel)+'</span>')+'<button class="iconbtn" data-home-week="7" aria-label="Следующая неделя">'+icon("right")+'</button></div><div class="adaptive-week-days">'+days.map(d=>'<button type="button" data-home-day="'+d+'" aria-pressed="'+(day===d)+'" '+(d===today()?'aria-current="date" ':'')+'aria-label="'+esc(dateLabel(d)+(d===today()?", сегодня":d===shift(today(),-1)?", вчера":d===shift(today(),1)?", завтра":"")+(recorded(d)?", есть записи питания":", нет записей питания"))+'"><small>'+esc(label(d))+'</small><b>'+Number(d.slice(-2))+'</b><i class="'+(recorded(d)?"has-food":"")+'" aria-hidden="true"></i></button>').join("")+'</div></section>';
}
document.addEventListener("click",e=>{
  const d=e.target.closest("[data-home-day]"),w=e.target.closest("[data-home-week]");
  if(d&&validDate(d.dataset.homeDay)){day=d.dataset.homeDay;render();document.querySelector('[data-home-day="'+day+'"]')?.focus({preventScroll:true});}
  else if(w&&["-7","7"].includes(w.dataset.homeWeek)){
    const delta=Number(w.dataset.homeWeek);if(!familyCalendarShift(delta))return;
    document.querySelector('[data-home-week="'+delta+'"]')?.focus({preventScroll:true});
  }
});

// Gestures apply only to the visible calendar. Never convert vertical scroll into navigation.
function familyCalendarSwipe(dx,dy){
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)<45||Math.abs(dx)<Math.abs(dy)*1.5)return 0;
 return dx<0?7:-7;
}
function familyCalendarShift(delta){
 const next=shift(day,delta);
 if(!validDate(next))return false;
 adaptiveWeekStart=shift(adaptiveWeekStart||day,delta);day=next;
 if(page==="progress")customPeriod=null;
 render();return true;
}
let atelierWeekGesture=null,atelierSuppressClickUntil=0;
document.addEventListener("pointerdown",e=>{
 atelierWeekGesture=null;
 const root=e.target.closest(".adaptive-week-days");
 if(!e.isPrimary||e.pointerType==="mouse"||e.button!==0||!root)return;
 atelierSuppressClickUntil=0;
 atelierWeekGesture={id:e.pointerId,x:e.clientX,y:e.clientY,root};
});
document.addEventListener("pointermove",e=>{
 const g=atelierWeekGesture;
 if(!g||g.id!==e.pointerId)return;
 const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y);
 if(dy>12&&dy>dx)atelierWeekGesture=null;
});
document.addEventListener("pointercancel",e=>{if(atelierWeekGesture?.id===e.pointerId)atelierWeekGesture=null;});
document.addEventListener("pointerup",e=>{
 const g=atelierWeekGesture;
 if(!g||g.id!==e.pointerId)return;
 atelierWeekGesture=null;
 if(!g.root.isConnected)return;
 const delta=familyCalendarSwipe(e.clientX-g.x,e.clientY-g.y);
 if(!delta)return;
 if(familyCalendarShift(delta))atelierSuppressClickUntil=Date.now()+350;
});
document.addEventListener("click",e=>{
 if(Date.now()<atelierSuppressClickUntil&&e.detail!==0&&e.target.closest(".adaptive-week")){
   atelierSuppressClickUntil=0;e.preventDefault();e.stopImmediatePropagation();
 }
},true);
document.addEventListener("keydown",e=>{
 const b=e.target.closest(".adaptive-week-days [data-home-day]");
 if(!b||e.altKey||e.ctrlKey||e.metaKey||!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
 const days=[...b.closest(".adaptive-week-days").querySelectorAll("[data-home-day]")];
 const next=e.key==="Home"?days[0]?.dataset.homeDay:e.key==="End"?days.at(-1)?.dataset.homeDay:shift(b.dataset.homeDay,e.key==="ArrowLeft"?-1:1);
 if(!validDate(next))return;
 e.preventDefault();day=next;render();
 document.querySelector('.adaptive-week-days [data-home-day="'+day+'"]')?.focus({preventScroll:true});
});
const widgetNames = {
  water: "Вода",
  sport: "Тренировки",
  coach: "Подбор еды",
  recovery: "Самочувствие",
};

function atelierSwitch(name,label,description,checked){
  return `<label class="atelier-switch-row"><span class="atelier-switch-copy"><b>${esc(label)}</b>${description?'<small>'+esc(description)+'</small>':""}</span><input class="atelier-switch" type="checkbox" role="switch" name="${esc(name)}" ${checked?"checked":""}><span class="atelier-switch-track" aria-hidden="true"></span></label>`;
}
function viewOptions() {
  const prefs=S.view||{};
  const descriptions={water:"Быстрая запись воды",sport:"Нагрузка за выбранный день",coach:"Подсказки по рациону",recovery:"Сон и самочувствие"};
  return `${orbitAppearance()}<section class="card atelier-settings-card"><h2>Дополнительные настройки</h2><form id="viewForm">
  <fieldset class="atelier-theme-field"><legend>Тема приложения</legend><div class="atelier-theme-options">${[["system","Авто"],["light","Светлая"],["dark","Тёмная"]].map(([value,label])=>`<label><input type="radio" name="theme" value="${value}" ${(prefs.theme||"system")===value?"checked":""}><span>${label}</span></label>`).join("")}</div></fieldset>
  <button class="atelier-settings-link" type="button" data-home-style><span><b>Фон и акцент</b><small>Своё фото, готовый фон или без изображения</small></span>${icon("right")}</button>
  ${atelierSwitch("dense","Компактный режим","Меньше свободного пространства",!!prefs.dense)}
  <button class="atelier-settings-link" type="button" data-widget-order><span><b>Порядок виджетов</b><small>Расположение показателей дня</small></span>${icon("right")}</button>
  <fieldset class="atelier-switch-group"><legend>На главной</legend>${Object.entries(widgetNames).map(([key,label])=>atelierSwitch(key,label,descriptions[key],!prefs.hidden?.includes(key))).join("")}</fieldset>
  <button class="btn full" type="submit">Сохранить оформление</button></form></section>`;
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
// Local widget layout is independent of nutrition data and backups.
const atelierWidgetKey="syto-atelier-widget-order-v1";
const atelierWidgetLabels={sport:"Тренировки",water:"Вода",recovery:"Сон",weight:"Вес"};
const atelierDefaultOrder=Object.keys(atelierWidgetLabels);
function atelierNormalizeOrder(value){
  const keys=Array.isArray(value)?[...new Set(value.filter(k=>atelierDefaultOrder.includes(k)))]:[];
  return [...keys,...atelierDefaultOrder.filter(k=>!keys.includes(k))];
}
let atelierWidgetOrder=[...atelierDefaultOrder],atelierOrderDraft=null;
try{atelierWidgetOrder=atelierNormalizeOrder(JSON.parse(localStorage.getItem(atelierWidgetKey)||"null"));}catch{}
function atelierMoveWidget(order,key,to){
  const from=order.indexOf(key);
  if(from<0||!Number.isInteger(to)||to<0||to>=order.length)return [...order];
  const next=[...order];next.splice(from,1);next.splice(to,0,key);return next;
}
function atelierOrderRows(){
  return atelierOrderDraft.map((key,i)=>`<div class="atelier-order-row" data-widget-key="${key}"><button type="button" class="atelier-drag-handle" data-widget-drag="${key}" aria-label="Перетащить: ${atelierWidgetLabels[key]}">⠿</button><b>${atelierWidgetLabels[key]}</b><button type="button" class="iconbtn" data-widget-move="${key}" data-step="-1" aria-label="Выше: ${atelierWidgetLabels[key]}" ${i===0?"disabled":""}>↑</button><button type="button" class="iconbtn" data-widget-move="${key}" data-step="1" aria-label="Ниже: ${atelierWidgetLabels[key]}" ${i===atelierOrderDraft.length-1?"disabled":""}>↓</button></div>`).join("");
}
function openAtelierOrder(){
  atelierOrderDraft=[...atelierWidgetOrder];
  openSheet("Порядок виджетов",'<p class="muted">Перетаскивайте показатели за значок или меняйте их порядок стрелками.</p><div id="atelierOrderRows">'+atelierOrderRows()+'</div><p class="muted" id="atelierOrderStatus" role="status"></p><button class="btn full" type="button" data-widget-save>Сохранить порядок</button><button class="btn plain full" type="button" data-widget-reset>По умолчанию</button>');
}
function atelierRefreshOrder(key){
  const root=document.getElementById("atelierOrderRows");if(!root)return;
  root.innerHTML=atelierOrderRows();
  if(key)root.querySelector('[data-widget-drag="'+key+'"]')?.focus({preventScroll:true});
}
let atelierDrag=null;
document.addEventListener("click",e=>{
  if(e.target.closest("[data-widget-order]")){openAtelierOrder();return;}
  if(!document.getElementById("atelierOrderRows")||!atelierOrderDraft)return;
  const m=e.target.closest("[data-widget-move]");
  if(m){const key=m.dataset.widgetMove;atelierOrderDraft=atelierMoveWidget(atelierOrderDraft,key,atelierOrderDraft.indexOf(key)+Number(m.dataset.step));atelierRefreshOrder(key);}
  if(e.target.closest("[data-widget-reset]")){atelierOrderDraft=[...atelierDefaultOrder];atelierRefreshOrder();}
  if(e.target.closest("[data-widget-save]")){
    try{localStorage.setItem(atelierWidgetKey,JSON.stringify(atelierOrderDraft));}
    catch{document.getElementById("atelierOrderStatus").textContent="Не удалось сохранить порядок. Попробуйте снова.";return;}
    atelierWidgetOrder=[...atelierOrderDraft];atelierOrderDraft=null;closeSheet();render();notify("Порядок сохранён");
  }
});
document.addEventListener("pointerdown",e=>{
  const handle=e.target.closest("[data-widget-drag]");
  if(!handle||!e.isPrimary||e.button!==0||!atelierOrderDraft)return;
  const root=document.getElementById("atelierOrderRows");
  if(!root)return;
  atelierDrag={id:e.pointerId,key:handle.dataset.widgetDrag,root,handle};
  handle.setPointerCapture?.(e.pointerId);
  handle.closest(".atelier-order-row")?.classList.add("is-dragging");
});
document.addEventListener("pointermove",e=>{
  const g=atelierDrag;if(!g||g.id!==e.pointerId||!g.root.isConnected)return;
  const rows=[...g.root.querySelectorAll("[data-widget-key]")];
  const target=rows.find(row=>{const r=row.getBoundingClientRect();return e.clientY>=r.top&&e.clientY<=r.bottom;});
  rows.forEach(row=>row.classList.toggle("is-drop-target",row===target&&row.dataset.widgetKey!==g.key));
  g.target=target?.dataset.widgetKey;
});
function atelierEndDrag(e,commit){
  const g=atelierDrag;if(!g||g.id!==e.pointerId)return;
  atelierDrag=null;
  if(!g.root.isConnected)return;
  if(commit&&g.target&&atelierOrderDraft)atelierOrderDraft=atelierMoveWidget(atelierOrderDraft,g.key,atelierOrderDraft.indexOf(g.target));
  atelierRefreshOrder(g.key);
}
document.addEventListener("pointerup",e=>atelierEndDrag(e,true));
document.addEventListener("pointercancel",e=>atelierEndDrag(e,false));
function everydayWater(date){
  if(!showWidget("water")||date>today())return "";
  const ml=S.water[date]||0;
  if(typeof orbitOrganic==="function"&&orbitOrganic())return organicWaterMarkup(date,ml);
  return '<div class="adaptive-water"><div><small>Вода</small><strong>'+num(ml)+' мл</strong></div><button class="btn secondary" data-action="water" data-delta="250">+250 мл</button><button class="iconbtn" data-action="water" data-delta="-250" aria-label="Убрать 250 мл" '+(ml>0?"":"disabled")+'>−</button></div>';
}
function adaptiveMetrics(date,{omitWater=false}={}) {
  const workouts=daySport(date),past=date<=today(),r=past?recoveryDay(date):{},w=past?byDate("weights",date)[0]:null;
  const minutes=workouts.reduce((sum,x)=>sum+(Number.isFinite(x.minutes)?x.minutes:0),0);
  const tiles={
    sport:showWidget("sport")?adaptiveMetric("Тренировки",workouts.length?num(minutes)+" мин":"—",workouts.length?num(workouts.length)+" зан.":"Нет записей","nav",'data-page="sport"'):"",
    water:omitWater?"":everydayWater(date),
    recovery:past&&showWidget("recovery")?adaptiveMetric("Сон",r.sleep==null?"—":num(r.sleep,1)+" ч","Записать состояние","athlete-recovery"):"",
    weight:past?adaptiveMetric("Вес",w?num(w.kg,1)+" кг":"—","Записать измерение","weight"):""
  };
  const visible=atelierWidgetOrder.map(key=>tiles[key]).filter(Boolean);
  return visible.length?'<section class="atelier-widget-section"><div class="row between"><h2>Показатели дня</h2><button class="btn plain" data-widget-order>Настроить</button></div><div class="adaptive-metric-grid">'+visible.join("")+'</div></section>':"";
}
function atelierSleepMinutes(minutes){
  const n=Math.round(minutes);return (n>=60?Math.floor(n/60)+" ч ":"")+(n%60)+" мин";
}
function atelierSleepCard(date){
  if(date>today())return "";
  const t=Health.sleepTimeline(Health.state(S),date);
  if(t.status==="unavailable")return "";
  if(t.status==="legacy")return '<section class="card atelier-sleep-card"><h2>Стадии сна</h2><p class="muted">Есть только данные о длительности сна. Обновите данные с устройства, если оно отслеживает стадии сна.</p></section>';
  const stages=[["awake","Бодрствование"],["rem","Быстрый сон (REM)"],["light","Лёгкий / основной сон"],["deep","Глубокий сон"],["asleep","Сон без уточнения"],["unknown","Неизвестная стадия"]];
  const visible=stages.filter(([key])=>t.duration[key]>0);
  const total=t.end-t.start;
  const X=ms=>6+308*(ms-t.start)/total;
  const clock=ms=>new Date(ms+(t.offset??0)*60000).toISOString().slice(11,16);
  const source=JSON.parse(t.source);
  const label=Health.providers[source[0]]+" · "+source[1];
  const blocks=t.segments.map(s=>{const lane=visible.findIndex(([k])=>k===s.kind);if(lane<0)return "";return `<rect class="sleep-stage-${s.kind}" x="${X(s.start).toFixed(3)}" y="${8+lane*20}" width="${(X(s.end)-X(s.start)).toFixed(3)}" height="13" rx="2"/>`;}).join("");
  return `<section class="card atelier-sleep-card"><div class="atelier-recovery-heading"><div><small>Измерения устройства</small><h2>Стадии сна</h2></div></div><p class="atelier-health-origin">${esc(label)}</p>
    <figure class="atelier-sleep-chart"><svg viewBox="0 0 320 ${visible.length*20+18}" role="img" aria-label="Записанные интервалы стадий сна. Суммы приведены под графиком.">${visible.map((_,i)=>`<line x1="6" x2="314" y1="${14+i*20}" y2="${14+i*20}" stroke="currentColor" opacity=".08"/>`).join("")}${blocks}</svg><div class="atelier-sleep-axis"><span>${clock(t.start)}</span><span>${clock(t.start+total/2)}</span><span>${clock(t.end)}</span></div><figcaption class="muted">${t.offset===null?"Время UTC: пояс источника неизвестен.":"Шкала в часовом поясе начала записи."} Пропуски не означают бодрствование.</figcaption></figure>
    <div class="atelier-sleep-legend">${visible.map(([key,title])=>`<div><span><i class="sleep-stage-${key}"></i>${title}</span><b>${atelierSleepMinutes(t.duration[key])}</b></div>`).join("")}</div>
    ${t.status==="partial"?'<p class="muted">Часть интервалов не содержит стадий.</p>':""}${t.provider==="apple"?'<p class="muted">Apple: показаны интервалы сна, закончившиеся в выбранную дату. Бодрствование пока не импортируется.</p>':""}${t.corrected?'<p class="muted">Если вы измените длительность сна вручную, график стадий с устройства останется прежним.</p>':""}<p class="muted">Стадии определяются устройством приблизительно и не являются медицинским исследованием сна.</p></section>`;
}
function atelierRecoveryOverview(date){
  const past=date<=today(),r=past?recoveryDay(date):{};
  const sleep=past?atelierHealthObservation("sleep",date):{value:null,label:""},pulse=past?atelierHealthObservation("resting",date):{value:null,label:""};
  const values=[["Сон",r.sleep??sleep.value,"ч",r.sleep!=null?"Ручная запись":sleep.value!=null?sleep.label:""],["Пульс покоя",r.pulse??pulse.value,"уд/мин",r.pulse!=null?"Ручная запись":pulse.value!=null?pulse.label:""],["Самочувствие",r.feeling,"из 5",r.feeling!=null?"Самооценка":""],["Готовность",r.readiness,"из 5",r.readiness!=null?"Самооценка":""]];
  const observed=values.filter(([,v])=>Number.isFinite(v)).length;
  const water=Number.isFinite(S.water[date])?S.water[date]:null,goal=goalsAt(date).water;
  const hasGoal=Number.isFinite(goal)&&goal>0;
  return `<section class="card atelier-recovery-overview"><div class="atelier-recovery-heading"><div><small>Личные наблюдения</small><h2>Восстановление</h2></div><span class="muted">${observed} из 4 показателей</span></div><div class="atelier-recovery-metrics">${values.map(([label,v,unit,source])=>`<div><span>${label}</span><strong>${Number.isFinite(v)?num(v,1):"—"} <small>${unit}</small></strong>${source?`<small class="atelier-health-origin">${esc(source)}</small>`:""}</div>`).join("")}</div><p class="muted">${!past?"Будущая дата — наблюдений пока нет.":observed?"Записанные значения, не оценка медицинской готовности.":"Заполните известные показатели — оценка не подставляется автоматически."}</p>${past?'<button class="btn full" data-action="athlete-recovery">Записать самочувствие</button>':""}${(sleep.conflict&&r.sleep==null)||(pulse.conflict&&r.pulse==null)?'<p class="muted">Источник сна или пульса не определён. Выберите его в настройках данных здоровья.</p>':""}<button class="btn plain full" data-action="nav" data-page="settings" data-section="settings-health">Источники данных и часы</button></section>
  ${showWidget("water")?`<section class="card atelier-water-card"><div class="atelier-recovery-heading"><div><small>Дневник воды</small><h2>${water===null?"—":num(water)} <small>мл</small></h2></div><span class="muted">${hasGoal?"Цель "+num(goal)+" мл":"Цель не задана"}</span></div>${hasGoal?`<div class="atelier-water-meter" role="img" aria-label="${water===null?"Нет записи воды":num(water)+" из "+num(goal)+" мл"}"><i style="width:${Math.max(0,Math.min(100,(water??0)/goal*100))}%"></i></div>`:""}<div class="atelier-water-actions"><button class="btn secondary" data-action="water" data-delta="250">+250 мл</button><button class="iconbtn" data-action="water" data-delta="-250" aria-label="Убрать 250 мл" ${!(water>0)?"disabled":""}>−</button></div></section>`:""}`;
}
function adaptiveFocusPanel(date) {
  if(adaptiveFocus==="fuel")return "";
  if(adaptiveFocus==="recover")return atelierRecoveryOverview(date);
  const past=date<=today(),training=daySport(date),r=past?recoveryDay(date):{};
  const minutes=training.reduce((sum,x)=>sum+(Number.isFinite(x.minutes)?x.minutes:0),0);
  const train=adaptiveFocus==="train";
  const title=train?"Нагрузка за день":"Восстановление";
  const value=train?(training.length?num(minutes):"—"):(r.sleep==null?"—":num(r.sleep,1));
  const unit=train?"мин записано":"ч сна";
  const description=train?(training.length?num(training.length)+" записанных занятий":"Тренировки за день не записаны"):(past?(r.sleep==null?"Нет записи сна":"Сон по вашей записи"):"За будущую дату нет наблюдений");
  const detail=train?"Откройте журнал тренировок, чтобы записать занятие или посмотреть историю.":(past?(r.readiness==null?"Готовность не отмечена.":"Самооценка готовности: "+num(r.readiness,1)+"/5."):"Восстановление можно записать за текущую или прошедшую дату.");
  const action=train?'<button class="hero-button full" data-action="nav" data-page="sport">Открыть тренировки</button>':(past?'<button class="hero-button full" data-action="athlete-recovery">Записать самочувствие</button>':"");
  return '<section class="evo-energy adaptive-summary atelier-focus-summary" aria-label="'+title+'"><div class="evo-energy-head"><h2>'+title+'</h2></div><div class="evo-energy-reading"><strong>'+value+'</strong><span>'+unit+'</span></div><p class="evo-energy-context">'+description+'</p><p class="adaptive-detail">'+detail+'</p>'+action+'</section>';
}
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-adaptive-focus]");
  if(!button||!["fuel","train","recover"].includes(button.dataset.adaptiveFocus))return;
  adaptiveFocus=button.dataset.adaptiveFocus;
  render();
  document.querySelector('[data-adaptive-focus="'+adaptiveFocus+'"]')?.focus({preventScroll:true});
});

// Swiss Sport is an independent visual layout; Atelier remains selectable.
let swissLayout=true;
try{swissLayout=localStorage.getItem("syto-home-layout")!=="atelier";}catch{}
function swissHomeMode(){return swissLayout?'<button class="swiss-layout-switch" type="button" data-swiss-layout>Стиль: Sport</button>':'<button class="swiss-layout-switch" type="button" data-swiss-layout>Стиль: Atelier</button>';}
document.addEventListener("click",e=>{if(!e.target.closest("[data-swiss-layout]"))return;swissLayout=!swissLayout;try{localStorage.setItem("syto-home-layout",swissLayout?"sport":"atelier");}catch{}render();});
function swissNumber(n,d=0){return Number.isFinite(n)?num(n,d):"—";}
let swissWeekEnd=null;
function swissHome(){
  const actual=recorded(day)?totals(day):null,g=goalsAt(day),k=actual?.k??null;
  const known=Number.isFinite(k),goal=Number.isFinite(g.k)&&g.k>0;
  const percent=known&&goal?Math.round(k/g.k*100):null;
  const past=day<=today(),r=past?recoveryDay(day):{},sleep=past?atelierHealthObservation("sleep",day):{value:null},steps=past?atelierHealthObservation("steps",day):{value:null};
  const sl=r.sleep??sleep.value,work=daySport(day),mins=work.reduce((s,w)=>s+(Number.isFinite(w.minutes)?w.minutes:0),0);
  const mealCount=new Set(dayFood(day).filter(x=>MEALS.includes(x.meal)).map(x=>x.meal)).size;
  const reading=Number.isFinite(sl)?atelierSleepMinutes(sl*60):"—";
  const heading=day===today()?"ТВОЙ ДЕНЬ":day===shift(today(),-1)?"ВЧЕРА":day===shift(today(),1)?"ЗАВТРА":"ТВОЙ ДНЕВНИК";
  return `<div class="swiss-home"><div class="swiss-top"><label class="date-field"><span>${esc(dateLabel(day))} ⌄</span><input id="dateInput" type="date" value="${day}" aria-label="Выбрать дату"></label>${swissHomeMode()}</div>
    <div class="swiss-hero"><div><small>СЫТО / ДНЕВНИК</small><h1>${heading}<br>В ЦИФРАХ<span>.</span></h1><p>Питание · Движение · Восстановление</p></div><div class="swiss-mark" aria-hidden="true"><i></i><i></i></div></div>
    ${adaptiveWeek()}
    <section class="swiss-energy">${homeStyle.preset!=="plain"?`<div class="swiss-photo">${adaptiveBackdrop(homeStyle)}</div>`:""}<div class="swiss-overline"><b>КАЛОРИИ</b><span>${percent===null?"":percent+"%"}</span></div><div class="swiss-energy-number"><strong>${swissNumber(k)}</strong><span>${goal?"/ "+num(g.k)+" ккал":"ккал"}</span></div><div class="swiss-track"><i style="width:${percent===null?0:Math.max(0,Math.min(100,percent))}%"></i></div><div class="swiss-energy-footer"><span>${known&&goal?(k>g.k?"Сверх ориентира ":"Осталось ")+num(Math.abs(g.k-k))+" ккал":known?"Записано за день":"Нет данных"}</span><button data-action="addfood" class="swiss-add">+ Еда</button></div><div class="swiss-macro">${[["p","Белки"],["f","Жиры"],["c","Углеводы"]].map(([key,label])=>`<div><small>${label}</small><b>${swissNumber(actual?.[key],1)} <small>г</small></b></div>`).join("")}</div></section>
    <div class="swiss-tiles"><button data-action="nav" data-page="food"><span class="swiss-tile-top">${icon("food")} ${icon("right")}</span><b>Питание</b><small>${mealCount} из ${MEALS.length} приёмов</small></button><button data-action="nav" data-page="sport"><span class="swiss-tile-top">${icon("sport")} ${icon("right")}</span><b>Тренировки</b><small>${work.length?num(mins)+" мин":"Нет записей"}</small></button>
    <button data-action="nav" data-page="sport" data-section="sport-history"><span class="swiss-tile-top">${icon("chart")} ${icon("right")}</span><small>Шаги</small><strong>${swissNumber(steps.value)}</strong><small>${steps.value==null?"Нет данных устройства":"Данные устройства"}</small></button><button data-swiss-sleep><span class="swiss-tile-top"><span aria-hidden="true">☾</span> ${icon("right")}</span><small>Сон</small><strong>${reading}</strong><small>${r.sleep!=null?"Ручная запись":sl!=null?"Данные устройства":"Нет записи"}</small></button></div>
    <button class="swiss-recover" data-swiss-sleep><span class="swiss-bolt">↗</span><span><b>Восстановление</b><small>${r.feeling!=null?"Самочувствие "+r.feeling+"/5":"Сон и личные наблюдения"}</small></span>${icon("right")}</button>
    <div class="swiss-more"><button class="btn secondary" data-action="scan-direct">Штрихкод</button><button class="btn secondary" data-home-style>Фон и оформление</button></div>
    <details class="swiss-extra"><summary>Дополнительные показатели и планирование</summary>${adaptiveMetrics(day)}${dayWorkspace(day)}</details></div>`;
}
function swissSleep(){
  const end=swissWeekEnd&&day>=shift(swissWeekEnd,-6)&&day<=swissWeekEnd?swissWeekEnd:day;swissWeekEnd=end;const days=Array.from({length:7},(_,i)=>shift(end,i-6)),rows=days.map(date=>{const r=date<=today()?recoveryDay(date):{},o=date<=today()?atelierHealthObservation("sleep",date):{value:null};return {date,value:r.sleep??o.value,source:r.sleep!=null?"Ручная запись":o.label||""};});
  const known=rows.filter(x=>Number.isFinite(x.value)),avg=known.length?known.reduce((a,x)=>a+x.value,0)/known.length:null,max=Math.max(10,...known.map(x=>x.value));
  const selected=rows.find(x=>x.date===day);
  return `<div class="swiss-home swiss-sleep"><div class="swiss-top"><button class="btn plain" data-swiss-back>‹ Главная</button>${swissHomeMode()}</div><div class="swiss-hero"><div><small>RECOVERY / 07</small><h1>СОН<br>ЗА НЕДЕЛЮ<span>.</span></h1><p>Продолжительность и история по дням</p></div><div class="swiss-mark" aria-hidden="true"><i></i><i></i></div></div>
    <div class="swiss-period"><button type="button" data-swiss-week="-7" aria-label="Предыдущие семь дней">‹</button><span>${esc(dateLabel(days[0]))} — ${esc(dateLabel(end))}</span><button type="button" data-swiss-week="7" aria-label="Следующие семь дней">›</button></div><section class="swiss-week"><div class="swiss-overline"><b>СРЕДНЯЯ ДЛИТЕЛЬНОСТЬ</b><span>${known.length}/7 дней</span></div><div class="swiss-energy-number"><strong>${avg===null?"—":atelierSleepMinutes(avg*60)}</strong></div>
    <div class="swiss-week-chart"><div class="swiss-y-axis"><span>${num(max,1)} ч</span><span>${num(max/2,1)} ч</span><span>0</span></div><div class="swiss-bars">${rows.map(x=>`<button type="button" data-home-day="${x.date}" aria-pressed="${x.date===day}" aria-label="${esc(dateLabel(x.date))}, ${Number.isFinite(x.value)?atelierSleepMinutes(x.value*60):"нет данных"}"><span class="swiss-bar-space">${Number.isFinite(x.value)?`<i style="height:${x.value/max*100}%"></i>`:'<em>—</em>'}</span><small>${esc(new Date(x.date+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"short"}))}</small><b>${Number.isFinite(x.value)?num(x.value,1):"—"}</b></button>`).join("")}</div></div><p class="swiss-chart-note">Часы сна по дням. Пропуски не считаются нулём.</p></section>
    <section class="swiss-night"><div class="swiss-overline"><b>${esc(dateLabel(day))}</b><span>${selected.source?esc(selected.source):"Нет записи"}</span></div><strong>${Number.isFinite(selected.value)?atelierSleepMinutes(selected.value*60):"—"}</strong>${day<=today()?'<button class="btn secondary" data-action="athlete-recovery">Записать самочувствие</button>':""}</section>
    ${atelierSleepCard(day)}${atelierRecoveryOverview(day)}${atelierDeviceSummary(day,"recovery")}<button class="btn secondary full" data-action="nav" data-page="progress" data-section="progress-recovery">Вся аналитика восстановления</button></div>`;
}
document.addEventListener("click",e=>{const w=e.target.closest("[data-swiss-week]");if(w&&["-7","7"].includes(w.dataset.swissWeek)){const delta=Number(w.dataset.swissWeek);swissWeekEnd=shift(swissWeekEnd||day,delta);day=shift(day,delta);render();return;}if(e.target.closest("[data-swiss-sleep]")){adaptiveFocus="recover";swissWeekEnd=day;render();window.scrollTo(0,0);}else if(e.target.closest("[data-swiss-back]")){adaptiveFocus="fuel";render();window.scrollTo(0,0);}});
function home() {
  if((!familyFullWorkspace()||familyCustomOrder())&&adaptiveFocus!=="recover")return familyModuleHome();
  if(orbitEnabled())return orbitHome();
  if(swissLayout)return adaptiveFocus==="recover"?swissSleep():swissHome();
  const actual = recorded(day) ? totals(day) : null;
  const goals = goalsAt(day);
  const calories = actual?.k ?? null;
  const target = goals.k;
  const visibleDate = new Date(day + "T12:00:00").toLocaleDateString("ru-RU", {
    weekday: "long", day: "numeric", month: "long",
  });
  const grouped = new Map(MEALS.map((meal) => [meal, []]));
  for (const item of dayFood(day)) { if (grouped.has(item.meal)) grouped.get(item.meal).push(item); }
  const statuses = MEALS.map((meal) => {
    const food = grouped.get(meal) || [];
    const energy = food.length ? E.sum(food).k : null;
    return `<div class="meal-line everyday-meal"><button class="meal-open" data-action="${food.length ? "edit-meal" : "addfood"}" data-meal="${meal}"><span>${meal}</span><small>${food.length ? "Позиций: " + num(food.length) : "Нет записей"}</small></button>
      <span class="muted everyday-meal-energy">${food.length ? (energy === null ? "— ккал" : num(energy) + " ккал") : "—"}</span>
      <button class="iconbtn" data-action="addfood" data-meal="${meal}" aria-label="Добавить продукты, ${meal}">${icon("plus")}</button></div>`;
  }).join("");
  const macros = [["p", "Белки"], ["f", "Жиры"], ["c", "Углеводы"]].map(([key, label]) => {
    const entries = actual?.[key] ?? null;
    const goal = goals[key];
    return `<div><span>${label}</span><strong>${fmt(entries, 1)} <small>г</small></strong>
      ${goal ? `<small>Ориентир ${num(goal)} г</small>` : ""}${goal > 0 && entries !== null ? `<span class="adaptive-macro-track" role="img" aria-label="${label}: ${num(entries,1)} из ${num(goal)} г"><i style="width:${Math.max(0,Math.min(100,entries/goal*100))}%"></i></span>` : ""}</div>`;
  }).join("");
  return `<div class="evo-day-heading"><div><p class="evo-date-label">${esc(visibleDate)}</p><h1>${day === today() ? "Сегодня" : day === shift(today(),-1) ? "Вчера" : day === shift(today(),1) ? "Завтра" : "Дневник"}</h1></div><div class="everyday-date-tools"><label class="date-field everyday-date-field"><span aria-hidden="true">${day.split("-").reverse().join(".")}</span><input id="dateInput" type="date" value="${day}" aria-label="Выбрать дату"></label>${day !== today() ? '<button class="btn secondary" data-action="today">Сегодня</button>' : ""}</div></div>
    ${swissHomeMode()}${adaptiveWeek()}
    <div class="evo-day-layout adaptive-home">
    ${adaptiveContext()}${adaptiveFocusPanel(day)}
    ${adaptiveFocus==="fuel"?`<section class="atelier-nutrition" aria-label="Питание за день">
      ${atelierEnergyRing(actual,goals)}
      <div class="atelier-macros">${macros}</div>
      <div class="atelier-food-actions"><button class="btn full" data-action="addfood">${icon("plus")} Записать еду</button><button class="btn secondary" data-action="scan-direct" aria-label="Сканировать штрихкод">Штрихкод</button></div>
    </section>`:""}
    ${adaptiveFocus==="fuel"?`<section class="card meal-overview evo-meals everyday-meals"><div class="row between"><h2>Приёмы пищи</h2><button class="btn plain" data-action="nav" data-page="food">Все записи</button></div>${statuses}</section>${adaptiveMetrics(day)}${dayWorkspace(day)}`:adaptiveFocus==="train"?`${atelierDeviceSummary(day,"activity")}${adaptiveMetrics(day)}`:`${atelierSleepCard(day)}${atelierDeviceSummary(day,"recovery")}<section class="card"><button class="btn secondary full" data-action="nav" data-page="progress" data-section="progress-recovery">История и аналитика восстановления</button></section>`}
    </div>`;
}

function dayWorkspace(date,{profilePrompt=true}={}) {
  return `<section class="card signature-quick evo-day-tasks"><h2>Планирование</h2>
      <div class="evo-task-list">
        <button class="evo-task" data-action="open-planner"><span>План питания</span><small>Меню и покупки</small>${icon("right")}</button>
      </div>
    </section>

    ${profilePrompt&&!S.person.goal ? '<section class="card profile-prompt"><h2>Ваши ориентиры</h2><p class="muted">Укажите цель и уровень активности, чтобы рассчитать ориентиры питания.</p><button class="btn secondary" data-action="profile-start">Заполнить профиль</button></section>' : ""}
    ${completion22()}
    <details class="card everyday-insights"><summary>Аналитика недели</summary>${intelligenceWeekPanel()}</details>
    ${showWidget("coach")&&!orbitEnabled() ? '<details class="card coach-panel"><summary>Подбор еды</summary>' + coach22() + '</details>' : ""}`;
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
