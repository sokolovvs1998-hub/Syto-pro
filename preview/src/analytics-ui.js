const chartLabels = {
  food: ["Калории", "ккал"],
  protein: ["Белки", "г"],
  fatIntake: ["Жиры в рационе", "г"],
  carbs: ["Углеводы", "г"],
  fiber: ["Клетчатка", "г"],
  weight: ["Масса тела", "кг"],
  fat: ["Доля жира", "%"],
  waist: ["Талия", "см"],
  workout: ["Длительность тренировок", "мин"],
  sleep: ["Сон", "ч"],
  mood: ["Самочувствие", "из 5"],
  energy: ["Энергия", "из 5"],
};
let chartKind = "weight",
  customPeriod = null;

// Plot only actual observations. Never bridge a missing date or fabricate a value.
function atelierChartSegments(points,X,Y){
  const paths=[];let segment=[];
  for(let i=0;i<points.length;i++){
    if(Number.isFinite(points[i].value))segment.push([X(i),Y(points[i].value)]);
    else {if(segment.length>1)paths.push(segment);segment=[];}
  }
  if(segment.length>1)paths.push(segment);
  return paths.map(p=>p.map(([x,y],i)=>(i?"L":"M")+x.toFixed(2)+" "+y.toFixed(2)).join(" ")).join(" ");
}
function familyChartSummary(points,kind,unit){
 const s=SytoAnalytics.summarize(points,kind);
 const val=(v,u=unit)=>Number.isFinite(v)?num(v,1)+" "+u:"—";
 const cell=(label,value,detail)=>'<div><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><span>'+esc(detail)+'</span></div>';
 if(s.measurement){
   const delta=s.delta===null?"—":(s.delta>0?"+":"")+val(s.delta,kind==="fat"?"п. п.":unit);
   return '<div class="family-chart-summary">'+cell("Первое измерение",val(s.first?.value),s.first?dateLabel(s.first.date):"Нет записи")+cell("Последнее измерение",val(s.last?.value),s.last?dateLabel(s.last.date):"Нет записи")+cell("Изменение",delta,s.delta===null?"Нужны две разные даты":"От первого до последнего")+'</div>';
 }
 return '<div class="family-chart-summary family-chart-average">'+cell(s.nutrition?"Среднее за подтверждённые дни":"Среднее по записям",val(s.mean),s.sampleCount+" из "+points.length+" дн.")+cell("Последняя запись",val(s.last?.value),s.last?dateLabel(s.last.date):"Нет записи")+'</div>';
}
function chartsPanel(dates) {
  const keys=familyChartKeys(chartLabels);
  if(!keys.length)return "";
  if(!keys.includes(chartKind))chartKind=keys[0];
  const [label, unit] = chartLabels[chartKind];
  const points = SytoAnalytics.series(chartKind, dates, {
    total: observed, goal: goalsAt, closed: completeDay, workouts: daySport, state: S,
    sleep: typeof orbitReading==="function"?orbitReading:undefined,
  });
  const range = SytoAnalytics.bounds(points);
  const known=points.filter(x=>Number.isFinite(x.value));
  const title = `<div class="atelier-chart-head"><h2>Динамика</h2><label class="atelier-chart-picker"><span>Показатель</span><select id="chartKind">${keys.map(k=>[k,chartLabels[k]]).map(([k,[name]])=>`<option value="${k}" ${k===chartKind?"selected":""}>${name}</option>`).join("")}</select></label></div>`;
  if((!range||!known.length)&&typeof orbitOrganic==="function"&&orbitOrganic()){
    const [action,caption]=chartKind==="weight"?["weight","Записать вес"]:
      ({nutrition:["addfood","Записать еду"],body:["nav","Открыть замеры"],athlete:["nav","К тренировкам"],recovery:["athlete-recovery","Записать самочувствие"]})[familyChartModules[chartKind]];
    const route=action!=="nav"?"":chartKind==="workout"?'data-page="sport"':'data-page="progress" data-section="progress-measurements"';
    return `<section class="card atelier-chart-card">${title}<div class="atelier-chart-empty"><p>За этот период нет записей</p><small>Выберите другой период или добавьте запись за ${esc(dateLabel(day))}.</small><button class="btn secondary full" data-action="${action}" ${route}>${caption}</button></div></section>`;
  }
  if(!range||!known.length)return `<section class="card atelier-chart-card">${title}<div class="atelier-chart-empty"><span aria-hidden="true">—</span><p>За выбранный период нет записей</p><small>Данные появятся после внесения измерений или заполнения дневника.</small></div></section>`;
  const [min,max]=range;
  const X=i=>48+(points.length===1?150:i/(points.length-1)*300);
  const Y=value=>16+(max-value)/(max-min)*136;
  const axes=[min,(max+min)/2,max].map(v=>`<line class="atelier-chart-gridline" x1="48" x2="348" y1="${Y(v)}" y2="${Y(v)}"/><text x="43" y="${Y(v)+4}" text-anchor="end">${num(v,1)}</text>`).join("");
  const line=atelierChartSegments(points,X,Y);
  const marks=points.map(({value,goal},i)=>`<g>${Number.isFinite(goal)?`<circle class="atelier-chart-goal" cx="${X(i)}" cy="${Y(goal)}" r="2"/>`:""}${Number.isFinite(value)?`<circle class="atelier-chart-dot" cx="${X(i)}" cy="${Y(value)}" r="${points.length>90?1.5:points.length>30?2.4:3.5}"/>`:""}</g>`).join("");
  const latest=points.findLastIndex(x=>Number.isFinite(x.value));
  const description=points.map(({date,value,goal,detail})=>[dateLabel(date),Number.isFinite(value)?num(value,1)+" "+unit:"нет данных",Number.isFinite(goal)?"ориентир "+num(goal,1)+" "+unit:"",detail].filter(Boolean).join(" · "));
  const values=points.map(({value})=>Number.isFinite(value)?num(value,1):"—");
  const payload={description,values,dates:points.map(p=>dateLabel(p.date)),points:points.map(({value},i)=>[X(i),Number.isFinite(value)?Y(value):null])};
  return `<section class="card atelier-chart-card">${title}<div class="atelier-chart-reading"><div><small id="chartSelectedDate">${esc(payload.dates[latest])}</small><div><strong id="chartSelectedValue">${esc(values[latest])}</strong> <span>${esc(unit)}</span></div></div><span class="atelier-chart-coverage">${known.length} из ${points.length} дн.<small>с записями</small></span></div>
  ${familyChartSummary(points,chartKind,unit)}
  <figure class="trend atelier-trend"><svg id="atelierChartPlot" viewBox="0 0 360 180" role="img" aria-label="${esc(label+", "+unit)}">${axes}<path class="atelier-chart-line" d="${line}"/>${marks}<line id="chartCursor" class="atelier-chart-cursor" x1="${X(latest)}" x2="${X(latest)}" y1="12" y2="152"/><circle id="chartMarker" cx="${X(latest)}" cy="${Y(points[latest].value)}" r="6"/><text x="48" y="174">${esc(dateLabel(dates[0]))}</text><text x="348" y="174" text-anchor="end">${esc(dateLabel(dates.at(-1)))}</text></svg>
  <label class="atelier-chart-slider">Выбрать день<input id="chartDay" type="range" min="0" max="${points.length-1}" value="${latest}" ${points.length===1?"disabled":""} aria-valuetext="${esc(description[latest])}"></label>
  <figcaption id="chartReading" role="status">${esc(description[latest])}</figcaption>
  ${points.some(x=>Number.isFinite(x.goal))?'<p class="muted">Светлые точки — цели, которые действовали в эти дни.</p>':""}<p class="muted">Линия прерывается в дни без данных.</p></figure></section><template id="chartData">${esc(JSON.stringify(payload))}</template>`;
}
function atelierSelectChartDay(i){
  const template=$("#chartData"),range=$("#chartDay");
  if(!template||!range)return;
  const data=JSON.parse(template.content.textContent);
  if(!Number.isInteger(i)||!data.points[i])return;
  const [x,y]=data.points[i],marker=$("#chartMarker"),cursor=$("#chartCursor");
  range.value=String(i);
  marker.style.visibility=y===null?"hidden":"visible";
  marker.setAttribute("cx",x);if(y!==null)marker.setAttribute("cy",y);
  cursor.setAttribute("x1",x);cursor.setAttribute("x2",x);
  range.setAttribute("aria-valuetext",data.description[i]);
  $("#chartSelectedDate").textContent=data.dates[i];
  $("#chartSelectedValue").textContent=data.values[i];
  $("#chartReading").textContent=data.description[i];
}
let atelierChartGesture=null;
function atelierChartPointer(e,svg){
  const range=$("#chartDay");if(!range||range.disabled)return;
  const point=svg.createSVGPoint();point.x=e.clientX;point.y=e.clientY;
  const matrix=svg.getScreenCTM();if(!matrix)return;
  const x=point.matrixTransform(matrix.inverse()).x;
  const max=Number(range.max);
  atelierSelectChartDay(Math.max(0,Math.min(max,Math.round((x-48)/300*max))));
}
document.addEventListener("pointerdown",e=>{
  const svg=e.target.closest("#atelierChartPlot");if(!svg||!e.isPrimary||e.button!==0)return;
  atelierChartGesture={id:e.pointerId,svg,x:e.clientX,y:e.clientY,drag:false};
});
document.addEventListener("pointermove",e=>{
  const g=atelierChartGesture;if(!g||g.id!==e.pointerId||!g.svg.isConnected)return;
  const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y);
  if(!g.drag&&dy>12&&dy>dx){atelierChartGesture=null;return;}
  if(!g.drag&&dx>8&&dx>dy*1.5){g.drag=true;g.svg.setPointerCapture?.(e.pointerId);}
  if(g.drag)atelierChartPointer(e,g.svg);
});
document.addEventListener("pointerup",e=>{
  const g=atelierChartGesture;if(!g||g.id!==e.pointerId)return;
  atelierChartGesture=null;
  if(g.svg.isConnected&&(g.drag||Math.abs(e.clientY-g.y)<12&&Math.abs(e.clientX-g.x)<12))atelierChartPointer(e,g.svg);
});
document.addEventListener("pointercancel",e=>{if(atelierChartGesture?.id===e.pointerId)atelierChartGesture=null;});

document.addEventListener("change", (event) => {
  if (
    event.target.id === "chartKind" &&
    familyChartKeys(chartLabels).includes(event.target.value)
  ) {
    chartKind = event.target.value;
    render();
    $("#chartKind")?.focus();
  }
});
document.addEventListener("input", event=>{if(event.target.id==="chartDay")atelierSelectChartDay(Number(event.target.value));});
document.addEventListener("click", (event) => {
  if (event.target.closest("button")?.dataset.action !== "custom-period")
    return;
  openSheet(
    "Период для анализа",
    `<form id="periodForm"><label>С<input name="from" type="date" required value="${customPeriod?.from || shift(day, -13)}"></label>
    <label>По<input name="to" type="date" required max="${today()}" value="${customPeriod?.to || day}"></label>
    <button class="btn full">Показать</button></form>`,
  );
});
document.addEventListener("submit", (event) => {
  if (event.target.id !== "periodForm") return;
  event.preventDefault();
  const { from, to } = Object.fromEntries(new FormData(event.target));
  const size = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  if (
    !validDate(from) ||
    !validDate(to) ||
    size < 1 ||
    size > 366 ||
    to > today()
  ) {
    notify("Выберите диапазон от одного дня до года.");
    return;
  }
  customPeriod = { from, to, size };
  day = to;
  done("Период обновлён");
});
