"use strict";
let healthA="weight",healthB="k",healthBucket="auto",healthSelection=0,healthRangeKey="";
let indexedHealthSnapshot, healthSeries=new Map();
function importedHealthSeries(type) {
  if (indexedHealthSnapshot!==S.healthData) {
    indexedHealthSnapshot=S.healthData;
    healthSeries=new Map();
  }
  if (!healthSeries.has(type)) healthSeries.set(type,Health.daily(Health.state(S),type));
  return healthSeries.get(type);
}
function healthSource(){
  const weight=new Map(S.weights.map(w=>[w.date,w.kg]));
  const measures=new Map((S.measurements||[]).map(w=>[w.date,w]));
  const recovery=new Map(Athlete.state(S).recovery.map(w=>[w.date,w]));
  return {food:dayFood,supp:daySupp,closed:completeDay,goal:goalsAt,workouts:daySport,
    imported:(kind,d)=>importedHealthSeries(kind).observations.get(d),
    weight:d=>weight.get(d),measure:d=>measures.get(d),recovery:d=>{
      const old=byDate("wellbeing",d)[0],r=recovery.get(d);
      return {...r,sleep:old?old.sleep:r?.sleep,feeling:old?old.mood:r?.feeling,energy:old?.energy??null};
    }};
}
function healthAnalyticsPanel(dates){
  const A=SytoHealthAnalytics,source=healthSource();
  const data=A.rows(dates,source),previous=A.rows(dates22(dates.length,shift(dates[0],-1)),source);
  const size=healthBucket==="auto"?(dates.length<=31?1:7):Number(healthBucket);
  const buckets=A.buckets(data,size),rangeKey=dates[0]+"/"+dates.at(-1)+"/"+size;
  if(rangeKey!==healthRangeKey){healthRangeKey=rangeKey;healthSelection=buckets.length-1;}
  healthSelection=Math.max(0,Math.min(buckets.length-1,healthSelection));
  const options=key=>Object.entries(A.metrics).map(([k,m])=>'<option value="'+k+'" '+(key===k?'selected':'')+'>'+esc(m.label)+'</option>').join("");
  const format=(v,m)=>v==null?"—":num(v,["ккал","зан.","подх.","мин"].includes(m.unit)?0:1)+" "+m.unit;
  const desc=(b,k)=>{
    const m=A.metrics[k],v=b.metrics[k];
    return m.label+": "+format(v.value,m)+" · дней с данными "+v.count+"/"+v.days+(v.partial?" · неполных "+v.partial:"")+(v.paired?" · факт / цель "+format(v.actual,m)+" / "+format(v.target,m)+" ("+v.paired+" дн.)":"");
  };
  const make=(key,i)=>{
    const m=A.metrics[key],c=A.compare(data,previous,key),series=buckets.map(b=>b.metrics[key].value);
    const values=series.filter(Number.isFinite);
    const min=values.length?Math.max(0,Math.min(...values)-Math.max(.25,(Math.max(...values)-Math.min(...values))*.12)):0;
    const max=values.length?Math.max(...values)+Math.max(.25,(Math.max(...values)-Math.min(...values))*.12):1;
    const x=j=>44+(j/Math.max(1,buckets.length-1))*296,y=v=>14+(max-v)/(max-min)*80;
    const marks=series.map((v,j)=>v===null?"":'<circle cx="'+x(j)+'" cy="'+y(v)+'" r="'+(buckets.length>30?2:3.5)+'" fill="var(--accent)"/>').join("");
    const ticks=[min,max].map(v=>'<line x1="44" x2="340" y1="'+y(v)+'" y2="'+y(v)+'" stroke="var(--line)"/><text x="39" y="'+(y(v)+4)+'" text-anchor="end">'+num(v,1)+'</text>').join("");
    const line=series.map((v,j)=>j>0&&v!==null&&series[j-1]!==null?'<line x1="'+x(j-1)+'" y1="'+y(series[j-1])+'" x2="'+x(j)+'" y2="'+y(v)+'" style="stroke:var(--accent);stroke-width:1.5"/>':"").join("");
    const graph=values.length?'<figure class="trend"><svg viewBox="0 0 360 112" role="img" aria-label="'+esc(m.label)+'">'+ticks+line+marks+'<line id="healthCursor'+i+'" x1="'+x(healthSelection)+'" x2="'+x(healthSelection)+'" y1="8" y2="100" style="stroke:var(--muted);stroke-dasharray:3 3"/><text x="44" y="109">'+dateLabel(dates[0])+'</text><text x="340" y="109" text-anchor="end">'+dateLabel(dates.at(-1))+'</text></svg></figure>':'<p class="empty">Нет полных данных за выбранный период.</p>';
    const seriesInfo=m.imported?importedHealthSeries(m.imported):null;
    const origin=seriesInfo?.sources.find(s=>s.key===seriesInfo.selected);
    const provenance=m.imported?'<p class="notice">'+(origin?esc(Health.providers[origin.provider]+" · "+origin.origin+" · "+(methodNames[origin.method]||origin.method)):"Выберите один источник в разделе «Данные здоровья».")+' Импорт показан отдельно от ручных записей.</p>':"";
    return '<section class="entry">'+provenance+'<h3>'+esc(m.label)+' · '+(m.kind==="sum"?"сумма записей":"среднее")+'</h3><div class="grid"><div><p class="muted">Текущий период</p><b>'+format(c.current.value,m)+'</b><p class="muted">'+c.current.count+'/'+c.current.days+' дн.</p></div><div><p class="muted">Предыдущий период</p><b>'+format(c.previous.value,m)+'</b><p class="muted">'+c.previous.count+'/'+c.previous.days+' дн.</p></div></div>'+(c.delta===null?"":'<p class="muted">Разница средних: '+signed22(c.delta,1)+' '+m.unit+'</p>')+(c.current.partial?'<p class="muted">Неполные данные исключены: '+c.current.partial+' дн.</p>':"")+graph+'<p class="muted" id="healthReading'+i+'">'+esc(desc(buckets[healthSelection],key))+'</p></section>';
  };
  const payload=buckets.map(b=>({date:dateLabel(b.from)+(b.to===b.from?"":" — "+dateLabel(b.to)),a:desc(b,healthA),b:desc(b,healthB)}));
  return '<section class="card health-analytics-card"><h2>Сопоставление показателей</h2><p class="muted">Одинаковый период, отдельные шкалы. Предыдущий период такой же длины.</p><div class="grid"><label>Первый показатель<select id="healthMetricA">'+options(healthA)+'</select></label><label>Второй показатель<select id="healthMetricB">'+options(healthB)+'</select></label></div><label>Группировка<select id="healthBucket"><option value="auto" '+(healthBucket==="auto"?"selected":"")+'>Автоматически</option><option value="1" '+(healthBucket==="1"?"selected":"")+'>По дням</option><option value="7" '+(healthBucket==="7"?"selected":"")+'>По 7 дней</option><option value="30" '+(healthBucket==="30"?"selected":"")+'>По 30 дней</option></select></label>'+make(healthA,0)+make(healthB,1)+'<label>Общий указатель<input id="healthDay" type="range" min="0" max="'+(buckets.length-1)+'" value="'+healthSelection+'" '+(buckets.length===1?"disabled":"")+' aria-valuetext="'+esc(payload[healthSelection].date)+'"></label><p id="healthDate" role="status">'+esc(payload[healthSelection].date)+'</p><p class="notice">Нутриенты: только подтверждённые дни с полным известным составом. Отсутствие записи тренировки не означает подтверждённый отдых. Графики не устанавливают причинно-следственную связь.</p><template id="healthData">'+esc(JSON.stringify(payload))+'</template></section>';
}
document.addEventListener("change",event=>{
  const {id,value}=event.target;
  if(id==="healthMetricA"&&Object.hasOwn(SytoHealthAnalytics.metrics,value))healthA=value;
  else if(id==="healthMetricB"&&Object.hasOwn(SytoHealthAnalytics.metrics,value))healthB=value;
  else if(id==="healthBucket"&&["auto","1","7","30"].includes(value))healthBucket=value;
  else return;
  render();$( "#"+id)?.focus();
});
document.addEventListener("input",event=>{
  if(event.target.id!=="healthDay")return;
  const data=JSON.parse($("#healthData").content.textContent),i=Number(event.target.value);
  if(!data[i])return;
  healthSelection=i;
  $("#healthDate").textContent=data[i].date;
  $("#healthReading0").textContent=data[i].a;
  $("#healthReading1").textContent=data[i].b;
  event.target.setAttribute("aria-valuetext",data[i].date);
  for(const j of [0,1]){
    const cursor=$("#healthCursor"+j),x=44+i/Math.max(1,data.length-1)*296;
    cursor?.setAttribute("x1",x);cursor?.setAttribute("x2",x);
  }
});


function bodyCompositionPanel(dates){
  const A=SytoHealthAnalytics,B=SytoBodySport,source=healthSource();
  const data=dates.map(date=>{const m=source.measure(date)||{},weight=source.weight(date);return {date,values:{weight,fat:m.bodyFat,waist:m.waist,hips:m.hips,chest:m.chest,arm:m.arm,...B.composition(weight,m.bodyFat)}};});
  const fields=["weight","fat","waist","hips","chest","arm","fatMass","leanMass"];
  const rows=fields.map(k=>{
    const m=A.metrics[k],v=B.change(data,k);
    if(!v.count)return '<div class="entry row between"><span>'+esc(m.label)+'</span><b>—</b></div>';
    return '<div class="entry"><div class="row between"><b>'+esc(m.label)+'</b><b>'+num(v.last.value,1)+' '+m.unit+'</b></div><p class="muted">'+(v.delta===null?"Одна запись: "+dateLabel(v.last.date):dateLabel(v.first.date)+' — '+dateLabel(v.last.date)+' · изменение '+signed22(v.delta,1)+' '+(k==="fat"?"п. п.":m.unit))+' · '+v.count+' изм.</p></div>';
  }).join("");
  return '<details class="card health-analytics-card"><summary>Состав тела и замеры</summary>'+rows+'<p class="notice">Жировая и безжировая масса рассчитаны только из веса и доли жира, записанных в один день. Это приближения: безжировая масса включает воду, кости и органы и не равна мышечной массе. Изменения от первой к последней записи, без подстановки пропусков.</p></details>';
}
let selectedStrengthKey="";
function sportAnalyticsPanel(sessions){
  const t=SytoBodySport.training(sessions);
  const fmt=(v,u)=>v===null?"—":num(v,1)+" "+u;
  const stats='<div class="grid"><div><p class="muted">Подходы без разминки</p><b>'+fmt(t.workSets,"подх.")+'</b></div><div><p class="muted">Вес снаряда × повторы</p><b>'+fmt(t.implementVolume,"кг·повт.")+'</b></div><div><p class="muted">Доп. вес × повторы</p><b>'+fmt(t.addedVolume,"кг·повт.")+'</b></div><div><p class="muted">Длительность × RPE</p><b>'+fmt(t.rpeLoad,"усл. ед.")+'</b><p class="muted">'+t.rpeSessions+'/'+sessions.length+' занятий</p></div></div>';
  const muscles=t.muscles.map(x=>'<div class="entry row between"><span>'+esc(x.name)+'</span><b>'+x.sets+' подх.</b></div>').join("");
  const discipline=t.disciplines.map(d=>'<div class="entry"><b>'+esc(E.A[d.type]?.[0]||"Не классифицировано")+'</b><p>'+d.count+' зан. · '+num(d.minutes)+' мин</p>'+(d.ice!==null?'<p class="muted">На льду '+num(d.ice)+' мин ('+d.iceCount+'/'+d.count+' зан.)</p>':"")+(d.distance!==null?'<p class="muted">Дистанция '+num(d.distance,2)+' км · средний темп '+num(d.pace,2)+' мин/км ('+d.distanceCount+'/'+d.count+' зан. с дистанцией)</p>':"")+'</div>').join("");
  const active=t.exercises.find(e=>e.key===selectedStrengthKey)||t.exercises[0];
  const options=t.exercises.map(e=>'<option value="'+esc(e.key)+'" '+(active?.key===e.key?"selected":"")+'>'+esc(e.name+' · '+Athlete.loadModes[e.mode]+' · '+(e.unit==="reps"?"повторы":"время"))+'</option>').join("");
  const strength=active?'<label>Вариант упражнения<select id="healthStrength">'+options+'</select></label><div class="entry"><b>'+esc(active.name)+'</b><p>'+active.days+' дней · '+active.sets+' подх.</p>'+(active.best?'<p>Наибольший рабочий вес: '+num(active.best.load,1)+' кг × '+active.best.reps+' повт. · '+dateLabel(active.best.date)+'</p>':"")+(active.volume!==null?'<p>Объём: '+num(active.volume,1)+' кг·повт.</p>':"")+'</div>':'<p class="empty">Нет классифицированных подходов.</p>';
  return '<section class="card health-analytics-card"><h2>Спортивная аналитика</h2>'+stats+(t.legacy?'<p class="notice">Старые силовые записи без режима веса: '+t.legacy+'. Они сохранены в истории, но исключены из классифицированных итогов.</p>':"")+'<details><summary>По видам спорта</summary>'+(discipline||'<p class="empty">Нет записей.</p>')+'</details><details><summary>Подходы по основным группам мышц</summary>'+(muscles||'<p class="empty">Нет данных.</p>')+'<p class="muted">По указанной основной группе упражнения. Это число подходов, а не измерение нагрузки на мышцы.</p></details><div class="entry"><h3>Отдельные упражнения</h3>'+strength+'</div><p class="notice">Рабочие, облегчённые, отказные и дроп-сеты учтены; разминка исключена. Упражнения на время, помощь и вес тела не входят в объём повторений с внешним весом. RPE — субъективная оценка, не показатель риска травм.</p></section>';
}
document.addEventListener("change",event=>{
  if(event.target.id!=="healthStrength")return;
  selectedStrengthKey=event.target.value;render();$("#healthStrength")?.focus();
});


function recoveryAnalyticsPanel(dates){
  const R=SytoRecoveryAnalytics,source=healthSource();
  const data=R.rows(dates,source,shift(dates[0],-1));
  const prevDates=dates22(dates.length,shift(dates[0],-1));
  const previous=R.rows(prevDates,source,shift(prevDates[0],-1)),s=R.summary(data);
  const fmt=(v,unit)=>v===null?"—":num(v,1)+" "+unit;
  const total=(stat,unit)=>fmt(stat.median,unit)+" · "+stat.count+" изм.";
  const rows=Object.entries(R.fields).map(([k,[label,unit]])=>{
    const ref=R.reference(data,previous,k);
    return '<div class="entry"><h3>'+esc(label)+'</h3><div class="grid"><div><p class="muted">Текущий период</p><b>'+fmt(ref.currentMedian,unit)+'</b><p class="muted">'+ref.currentCount+'/'+dates.length+' дн.</p></div><div><p class="muted">Предыдущий период</p><b>'+fmt(ref.previousMedian,unit)+'</b><p class="muted">'+ref.previousCount+'/'+prevDates.length+' дн.</p></div></div>'+(ref.difference===null?"":'<p class="muted">Разница медиан: '+signed22(ref.difference,1)+' '+unit+'</p>')+'</div>';
  }).join("");
  const paired=Object.entries(R.fields).map(([k,[label,unit]])=>'<div class="entry"><h3>'+esc(label)+'</h3><div class="grid"><div><p class="muted">После записанной тренировки</p><b>'+total(s[k].after,unit)+'</b></div><div><p class="muted">После дня без записи занятия</p><b>'+total(s[k].unrecorded,unit)+'</b></div></div></div>').join("");
  const trained=data.filter(d=>d.recordedTraining).length;
  return '<details class="card health-analytics-card"><summary>Анализ восстановления</summary><p class="muted">'+dateLabel(dates[0])+' — '+dateLabel(dates.at(-1))+' · медианы, минимум три наблюдения.</p>'+rows+'<details><summary>Восстановление на следующий день</summary><p class="muted">После записанных занятий: '+trained+' дн. · после дней без записи занятия: '+(data.length-trained)+' дн. Сопоставление по календарной дате, включая предшествующий дню начала периода день.</p>'+paired+'<p class="notice">День без записи не обязательно был днём отдыха. Сравнение не учитывает все различия между днями и не доказывает влияние нагрузки.</p></details><p class="notice">Значения 1–5 — ваши субъективные оценки. Аналитика не определяет медицинскую норму, не вычисляет процент восстановления и не назначает тренировку.</p></details>';
}
