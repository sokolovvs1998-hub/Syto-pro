"use strict";
// Orbit visual layer — approved artwork, no synthetic health measurements.
const ORBIT_KEY="syto-orbit-layout-v1";
let orbitTheme="organic",orbitAccent="green",orbitEffects=true;
try{const p=JSON.parse(localStorage.getItem(ORBIT_KEY)||"null");if(p){if(["organic","organic-dark","orbit","light","amber","atelier","sport"].includes(p.theme))orbitTheme=p.theme;if(["violet","blue","cyan","green","amber","pink"].includes(p.accent))orbitAccent=p.accent;orbitEffects=p.effects!==false;}}catch{}
function orbitOrganic(){return ["organic","organic-dark"].includes(orbitTheme);}
function orbitEnabled(){return orbitOrganic()||["orbit","light","amber"].includes(orbitTheme);}
function orbitApply(){const el=document.documentElement;el.dataset.orbit=orbitEnabled()?orbitTheme:"off";el.dataset.orbitAccent=orbitAccent;el.dataset.orbitEffects=String(orbitEffects);if(orbitEnabled())el.dataset.theme=["light","organic"].includes(orbitTheme)?"light":"dark";else swissLayout=orbitTheme==="sport";}
function orbitSave(){try{localStorage.setItem(ORBIT_KEY,JSON.stringify({theme:orbitTheme,accent:orbitAccent,effects:orbitEffects}));}catch{}}
let orbitSleepTab="sleep";
function orbitVal(v,d=0){return Number.isFinite(v)?num(v,d):"—";}
function orbitRatio(value,target){return Number.isFinite(value)&&Number.isFinite(target)&&target>0?Math.max(0,Math.min(1,value/target)):null;}
function orbitCircle(id,fraction,style="violet",size=200){
  const p=Number.isFinite(fraction)?Math.max(0,Math.min(1,fraction)):0;
  const uid="orbit-"+id;
  return `<svg class="orbit-circle orbit-circle-${style}" viewBox="0 0 220 220" aria-hidden="true"><defs><linearGradient id="${uid}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="var(--orbit-ring-start)"/><stop offset=".56" stop-color="var(--orbit-ring-mid)"/><stop offset="1" stop-color="var(--orbit-ring-end)"/></linearGradient></defs><circle cx="110" cy="110" r="96" class="orbit-ring-track"/><circle cx="110" cy="110" r="96" pathLength="100" class="orbit-ring-fill" stroke="url(#${uid})" stroke-dasharray="${p*100} 100" transform="rotate(-90 110 110)" ${p===0?'visibility="hidden"':""}/>${p>0?`<circle cx="${110+96*Math.sin(p*2*Math.PI)}" cy="${110-96*Math.cos(p*2*Math.PI)}" r="4" fill="var(--orbit-ring-end)"/>`:""}</svg>`;
}
function orbitSleepObservation(manual,device){
 if(Number.isFinite(manual)&&manual>=0&&manual<=24)return {value:manual,source:"Ручная запись",kind:"manual",conflict:false};
 if(device?.conflict)return {value:null,source:"Выберите источник сна",kind:"missing",conflict:true};
 if(Number.isFinite(device?.value)&&device.value>=0&&device.value<=24)return {value:device.value,source:device.label||"Измерение устройства",kind:"device",conflict:false};
 return {value:null,source:"",kind:"missing",conflict:false};
}
function orbitReading(date){
 const past=date<=today(),r=past?recoveryDay(date):{},sleep=past?atelierHealthObservation("sleep",date):null,steps=past?atelierHealthObservation("steps",date):{value:null};
 const observation=orbitSleepObservation(r.sleep,sleep);
 const session=past&&observation.value===null&&!observation.conflict&&typeof watchSession==="function"?watchSession(date):"";
 return {r,session,sleep:observation.value,sleepSource:observation.source||session,sleepKind:observation.kind,sleepConflict:observation.conflict,steps:steps.value};
}
function orbitSleepWeek(readings){
 const known=readings.filter(r=>Number.isFinite(r.sleep)&&r.sleep>=0&&r.sleep<=24);
 return {average:known.length?known.reduce((sum,r)=>sum+r.sleep,0)/known.length:null,count:known.length,manual:known.filter(r=>r.sleepKind==="manual").length,device:known.filter(r=>r.sleepKind==="device").length};
}
function orbitSleepText(v){return Number.isFinite(v)?atelierSleepMinutes(v*60):"—";}
function orbitPlanet(){return '<div class="orbit-space" aria-hidden="true"><i class="orbit-planet"></i><i class="orbit-horizon"></i><i class="orbit-star"></i></div>';}
function orbitDate(){return `<div class="orbit-date">${datebar()}</div>`;}
function orbitMacroTracks(t,g){
 return '<div class="family-macro-tracks">'+[["p","Белки","protein"],["f","Жиры","fat"],["c","Углеводы","carb"]].map(([k,label,kind])=>{
 const v=t?.[k],goal=g[k],q=orbitRatio(v,goal);
 const reading=orbitVal(v,1)+(Number.isFinite(goal)&&goal>0?" / "+num(goal,1):"")+" г";
 const bar=q===null&&orbitOrganic()?"":'<div class="family-track" aria-hidden="true"><i style="width:'+((q??0)*100)+'%"></i></div>';
 return '<div class="family-macro '+kind+'"><span>'+label+'</span><b>'+esc(reading)+'</b>'+bar+'</div>';
 }).join("")+'</div>';
}
function orbitQuickIcon(kind){
 const shapes={scan:'<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M7 8v8m3-8v8m4-8v8m3-8v8"/>',recipe:'<path d="M7 14a5 5 0 0 1-2-9 5 5 0 0 1 7-2 5 5 0 0 1 7 2 5 5 0 0 1-2 9v6H7zm0 3h10"/>',star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>'};
 return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[kind]||"")+'</svg>';
}
// The editor and home share exactly the same card markup and real readings.
function orbitEnergyCard(t,g,style,preview=false){
 if(orbitOrganic())return organicEnergyCard(t,g,style,preview);
 const hasGoal=Number.isFinite(g.k)&&g.k>0,calories=Number.isFinite(t?.k)?num(t.k):"—";
 const backdrop=style&&style.preset!=="plain"?adaptiveBackdrop(style):"";
 const ring=orbitCircle(preview?"style-preview":"home",orbitRatio(t?.k,g.k))+'<span class="orbit-ring-center"><strong>'+calories+'</strong><small>ккал</small><small>'+(hasGoal?"из "+num(g.k):"Цель не задана")+'</small></span>';
 return '<div class="family-energy-card'+(preview?' family-energy-preview':'')+'">'+backdrop+'<div class="family-energy-heading"><h2>Питание за день</h2>'+(preview?'':'<button class="iconbtn" data-home-style aria-label="Настроить фон карточки">'+icon("gear")+'</button>')+'</div><div class="family-energy-layout">'+(preview?'<div class="orbit-hero-ring" aria-hidden="true">'+ring+'</div>':'<button type="button" class="orbit-hero-ring" data-action="nav" data-page="food" data-section="food-journal" aria-label="Открыть дневник питания">'+ring+'</button>')+orbitMacroTracks(t,g)+'</div><p class="family-energy-note">'+(t?Number.isFinite(t.k)?"Записано в дневнике":"Калорийность не уточнена":"Нет записей питания")+'</p></div>';
}
function orbitHome(){
 if(adaptiveFocus==="recover")return orbitSleepPage();
 if(orbitOrganic())return organicHome();
 const t=recorded(day)?totals(day):null,g=goalsAt(day),v=orbitReading(day);
 const title=day===today()?"Сегодня":day===shift(today(),-1)?"Вчера":day===shift(today(),1)?"Завтра":dateLabel(day);
 const calories=Number.isFinite(t?.k)?num(t.k):"—";
 return '<div class="orbit-screen orbit-home"><section class="orbit-day-control" aria-label="Дата дневника"><div class="row between orbit-day-heading"><h1><strong>'+esc(title)+'</strong></h1>'+(day!==today()?'<button type="button" class="btn secondary" data-action="today">К сегодняшнему дню</button>':'')+'</div>'+adaptiveWeek(true)+'</section>'+
 '<section class="orbit-hero">'+orbitEnergyCard(t,g,typeof homeStyle!=="undefined"?homeStyle:null)+'</section>'+
 '<div class="family-quick" aria-label="Быстрые действия"><button type="button" data-action="addfood">'+icon("plus")+'<span>Записать еду</span></button><button type="button" data-action="scan-direct">'+orbitQuickIcon("scan")+'<span>Штрихкод</span></button><button type="button" data-action="nav" data-page="food" data-section="food-recipes">'+orbitQuickIcon("recipe")+'<span>Рецепты</span></button><button type="button" data-action="orbit-favorites">'+orbitQuickIcon("star")+'<span>Избранное</span></button></div>'+
 '<div class="orbit-triad">'+(showWidget("recovery")?'<button data-action="orbit-sleep"><i>☾</i><small>Сон</small><b>'+orbitSleepText(v.sleep)+'</b></button>':'')+'<button data-action="nav" data-page="food" data-section="food-journal"><i>'+icon("food")+'</i><small>Калории</small><b>'+calories+'</b></button>'+(showWidget("sport")?'<button data-action="nav" data-page="sport" data-section="sport-history"><i>'+icon("sport")+'</i><small>Шаги</small><b>'+orbitVal(v.steps)+'</b></button>':'')+'</div>'+
 '<button class="orbit-recovery-link" data-action="orbit-sleep"><span class="orbit-orb-icon">✧</span><span><b>Восстановление</b><small class="family-readiness">Готовность: <strong>'+(Number.isFinite(v.r.readiness)?num(v.r.readiness)+"/5":"—")+'</strong> · самооценка</small><small>'+(Number.isFinite(v.r.feeling)?"Самочувствие: "+v.r.feeling+" из 5":"Сон, пульс и самочувствие")+'</small></span>'+icon("right")+'</button><button type="button" class="btn secondary full" data-action="athlete-start">'+icon("sport")+' Тренировка</button>'+
 everydayWater(day)+familyTrainingContext()+familyWeekDigest()+(showWidget("coach")?orbitCoachPanel():"")+'<details class="orbit-extra" data-orbit-remember="day-metrics"><summary>Показатели и планирование</summary>'+adaptiveMetrics(day,{omitWater:true})+dayWorkspace(day)+'</details></div>';
}
const orbitStageLabels={deep:"Глубокий",light:"Основной",rem:"REM (быстрый)",awake:"Бодрствование",asleep:"Без уточнения",unknown:"Неизвестная стадия"};
let orbitNightSelection=null,orbitSleepWeekEnd=null;
function orbitNightPoint(t,fraction){
 if(!t||!(t.end>t.start)||!Number.isFinite(fraction))return null;
 const f=Math.max(0,Math.min(1,fraction)),at=Math.min(t.end-1,t.start+f*(t.end-t.start));
 const segment=t.segments.find(s=>s.start<=at&&at<s.end)||null;
 return {fraction:f,at,segment};
}
function orbitNightFraction(x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y)||Math.hypot(x,y)<.18)return null;
 return ((Math.atan2(x,-y)/(2*Math.PI))+1)%1;
}
function orbitNightClock(ms,offset){return new Date(ms+(offset??0)*60000).toISOString().slice(11,16);}
function orbitSleepArc(t){
 if(!t||!["recorded","partial"].includes(t.status)||!(t.end>t.start))return "";
 const span=t.end-t.start;
 return `<svg viewBox="0 0 240 240" class="orbit-sleep-arc" role="img" aria-label="Стадии сна по времени от начала записи. Пропуски оставлены пустыми."><circle cx="120" cy="120" r="103" class="orbit-sleep-track"/>${t.segments.map(s=>`<circle cx="120" cy="120" r="103" class="orbit-stage-${s.kind}" pathLength="100" stroke-dasharray="${(s.end-s.start)/span*100} 100" stroke-dashoffset="${-(s.start-t.start)/span*100}" transform="rotate(-90 120 120)"/>`).join("")}<circle class="orbit-night-marker" cx="120" cy="17" r="5" visibility="hidden"/></svg>`;
}
function orbitNightInspect(fraction){
 const ring=document.querySelector("[data-orbit-night]"),reading=document.getElementById("orbitNightReading");
 if(!ring||!reading)return;
 const t=Health.sleepTimeline(Health.state(S),day),point=orbitNightPoint(t,fraction);
 if(!point)return;
 orbitNightSelection={date:day,fraction:point.fraction};
 const s=point.segment,clock=ms=>orbitNightClock(ms,t.offset),text=s?orbitStageLabels[s.kind]+" · "+clock(s.start)+"–"+clock(s.end):"Нет данных · "+clock(point.at);
 reading.textContent=text;
 ring.setAttribute("aria-valuenow",String(Math.round(point.fraction*100)));
 ring.setAttribute("aria-valuetext",text);
 const marker=ring.querySelector(".orbit-night-marker"),angle=point.fraction*2*Math.PI;
 if(marker){marker.setAttribute("cx",String(120+103*Math.sin(angle)));marker.setAttribute("cy",String(120-103*Math.cos(angle)));marker.setAttribute("visibility","visible");}
}
let orbitNightGesture=null;
function orbitInspectPointer(e,ring){
 const box=ring.getBoundingClientRect(),x=(e.clientX-box.left-box.width/2)/(box.width/2),y=(e.clientY-box.top-box.height/2)/(box.height/2);
 const f=orbitNightFraction(x,y);if(f!==null)orbitNightInspect(f);
}
document.addEventListener("pointerdown",e=>{
 const ring=e.target.closest("[data-orbit-night]");if(!ring||!e.isPrimary||e.button!==0)return;
 const box=ring.getBoundingClientRect(),radius=Math.hypot((e.clientX-box.left-box.width/2)/(box.width/2),(e.clientY-box.top-box.height/2)/(box.height/2));
 if(radius<.60||radius>1.12)return;
 orbitNightGesture={id:e.pointerId,ring,x:e.clientX,y:e.clientY,active:e.pointerType==="mouse"};
 if(orbitNightGesture.active){ring.setPointerCapture?.(e.pointerId);orbitInspectPointer(e,ring);}
});
document.addEventListener("pointermove",e=>{
 const g=orbitNightGesture;if(!g||g.id!==e.pointerId||!g.ring.isConnected)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.active&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){orbitNightGesture=null;return;}
 if(!g.active&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.4){g.active=true;g.ring.setPointerCapture?.(e.pointerId);}
 if(g.active)orbitInspectPointer(e,g.ring);
});
document.addEventListener("pointerup",e=>{const g=orbitNightGesture;orbitNightGesture=null;if(g&&g.id===e.pointerId&&g.ring.isConnected&&(g.active||Math.hypot(e.clientX-g.x,e.clientY-g.y)<12))orbitInspectPointer(e,g.ring);});
document.addEventListener("pointercancel",()=>{orbitNightGesture=null;});
document.addEventListener("keydown",e=>{
 const ring=e.target.closest("[data-orbit-night]");if(!ring||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
 e.preventDefault();
 const current=orbitNightSelection?.date===day?orbitNightSelection.fraction:0;
 orbitNightInspect(e.key==="Home"?0:e.key==="End"?1:current+(["ArrowRight","ArrowUp"].includes(e.key)?.02:-.02));
});
function orbitRestoreNight(){if(orbitNightSelection?.date===day)orbitNightInspect(orbitNightSelection.fraction);}
function orbitSleepStages(t){
 if(!["recorded","partial"].includes(t.status))return '<p class="orbit-subtle">Стадии сна пока не получены с устройства.</p>';
 const span=t.end-t.start;
 const bars=t.segments.map(s=>`<i class="orbit-stage-${s.kind}" style="left:${(s.start-t.start)/span*100}%;width:${(s.end-s.start)/span*100}%"></i>`).join("");
 const all=Object.entries(orbitStageLabels).filter(([k])=>t.duration[k]>0);
 return `<section class="orbit-stages"><h2>Стадии сна</h2><div class="orbit-stage-bar" role="img" aria-label="Последовательность записанных стадий">${bars}</div>${all.map(([k,label])=>`<div class="orbit-stage-row"><span><i class="orbit-stage-${k}"></i>${label}</span><b>${atelierSleepMinutes(t.duration[k])}</b><small>${Math.round(t.duration[k]*60000/span*100)}%</small></div>`).join("")}<p class="orbit-subtle">Доли от интервала записи. Пропуски не означают бодрствование.${t.provider==="apple"?" Apple: бодрствование пока не импортируется.":""}${t.status==="partial"?" Данные неполные.":""}</p></section>`;
}
function orbitHRVWeek(readings){
 const known=readings.filter(v=>!v.conflict&&Number.isFinite(v.value)&&v.value>=0&&["rmssd","sdnn"].includes(v.method)&&v.label);
 const keys=new Set(known.map(v=>JSON.stringify([v.label,v.method])));
 if(keys.size!==1)return {count:0,mean:null,method:null,points:readings.map(()=>null),mixed:keys.size>1};
 const key=[...keys][0],points=readings.map(v=>known.includes(v)&&JSON.stringify([v.label,v.method])===key?v.value:null);
 return {count:known.length,mean:known.reduce((n,v)=>n+v.value,0)/known.length,method:known[0].method,points,mixed:false};
}
function orbitHRVPanel(date){
 const past=date<=today(),v=past?atelierHealthObservation("hrv",date):{value:null,label:"",method:"",conflict:false};
 const dates=Array.from({length:7},(_,i)=>shift(date,i-6));
 const week=orbitHRVWeek(dates.map(d=>d<=today()?atelierHealthObservation("hrv",d):{value:null}));
 const method=methodNames[v.method]||"";
 const value=!v.conflict&&Number.isFinite(v.value)?num(v.value,1):"—";
 const max=Math.max(1,...week.points.filter(Number.isFinite));
 return `<section class="family-hrv-card"><small>Вариабельность сердечного ритма · ${esc(dateLabel(date))}</small><strong>${value} <small>мс</small></strong><p>${v.conflict?"Выберите источник":v.value!==null?esc([v.label,method].filter(Boolean).join(" · ")):past?"Нет измерений за эту дату":"Будущая дата"}</p>
 ${past?'<button class="btn secondary full" data-action="nav" data-page="settings" data-section="settings-health">Источники данных и часы</button>':""}</section>
 <section class="family-hrv-card"><h2>Последние 7 дней</h2><strong>${week.mean===null?"—":num(week.mean,1)} <small>мс</small></strong><small>${week.count} из 7 дней с данными${week.method?" · "+esc(methodNames[week.method]):""}</small>
 <div class="family-hrv-week">${week.points.map((n,i)=>`<button data-home-day="${dates[i]}" aria-pressed="${date===dates[i]}" aria-label="${esc(dateLabel(dates[i]))}: ${n===null?"нет данных":num(n,1)+" мс"}"><b>${n===null?"—":num(n,1)}</b><span class="family-hrv-bar"><i style="height:${n===null?0:n/max*100}%"></i></span><small>${new Date(dates[i]+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"short"})}</small></button>`).join("")}</div>
 <p class="muted">${week.mixed?"Разные методы или источники не объединяются.":"Среднее только по имеющимся измерениям одного источника и метода."} HRV не является оценкой готовности к нагрузке.</p></section>`;
}
function orbitSleepPage(){
 const v=orbitReading(day),t=day<=today()?Health.sleepTimeline(Health.state(S),day):{status:"unavailable"};
 const end=orbitSleepWeekEnd&&day>=shift(orbitSleepWeekEnd,-6)&&day<=orbitSleepWeekEnd?orbitSleepWeekEnd:day;orbitSleepWeekEnd=end;
 const days=Array.from({length:7},(_,i)=>shift(end,i-6)),readings=days.map(d=>orbitReading(d)),history=readings.map(r=>r.sleep),week=orbitSleepWeek(readings),avg=week.average;
 const max=Math.max(10,...history.filter(Number.isFinite)),clock=ms=>new Date(ms+(t.offset??0)*60000).toISOString().slice(11,16),hasStages=["recorded","partial"].includes(t.status);
 return `<div class="orbit-screen orbit-sleep"><div class="orbit-title"><button class="iconbtn" data-orbit-back data-action="orbit-back" aria-label="Главная">${icon("left")}</button><h1>Сон и восстановление</h1><button class="iconbtn" data-action="nav" data-page="settings" data-section="settings-health" aria-label="Источники данных">${icon("gear")}</button></div><nav class="orbit-segments" aria-label="Восстановление">${[["sleep","Сон"],["recovery","Восстановление"],["hrv","HRV"]].map(([k,l])=>`<button data-action="orbit-sleep-tab" data-orbit-sleep-tab="${k}" type="button" aria-pressed="${orbitSleepTab===k}">${l}</button>`).join("")}</nav>${orbitDate()}
 ${orbitSleepTab==="sleep"?`<section class="orbit-night">${orbitOrganic()&&!hasStages&&v.sleep==null?`<div class="summit-night-empty"><i>${icon("moon")}</i><strong>${v.session?"Сеанс без фаз":v.sleepConflict?"Несколько источников":day>today()?"Сон":"Сон пока не записан"}</strong></div>`:`<div class="orbit-night-ring" ${hasStages?'data-orbit-night tabindex="0" role="slider" aria-label="Позиция на круговой шкале сна" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="Начало записи"':""}>${hasStages?orbitSleepArc(t):orbitCircle("night",null)}<div class="orbit-inner-glow"></div><div class="orbit-ring-center"><i>☾</i><strong>${orbitSleepText(v.sleep)}</strong><small>${v.sleep==null?(v.session?"Сеанс без фаз":"Нет данных"):"Продолжительность сна"}</small></div></div>`}${hasStages?`<div class="orbit-night-times"><span>☾ ${clock(t.start)}</span><span>☼ ${clock(t.end)}</span></div>`:""}${hasStages?'<p class="orbit-night-reading" id="orbitNightReading" role="status">Коснитесь кольца, чтобы посмотреть стадию</p>':""}<p class="orbit-subtle">${esc(v.sleepSource||(day>today()?"Будущая дата":"Подключите источник или внесите запись"))}${hasStages&&t.offset===null?" · UTC":""}</p>${hasStages&&v.sleepKind==="manual"?'<p class="orbit-subtle">Продолжительность указана вручную, стадии получены отдельно с устройства.</p>':""}${day<=today()?'<div class="family-sleep-actions"><button class="btn secondary" data-action="athlete-recovery">Записать сон</button><button class="btn plain" data-action="nav" data-page="settings" data-section="settings-health">Источники данных</button></div>':""}</section>
 ${orbitOrganic()&&week.count===0?"":`<section class="orbit-sleep-week"><div><small>Средний сон за 7 дней</small><strong>${orbitSleepText(avg)}</strong><span>${week.count} из 7 дней с данными</span><span class="family-sleep-coverage">${week.count?"Вручную: "+week.manual+" · устройство: "+week.device:"Пока нет измерений"}</span></div><div class="orbit-mini-bars">${history.map((x,i)=>`<button data-home-day="${days[i]}" aria-pressed="${days[i]===day}" aria-label="${esc(dateLabel(days[i]))}: ${orbitSleepText(x)}">${Number.isFinite(x)?`<i style="height:${x/max*100}%"></i>`:'<em class="orbit-mini-missing">—</em>'}<small>${new Date(days[i]+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"short"})}</small></button>`).join("")}</div></section>`}${orbitOrganic()&&!hasStages?"":orbitSleepStages(t)}` :orbitSleepTab==="recovery"?atelierRecoveryOverview(day):orbitHRVPanel(day)}
 <button class="orbit-recovery-link" data-action="nav" data-page="progress" data-section="progress-recovery"><span class="orbit-orb-icon">↗</span><span><b>История восстановления</b><small>Сон, пульс и динамика</small></span>${icon("right")}</button>${day<=today()&&orbitSleepTab==="hrv"?'<button class="btn secondary full" data-action="athlete-recovery">Записать самочувствие</button>':""}</div>`;
}
function orbitMacroArc(fraction){
 const f=Number.isFinite(fraction)?Math.max(0,Math.min(1,fraction)):0;
 return `<svg viewBox="0 0 36 36" aria-hidden="true" class="orbit-macro-dial"><circle cx="18" cy="18" r="13" class="orbit-macro-base"/><circle cx="18" cy="18" r="13" pathLength="100" stroke-dasharray="${f*100} 100" transform="rotate(-90 18 18)" class="orbit-macro-value" ${f===0?'visibility="hidden"':""}/></svg>`;
}
function orbitFoodSummary(){
 const t=recorded(day)?totals(day):null,g=goalsAt(day),q=orbitRatio(t?.k,g.k);
 const balance=organicEnergyReading(t,g);
 if(orbitOrganic()&&!t)return '<section class="family-food-summary organic-journal-empty"><strong>Нет записей питания</strong>'+(balance.goal===null?"":'<span>Цель · '+num(balance.goal)+' ккал</span>')+'</section>';
 const mealEnergy=orbitOrganic()?organicMealEnergy(day):null;
 const breakdown=mealEnergy?.length>1?`<div class="organic-meal-breakdown"><div class="organic-meal-track" role="img" aria-label="Распределение записанных калорий по приёмам пищи">${mealEnergy.map((m,i)=>m.k>0?`<i style="flex-grow:${m.k};--meal-tone:var(--organic-meal-${i%5})"></i>`:"").join("")}</div><div class="organic-meal-legend">${mealEnergy.map((m,i)=>`<span><i style="background:var(--organic-meal-${i%5})"></i>${esc(m.name)} <b>${num(m.k)}</b></span>`).join("")}</div></div>`:"";
 const energy='<div class="family-food-energy"><div><small>Записано за день</small><strong>'+orbitVal(t?.k)+' <small>ккал</small></strong><span>'+(balance.goal!==null?"из "+num(g.k)+" ккал":"Цель не задана")+'</span></div>'+
   (q===null?"":'<b>'+Math.round(t.k/g.k*100)+'%</b>')+'</div>';
 const track=q===null?"":'<div class="family-track family-energy-track" aria-hidden="true"><i style="width:'+(q*100)+'%"></i></div>';
 const note=orbitOrganic()&&balance.ratio!==null?'<p class="organic-food-balance">'+esc(balance.note)+' · '+num(balance.value)+' ккал</p>':"";
 return '<section class="orbit-food-summary family-food-summary'+(orbitOrganic()?' organic-food-summary':'')+'">'+energy+track+note+orbitMacroTracks(t,g)+breakdown+'</section>';
}
function orbitMealPreview(items){
 const names=items.slice(0,2).map(x=>x.product.name);
 return names.join(" · ")+(items.length>2?" и ещё "+(items.length-2):"");
}
function orbitMealList(){
 const grouped=new Map(MEALS.map(m=>[m,[]]));
 for(const x of dayFood(day))grouped.get(x.meal)?.push(x);
 const previous=previousMealDates(S.food,day,today(),MEALS);
 return `<section class="orbit-meals"><div class="row between"><h2>Приёмы пищи</h2><button class="iconbtn" data-action="addfood" aria-label="Добавить еду">${icon("plus")}</button></div>${MEALS.map(m=>{
   const list=grouped.get(m),photo=S.foodPhotos?.find(x=>x.date===day&&x.meal===m),date=previous.get(m);
   const energy=list.length?E.sum(list).k:null;
   return `<div class="family-meal-card"><button type="button" class="orbit-meal" data-action="${list.length?"edit-meal":"addfood"}" data-meal="${m}"><span class="orbit-meal-thumb">${photo?`<img src="${esc(photo.image)}" alt="" loading="lazy">`:icon(orbitOrganic()?["sunrise","sun","moon","snack"][MEALS.indexOf(m)]:"food")}</span><span><b>${m}</b><small>${list.length?num(list.length)+" поз. · "+orbitVal(energy)+" ккал":"Нет записей"}</small></span>${icon(list.length||!orbitOrganic()?"right":"plus")}</button>${list.length?`<div class="orbit-meal-entries">${foodRows(m,list.slice(0,12))}${list.length>12?'<small>Показано 12 из '+num(list.length)+' записей · все записи в подробном дневнике</small>':''}</div>`:""}${list.length?`<div class="family-meal-actions"><button type="button" class="btn plain" data-action="orbit-meal-add" data-meal="${m}" aria-label="Добавить продукты: ${m}">${icon("plus")} Добавить</button></div>`:date?`<div class="family-meal-actions"><button type="button" class="btn plain" data-action="orbit-repeat-meal" data-meal="${m}" data-date="${esc(date)}" aria-label="Повторить ${m.toLowerCase()} от ${esc(dateLabel(date))}">Повторить · ${esc(dateLabel(date))} ${icon("right")}</button></div>`:""}</div>`;
 }).join("")}<details class="orbit-extra" data-orbit-remember="meal-details"><summary>Подробные записи и фото блюд</summary>${meals()}</details></section>`;
}
function orbitAppearance(){
 return `<section class="orbit-appearance"><h2>Оформление</h2><div class="orbit-themes">${[["organic","Высота","Светлая тема"],["organic-dark","Высота · Ночь","Тёмная тема"],["orbit","Orbit","Графит и изумруд"],["light","Light","Светлая тема"],["amber","Amber","Тёплая тема"]].map(([k,l,d])=>`<button type="button" data-action="orbit-theme" data-orbit-theme="${k}" aria-pressed="${orbitTheme===k}" class="orbit-theme-${k}"><i></i><b>${l}</b><small>${d}</small></button>`).join("")}</div><h3>Акцентный цвет</h3><p class="muted">${orbitOrganic()?"В теме «Высота» используется синий цвет. Здесь можно выбрать акцент для других тем.":""}</p><div class="orbit-colors">${["violet","blue","cyan","green","amber","pink"].map(k=>`<button type="button" data-action="orbit-accent" data-orbit-accent="${k}" aria-label="${{violet:"Фиолетовый",blue:"Синий",cyan:"Голубой",green:"Зелёный",amber:"Янтарный",pink:"Розовый"}[k]}" aria-pressed="${orbitAccent===k}"></button>`).join("")}</div><div class="orbit-pref-list"><label class="atelier-switch-row"><span class="atelier-switch-copy"><b>Эффекты и анимации</b></span><input class="atelier-switch" type="checkbox" role="switch" id="orbitEffects" ${orbitEffects?"checked":""}><span class="atelier-switch-track" aria-hidden="true"></span></label><button class="atelier-settings-link" data-home-style><span><b>Фоновое изображение</b><small>Своё фото или готовый фон</small></span>${icon("right")}</button></div><details class="orbit-extra" data-orbit-remember="other-themes"><summary>Другие стили</summary><div class="row wrap"><button class="btn secondary" type="button" data-action="orbit-theme" data-orbit-theme="atelier">Atelier</button><button class="btn secondary" type="button" data-action="orbit-theme" data-orbit-theme="sport">Sport</button></div></details></section>`;
}
function orbitSelectTheme(value){
 if(!["organic","organic-dark","orbit","light","amber","atelier","sport"].includes(value))return false;
 orbitTheme=value;orbitSave();render();return true;
}
function orbitSelectAccent(value){
 if(!["violet","blue","cyan","green","amber","pink"].includes(value))return false;
 orbitAccent=value;orbitSave();render();return true;
}
function orbitSelectSleepTab(value){
 if(!orbitEnabled()||!["sleep","recovery","hrv"].includes(value))return false;
 orbitSleepTab=value;render();document.querySelector('[data-orbit-sleep-tab="'+value+'"]')?.focus({preventScroll:true});return true;
}
document.addEventListener("change",e=>{if(e.target.id==="orbitEffects"){orbitEffects=e.target.checked;orbitSave();orbitApply();}});

/* Orbit program, analytics and body presentation. All readings preserve their actual provenance. */
function orbitAnatomyArt(){
 const gender=S.person?.sex==="f"?"female":"male",image=window.SytoAtelierAnatomy?.[gender]?.images?.[["light","organic"].includes(orbitTheme)?"front-light":"front-dark"];
 return image?`<svg class="orbit-body-art" viewBox="0 0 361.16 541.87" role="img" aria-label="Справочная анатомическая модель"><image width="361.16" height="541.87" href="${esc(image)}"/></svg>`:"";
}
function orbitTrainingHero(){
 const a=Athlete.state(S),draft=readLive(),finished=new Set(S.sport.map(w=>w.athlete?.slot).filter(Boolean));
 const pending=scheduledTraining(day).find(s=>!finished.has(s.id)&&a.templates.some(t=>t.id===s.template)),template=a.templates.find(t=>t.id===pending?.template);
 const name=draft?.name||template?.name||(orbitOrganic()?"В своём темпе":"Ваша тренировка"),progress=draft?Athlete.progress(draft):null;
 const action=draft||!pending?"athlete-start":"athlete-slot-start",future=!draft&&day>today();
 const exerciseCount=draft?.exercises?.length??template?.exercises?.length??null;
 return `<section class="orbit-training-hero"><img class="orbit-training-cover" src="${orbitOrganic()?"assets/summit/scene-2.webp":"assets/orbit/training-cover.svg"}" alt="" aria-hidden="true"><div class="orbit-training-copy"><small class="orbit-training-tag">${draft?(draft.paused===null?"В процессе":"На паузе"):template?"По плану":"Свободная тренировка"}</small><h2>${esc(name)}</h2><p>${progress?progress.done+" из "+progress.total+" подходов":template?esc(pending.time||"Запланированное занятие"):"Выберите упражнения и нагрузку"}${Number.isInteger(exerciseCount)?" · "+exerciseCount+" упр.":""}</p></div><button class="btn full" data-action="${action}" ${action==="athlete-slot-start"?'data-id="'+esc(pending.id)+'"':""} ${future?"disabled":""}>${draft?"Продолжить":orbitOrganic()?"Начать тренировку":"▶ Начать"}</button></section>`;
}
function orbitAnalyticsOverview(p){
 const sleeps=p.ds.map(d=>orbitReading(d).sleep),known=sleeps.filter(Number.isFinite),avg=known.length?known.reduce((a,b)=>a+b,0)/known.length:null;
 const recent=p.ds.slice(-7),series=sleeps.slice(-7),max=Math.max(10,...series.filter(Number.isFinite));
 const active=p.ws.length&&p.unknown===0&&Number.isFinite(p.net)?p.net:null;
 const sleep=known.length?`<div class="orbit-analytics-head"><div><small>Средний сон за период</small><strong>${orbitSleepText(avg)}</strong><small>${known.length}/${p.ds.length} дн. с данными · график: последние ${recent.length} дн.</small></div></div><div class="orbit-analytics-bars" aria-label="Продолжительность сна в часах">${series.map((v,i)=>`<button type="button" data-action="orbit-analytics-day" data-date="${recent[i]}" aria-label="${esc(dateLabel(recent[i]))}: ${orbitSleepText(v)}"><span>${orbitVal(v,1)}</span><div class="orbit-analytics-bar-well">${Number.isFinite(v)?`<i style="height:${v/max*100}%"></i>`:'<em>—</em>'}</div><small>${esc(new Date(recent[i]+"T12:00:00").toLocaleDateString("ru-RU",{weekday:"short"}))}</small></button>`).join("")}</div>`:'<div class="orbit-analytics-empty"><b>Нет записей сна за выбранный период</b><small>Подключите источник данных или добавьте запись вручную.</small></div>';
 const training=p.ws.length?`<div class="orbit-analysis-work"><span class="orbit-orb-icon">✓</span><span><b>Тренировки</b><small>${p.ws.length} занятий · ${orbitVal(p.minutes)} мин · ${active===null?"Расход не рассчитан":"расход "+orbitVal(active)+" ккал"}</small></span></div>`:'<p class="orbit-analytics-empty">Нет записанных тренировок за выбранный период.</p>';
 if(orbitOrganic()&&!known.length&&!p.ws.length)return "";
 return `<section class="orbit-analytics-overview">${sleep}${training}</section>`;
}
function orbitPairedComposition(pair){
 if(!pair)return '<section class="family-body-pair"><h3>Состав тела на дату измерения</h3><p class="muted">Запишите вес и процент жира в один день, чтобы увидеть состав тела.</p></section>';
 const mass=(v)=>num(v,1)+" кг";
 return '<section class="family-body-pair"><h3>Состав тела на дату измерения</h3><small>'+esc(dateLabel(pair.date))+' · вес '+esc(mass(pair.weight))+'</small><div class="family-composition-track" role="img" aria-label="'+esc("Жировая масса "+mass(pair.fatMass)+", безжировая масса "+mass(pair.leanMass))+'"><i style="width:'+pair.fat+'%"></i><i style="width:'+(100-pair.fat)+'%"></i></div><div class="family-composition-labels"><div><small>Жировая масса</small><b>'+esc(mass(pair.fatMass))+'</b></div><div><small>Безжировая масса</small><b>'+esc(mass(pair.leanMass))+'</b></div></div><p class="muted">Расчётная оценка по двум измерениям, не прямой замер мышечной массы.</p></section>';
}
function orbitBodyGoal(target){
 if(!Number.isFinite(target?.weight))return '<section class="family-body-pair"><h3>Цель по весу</h3><p class="muted">Желаемый вес не задан.</p><button class="btn secondary full" data-action="nav" data-page="settings" data-section="settings-profile">Настроить цель</button></section>';
 const gap=target.lastGap,trend=target.gap,last=target.lastWeight;
 return '<section class="family-body-pair"><h3>Цель по весу</h3><div class="family-composition-labels"><div><small>Последний вес</small><b>'+orbitVal(last?.value,1)+' кг</b><small>'+(last?esc(dateLabel(last.date)):"Нет измерений")+'</small></div><div><small>Желаемый вес</small><b>'+num(target.weight,1)+' кг</b><small>На конец периода</small></div></div><p class="family-goal-gap">'+(gap===null?"Нет измерений для сравнения":"Разница последнего веса и цели: "+signed22(gap,1)+" кг")+'</p><p class="muted">'+(trend===null?"Для недельного тренда пока мало измерений.":"Разница недельной медианы и цели: "+signed22(trend,1)+" кг.")+' Это не прогноз даты достижения цели.</p></section>';
}
function orbitBodyOverview(r){
 const metrics=[["Вес","weight","кг"],["Жир","fat","%"],["Безжировая масса","leanMass","кг"]];
 return `<section class="orbit-body-overview"><h2>Состав тела</h2><div class="orbit-body-layout"><div class="orbit-body-readings">${metrics.map(([label,k,unit])=>{const m=r.metrics[k],last=m?.current?.last;return `<div><small>${label}</small><strong>${orbitVal(last?.value,1)} <small>${unit}</small></strong><span>${last?esc(dateLabel(last.date)):"Нет измерения"}${Number.isFinite(m?.delta)?" · "+signed22(m.delta,1)+(k==="fat"?" п. п.":" кг"):""}</span></div>`;}).join("")}</div></div><p class="orbit-subtle">Безжировая масса не равна мышечной. Учитываются только записанные измерения.</p><div class="family-body-actions"><button class="btn full secondary" data-action="weight">Записать вес</button><button class="btn full secondary" data-action="measure-add22">Записать замеры</button></div>${orbitPairedComposition(r.pairedComposition)}${orbitBodyGoal(r.target)}</section>`;
}
function orbitCoachPanel(){
 return `<section class="orbit-coach"><div class="orbit-coach-visual">${orbitPlanet()}<i class="orbit-coach-sphere"></i></div><h2>Персональный помощник</h2><p>Подсказки на основе ваших записей и целей. Работают без интернета.</p><details class="orbit-coach-detail" data-orbit-remember="coach"><summary><span class="orbit-orb-icon">✧</span><span>Рекомендации по дневнику</span>${icon("right")}</summary>${coach22()}</details></section>`;
}

function orbitNavigateSleep(){if(!familyHasModule("recovery"))return;adaptiveFocus="recover";orbitSleepTab="sleep";orbitSleepWeekEnd=day;orbitNightSelection=null;page="home";render();window.scrollTo(0,0);}
function orbitNavigateHome(){adaptiveFocus="fuel";page="home";render();window.scrollTo(0,0);}

function orbitOpenAnalyticsDay(date){if(!validDate(date)||date>today())return;day=date;orbitNavigateSleep();}

/* Organic: presentation only, uses existing diary and health state. */
function organicEnergyReading(t,g){
 const k=Number.isFinite(t?.k)&&t.k>=0?t.k:null;
 const goal=Number.isFinite(g?.k)&&g.k>0?g.k:null;
 const ratio=k!==null&&goal!==null?k/goal:null;
 return {k,goal,ratio,value:ratio!==null?Math.abs(goal-k):k,note:ratio!==null?(k>goal?"Сверх дневной цели":"Осталось до цели"):k!==null?"Записано за день":t?"Калорийность не уточнена":"Нет записей питания"};
}
function organicEnergyCard(t,g,style,preview=false){
 const e=organicEnergyReading(t,g);
 const backdrop=style&&style.preset!=="plain"?adaptiveBackdrop(style):"";
 const progress=e.ratio!==null;
 const main=e.k===null
   ? '<span class="organic-empty">'+(t?"Калорийность не уточнена":"Пока нет записей")+'</span>'
   : '<span class="organic-energy-number">'+num(e.value)+'<small>ккал</small></span>';
 const note=e.k!==null?esc(e.note):e.goal!==null?'Цель на день · '+num(e.goal)+' ккал':"";
 const reading='<span class="organic-energy-main"><span>'+main+(note?'<span class="organic-energy-copy">'+note+'</span>':'')+'</span>'+
   (progress?'<span class="organic-energy-percent"><b>'+num(Math.round(e.ratio*100))+'%</b><span>от цели</span></span>':preview?'':icon("right"))+'</span>';
 const meter=progress?'<div class="organic-ticks" aria-hidden="true">'+Array.from({length:30},(_,i)=>'<i style="--filled:'+Math.max(0,Math.min(1,e.ratio*30-i))*100+'%"></i>').join("")+
   '</div><div class="organic-energy-captions"><span><b>'+num(e.k)+'</b> записано</span><span>цель <b>'+num(e.goal)+'</b></span></div>':"";
 const edit=preview?"":'<button type="button" class="iconbtn" data-home-style aria-label="Настроить фон карточки">'+icon("edit")+'</button>';
 const open=preview?reading:'<button type="button" class="organic-energy-open" data-action="nav" data-page="food" data-section="food-journal" aria-label="Открыть дневник питания" aria-describedby="organicReading"><span id="organicReading">'+reading+'</span></button>';
 return '<div class="family-energy-card organic-energy'+(preview?' family-energy-preview':'')+'">'+backdrop+
   '<div class="family-energy-heading"><h2>Питание за день</h2>'+edit+'</div>'+open+meter+
   (t?orbitMacroTracks(t,g||{}):"")+'</div>';
}

// Keep the existing meal editor and add-to-meal flow bound to the selected diary date.
function organicDayMeals(date){
 const groups=new Map(MEALS.map(name=>[name,[]]));
 for(const entry of dayFood(date))groups.get(entry.meal)?.push(entry);
 const rows=MEALS.map(name=>{
   const items=groups.get(name);
   if(!items.length)return "";
   const energy=E.sum(items).k;
   return '<div class="organic-log-row"><button type="button" data-action="edit-meal" data-meal="'+esc(name)+'">'+
     '<span><b>'+esc(name)+'</b><small>'+esc(orbitMealPreview(items))+'</small></span>'+
     '<strong>'+(Number.isFinite(energy)?num(energy)+' ккал':'—')+'</strong></button>'+
     '<button type="button" class="iconbtn" data-action="orbit-meal-add" data-meal="'+esc(name)+'" aria-label="Добавить продукты: '+esc(name)+'">'+icon("plus")+'</button></div>';
 }).join("");
 return rows?'<section class="organic-log"><h2>Приёмы пищи</h2>'+rows+'</section>':"";
}
function organicProfileLink(hasGoal){
 if(S.person?.goal&&hasGoal)return "";
 const action=S.person?.goal?'data-action="nav" data-page="settings" data-section="settings-profile"':'data-action="profile-start"';
 return '<button type="button" class="organic-profile-link profile-prompt" '+action+'><span><b>'+(S.person?.goal?"Настроить цель":"Настроить профиль")+'</b><small>Цели по калориям и БЖУ</small></span>'+icon("right")+'</button>';
}
function organicWaterMarkup(date,ml){
 const goal=goalsAt(date).water;
 const known=Number.isFinite(goal)&&goal>0;
 const ratio=known?ml/goal:null;
 return '<div class="adaptive-water organic-water">'+icon("water")+'<div><small>Вода'+(ratio===null?"":" · "+num(Math.round(ratio*100))+"%")+'</small><strong>'+num(ml)+' <small>'+(known?"/ "+num(goal)+" мл":"мл")+'</small></strong></div><button type="button" class="btn secondary" data-action="water" data-delta="250" aria-label="Добавить 250 мл">+ 250 мл</button><button type="button" class="iconbtn" data-action="water" data-delta="-250" aria-label="Убрать 250 мл" '+(ml>0?"":"disabled")+'>−</button>'+(known?'<div class="organic-water-track" role="img" aria-label="'+esc(num(ml)+" из "+num(goal)+" мл")+'">'+Array.from({length:10},(_,i)=>'<i style="--filled:'+Math.max(0,Math.min(1,ratio*10-i))*100+'%"></i>').join("")+'</div>':'')+'</div>';
}
function summitWatchLink(date){
 if(typeof SytoPlatform==="undefined"||!SytoPlatform.healthProvider()||date!==today())return "";
 const provider=SytoPlatform.healthProvider();
 const conflicts=watchConflicts();
 const source=Health.state(S).sources[provider];
 const action=conflicts.length?'data-action="health-source-select" data-id="'+conflicts[0]+'"':
    source?.enabled?'data-action="nav" data-page="settings" data-section="settings-health"':'data-action="health-open" data-id="'+provider+'"';
 const values=source?.enabled&&!conflicts.length?[["steps","шаг."],["resting","уд/мин в покое"]].map(([k,u])=>{
   const v=atelierHealthObservation(k,date).value;
   return Number.isFinite(v)?num(v)+" "+u:"";
 }).filter(Boolean).join(" · "):"";
 return '<button type="button" class="summit-link" '+action+'>'+icon("watch")+'<span><b>'+(values?esc(values):source?.enabled?"Часы и здоровье":"Подключить часы")+'</b><small>'+esc(source?.enabled?watchStatus(provider):provider==="android"?"Samsung Health · Health Connect":"Apple Health")+'</small></span>'+icon("right")+'</button>';
}
function organicHome(){
 const t=recorded(day)?totals(day):null,g=goalsAt(day),v=orbitReading(day);
 const title=day===today()?"Сегодня":day===shift(today(),-1)?"Вчера":day===shift(today(),1)?"Завтра":dateLabel(day);
 const work=daySport(day),live=day===today()?readLive():null,planned=scheduledTraining(day);
 const sportName=live?.name||(work.length?num(work.length)+" зан.":planned.length?"По плану":"Тренировка");
 const sportNote=live?"В процессе":work.length?"Записано за день":planned.length?"Запланировано":"Нет записей";
 const recovery=showWidget("recovery")?'<button type="button" class="orbit-recovery-link" data-action="orbit-sleep">'+icon("moon")+'<span><b>Сон</b><small class="family-readiness">'+(v.sleepConflict?"Выберите источник":v.session?esc(v.session):Number.isFinite(v.r.readiness)?'Готовность · <strong>'+num(v.r.readiness)+'/5</strong>':"Восстановление")+'</small></span><strong>'+ (Number.isFinite(v.sleep)?orbitSleepText(v.sleep):"")+'</strong>'+icon("right")+'</button>':'';
 const sport=showWidget("sport")?'<button type="button" class="organic-sport-link" data-action="nav" data-page="sport" data-section="sport-today">'+icon("sport")+'<span><b>'+esc(sportName)+'</b><small>'+esc(sportNote)+'</small></span><strong>'+(Number.isFinite(v.steps)?num(v.steps)+" шаг.":"")+'</strong>'+icon("right")+'</button>':'';
 return '<div class="orbit-screen orbit-home organic-home"><section class="orbit-day-control" aria-label="Дата дневника"><div class="row between orbit-day-heading"><h1><strong>'+esc(title)+'</strong></h1>'+(day!==today()?'<button type="button" class="btn secondary" data-action="today">К сегодняшнему дню</button>':'')+'</div>'+adaptiveWeek(true)+'</section>'+
 '<section class="orbit-hero">'+orbitEnergyCard(t,g,typeof homeStyle!=="undefined"?homeStyle:null)+'</section>'+
 '<div class="family-quick" aria-label="Быстрые действия"><button type="button" data-action="addfood">'+icon("plus")+'<span>Записать еду</span></button><button type="button" data-action="scan-direct">'+orbitQuickIcon("scan")+'<span>Штрихкод</span></button><button type="button" data-action="nav" data-page="food" data-section="food-recipes">'+orbitQuickIcon("recipe")+'<span>Рецепты</span></button><button type="button" data-action="orbit-favorites">'+orbitQuickIcon("star")+'<span>Избранное</span></button></div>'+
 organicDayMeals(day)+everydayWater(day)+summitWatchLink(day)+((recovery||sport)?'<div class="organic-rhythm">'+recovery+sport+'</div>':'')+
 (showWidget("sport")?'<button type="button" class="btn secondary full" data-action="athlete-start">'+icon("sport")+' '+(live?"Продолжить тренировку":"Начать тренировку")+'</button>':'')+
 organicProfileLink(Number.isFinite(g.k)&&g.k>0)+familyTrainingContext()+familyWeekDigest()+(showWidget("coach")?orbitCoachPanel():"")+'<details class="orbit-extra" data-orbit-remember="day-metrics"><summary>Показатели и планирование</summary>'+adaptiveMetrics(day,{omitWater:true})+dayWorkspace(day,{profilePrompt:false})+'</details></div>';
}

// A meal share is only available for complete, positive recorded energy.
function organicMealEnergy(date){
 const items=dayFood(date);
 if(!items.length||items.some(x=>!MEALS.includes(x.meal)))return null;
 const groups=MEALS.map(name=>({name,items:items.filter(x=>x.meal===name)})).filter(m=>m.items.length);
 const values=groups.map(m=>({name:m.name,k:E.sum(m.items).k}));
 if(values.some(m=>!Number.isFinite(m.k)||m.k<0)||values.reduce((n,m)=>n+m.k,0)<=0)return null;
 return values;
}
