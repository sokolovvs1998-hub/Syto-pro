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
let healthSourceOwner,healthSourceCache;
function healthSource(){
  if(healthSourceOwner===S&&healthSourceCache)return healthSourceCache;
  const weight=new Map(S.weights.map(w=>[w.date,w.kg]));
  const measures=new Map((S.measurements||[]).map(w=>[w.date,w]));
  const recovery=new Map(Athlete.state(S).recovery.map(w=>[w.date,w]));
  healthSourceOwner=S;
  return healthSourceCache={food:dayFood,supp:daySupp,closed:completeDay,goal:goalsAt,workouts:daySport,
    imported:(kind,d)=>importedHealthSeries(kind).observations.get(d),
    weight:d=>weight.get(d),measure:d=>measures.get(d),recovery:d=>{
      const old=byDate("wellbeing",d)[0],r=recovery.get(d);
      return {...r,sleep:old?old.sleep:r?.sleep,feeling:old?old.mood:r?.feeling,energy:old?.energy??null};
    }};
}
const familyHealthRowsCache=familySnapshotCache(4);
function familyHealthRows(dates){
  return familyHealthRowsCache(S,dates.join("/"),()=>SytoHealthAnalytics.rows(dates,healthSource()));
}
function familyPairedObservationPanel(data,a,b,A,format){
  if(!b)return "";
  const pair=A.pairedObservations(data,a,b);
  if(!pair||!pair.count)return "";
  const means=pair.count>=3?'<div class="grid"><div><small class="muted">'+esc(A.metrics[a].label)+'</small><b>'+format(pair.meanA,A.metrics[a])+'</b></div><div><small class="muted">'+esc(A.metrics[b].label)+'</small><b>'+format(pair.meanB,A.metrics[b])+'</b></div></div>':"";
  return '<section class="entry family-paired-observation"><h3>Сравнение по одним и тем же дням</h3><p class="muted">Совпало '+pair.count+' из '+pair.days+' дн. · по отдельности '+pair.aCount+' и '+pair.bCount+' дн.</p>'+means+(means?'<small class="muted">Средние рассчитаны только по дням, когда оба показателя заполнены.</small>':'<small class="muted">Для сравнения нужны хотя бы три дня с обоими показателями.</small>')+'</section>';
}
function familyTrainingContextPanel(data,A,keys,format){
  if(!familyHasModule("athlete"))return "";
  const rows=["sleep","feeling","p","k"].filter(key=>keys.includes(key)).flatMap(key=>{
    const x=A.trainingContext(data,key);
    return x?.difference===null||!x?[]:[{key,...x}];
  }).slice(0,3);
  if(!rows.length)return "";
  return '<section class="card family-training-context"><h2>Питание и восстановление в дни тренировок</h2><p class="muted">Средние по записанным наблюдениям за выбранный период.</p>'+rows.map(({key,training,other})=>'<div class="entry"><h3>'+esc(A.metrics[key].label)+'</h3><div class="grid"><div><small class="muted">С тренировкой · '+training.count+' дн.</small><b>'+format(training.mean,A.metrics[key])+'</b></div><div><small class="muted">Без записи · '+other.count+' дн.</small><b>'+format(other.mean,A.metrics[key])+'</b></div></div></div>').join("")+'<small class="muted">Если тренировка не записана, это не обязательно день отдыха. Различия описывают дневник, но не доказывают влияние нагрузки.</small></section>';
}
function healthAnalyticsPanel(dates){
  const A=SytoHealthAnalytics,keys=familyHealthKeys(A.metrics);
  if(!keys.length)return "";
  [healthA,healthB]=familyMetricPair(keys,healthA,healthB);
  const data=familyHealthRows(dates),previous=familyHealthRows(dates22(dates.length,shift(dates[0],-1)));
  const size=healthBucket==="auto"?(dates.length<=31?1:7):Number(healthBucket);
  const buckets=A.buckets(data,size),rangeKey=dates[0]+"/"+dates.at(-1)+"/"+size;
  if(rangeKey!==healthRangeKey){healthRangeKey=rangeKey;healthSelection=buckets.length-1;}
  healthSelection=Math.max(0,Math.min(buckets.length-1,healthSelection));
  const options=key=>keys.map(k=>[k,A.metrics[k]]).map(([k,m])=>'<option value="'+k+'" '+(key===k?'selected':'')+'>'+esc(m.label)+'</option>').join("");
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
  const observed=data.filter(row=>row.date<=today());
  const paired=familyPairedObservationPanel(observed,healthA,healthB,A,format);
  const context=familyTrainingContextPanel(observed,A,keys,format);
  const payload=buckets.map(b=>({date:dateLabel(b.from)+(b.to===b.from?"":" — "+dateLabel(b.to)),a:desc(b,healthA),b:healthB?desc(b,healthB):null}));
  return '<section class="card health-analytics-card"><h2>Сопоставление показателей</h2><p class="muted">Оба показателя показаны за один период, каждый по своей шкале. Для сравнения берётся предыдущий период той же длины.</p><div class="grid"><label>Первый показатель<select id="healthMetricA">'+options(healthA)+'</select></label>'+(healthB?'<label>Второй показатель<select id="healthMetricB">'+options(healthB)+'</select></label>':'')+'</div><label>Группировка<select id="healthBucket"><option value="auto" '+(healthBucket==="auto"?"selected":"")+'>Автоматически</option><option value="1" '+(healthBucket==="1"?"selected":"")+'>По дням</option><option value="7" '+(healthBucket==="7"?"selected":"")+'>По 7 дней</option><option value="30" '+(healthBucket==="30"?"selected":"")+'>По 30 дней</option></select></label>'+make(healthA,0)+(healthB?make(healthB,1):"")+paired+'<label>Общий указатель<input id="healthDay" type="range" min="0" max="'+(buckets.length-1)+'" value="'+healthSelection+'" '+(buckets.length===1?"disabled":"")+' aria-valuetext="'+esc(payload[healthSelection].date)+'"></label><p id="healthDate" role="status">'+esc(payload[healthSelection].date)+'</p><p class="notice">'+(familyHasModule("nutrition")?"Нутриенты: только подтверждённые дни с полным известным составом. ":"")+(familyHasModule("athlete")?"Отсутствие записи тренировки не означает подтверждённый отдых. ":"")+'Графики не устанавливают причинно-следственную связь.</p><template id="healthData">'+esc(JSON.stringify(payload))+'</template></section>'+context;
}
document.addEventListener("change",event=>{
  const {id,value}=event.target;
  if(id==="healthMetricA"&&familyHealthKeys(SytoHealthAnalytics.metrics).includes(value)){if(value===healthB)healthB=healthA;healthA=value;}
  else if(id==="healthMetricB"&&familyHealthKeys(SytoHealthAnalytics.metrics).includes(value)){if(value===healthA)healthA=healthB;healthB=value;}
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
  if($("#healthReading1"))$("#healthReading1").textContent=data[i].b;
  event.target.setAttribute("aria-valuetext",data[i].date);
  for(const j of [0,1]){
    const cursor=$("#healthCursor"+j),x=44+i/Math.max(1,data.length-1)*296;
    cursor?.setAttribute("x1",x);cursor?.setAttribute("x2",x);
  }
});


function bodyMeasurementHistory(r,A){
  const entries=r.history.map(row=>{
    const values=Object.entries(row.values).map(([k,v])=>{
      const m=A.metrics[k],c=row.changes[k],unit=k==="fat"?"п. п.":m.unit;
      return '<div class="entry"><div class="row between"><span>'+esc(m.label)+'</span><b>'+num(v,1)+' '+esc(m.unit)+'</b></div>'+(c?'<small class="muted">'+signed22(c.delta,1)+' '+esc(unit)+' к '+esc(dateLabel(c.date))+'</small>':'<small class="muted">Первое измерение в периоде</small>')+'</div>';
    }).join("");
    return '<details><summary>'+esc(dateLabel(row.date))+' · '+Object.keys(row.values).filter(k=>!["fatMass","leanMass"].includes(k)).length+' изм.</summary>'+values+'</details>';
  }).join("");
  return '<section class="card health-analytics-card"><h2>Дневник замеров</h2><p class="muted">'+r.history.length+' дн. с измерениями за выбранный период. Изменения — к предыдущему фактическому измерению этого показателя в периоде.</p>'+(entries||'<p class="empty">Нет замеров за выбранный период.</p>')+'<p class="muted">Жировая и безжировая масса вычисляются только по весу и доле жира за одну дату.</p></section>';
}
function bodyCompositionPanel(dates){
  const A=SytoHealthAnalytics,B=SytoBodySport,source=healthSource();
  const end=dates.at(-1),days=dates.length;
  const all=Array.from({length:Math.max(14,days*2+6)},(_,i)=>shift(end,i-Math.max(14,days*2+6)+1));
  const data=all.map(date=>{const m=source.measure(date)||{};return {date,values:{weight:source.weight(date),fat:m.bodyFat,waist:m.waist,hips:m.hips,chest:m.chest,arm:m.arm}};});
  const r=B.bodyTrend(data,{end,days,target:source.goal(end)?.weight});
  if(!r)return "";
  const fmt=(v,u)=>v===null?"—":num(v,1)+" "+u;
  const w=r.weekly;
  const rows=Object.entries(r.metrics).map(([k,v])=>{
    const m=A.metrics[k],unit=k==="fat"?"п. п.":m.unit;
    return `<div class="entry"><div class="row between"><b>${esc(m.label)}</b><b>${v.current.last?fmt(v.current.last.value,m.unit):"—"}</b></div>
      <p class="muted">Последнее измерение: ${v.current.last?dateLabel(v.current.last.date):"—"} · записей: ${v.current.count}</p>
      <p>Медиана: ${fmt(v.current.median,m.unit)} · ранее: ${fmt(v.previous.median,m.unit)} (${v.previous.count} изм.)${v.delta===null?"":" · "+signed22(v.delta,1)+" "+unit}</p>
      ${v.measured.delta===null?"":`<p class="muted">От первой до последней записи: ${signed22(v.measured.delta,1)} ${unit}</p>`}</div>`;
  }).join("");
  const values=r.timeline.flatMap(t=>[t.weight,t.median]).filter(Number.isFinite);
  let graph='<p class="empty">Нет измерений веса в выбранном периоде.</p>';
  if(values.length){
    const lo=Math.min(...values)-.5,hi=Math.max(...values)+.5;
    const x=i=>44+296*i/Math.max(1,days-1),y=v=>14+80*(hi-v)/(hi-lo);
    const points=r.timeline.map((t,i)=>t.weight===null?"":`<circle cx="${x(i)}" cy="${y(t.weight)}" r="2" fill="var(--muted)"/>`).join("");
    const trend=r.timeline.map((t,i)=>t.median===null?"":`${i>0&&r.timeline[i-1].median!==null?`<line x1="${x(i-1)}" y1="${y(r.timeline[i-1].median)}" x2="${x(i)}" y2="${y(t.median)}" stroke="var(--accent)" stroke-width="2"/>`:""}<circle cx="${x(i)}" cy="${y(t.median)}" r="2" fill="var(--accent)"/>`).join("");
    graph=`<figure class="trend"><svg viewBox="0 0 360 112" role="img" aria-label="Измерения веса и скользящая медиана">${[lo,hi].map(v=>`<line x1="44" x2="340" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="39" y="${y(v)+4}" text-anchor="end">${num(v,1)}</text>`).join("")}${points}${trend}<text x="44" y="109">${dateLabel(r.start)}</text><text x="340" y="109" text-anchor="end">${dateLabel(r.end)}</text></svg><figcaption class="muted">Точки — измерения; акцентная линия — медиана за последние 7 дней.</figcaption></figure>`;
  }
  const strength=familyHasModule("athlete")?SytoIntelligence.strengthChanges(S.sport,end).slice(0,8):[];
  const strengthRows=strength.map(s=>`<div class="entry"><b>${esc(s.name)} · ${s.reps} повт.</b><p>${num(s.previous,1)} → ${num(s.current,1)} кг · ${signed22(s.delta,1)} кг</p><small class="muted">${esc(Athlete.loadModes[s.mode])} · ${s.previousDays} и ${s.currentDays} дней</small></div>`).join("");
  return `${orbitEnabled()?orbitBodyOverview(r):""}<section class="card health-analytics-card"><h2>Состав тела и динамика</h2>
    <p class="muted">${dateLabel(r.start)} — ${dateLabel(r.end)} · сравнение с ${dateLabel(r.priorStart)} — ${dateLabel(r.priorEnd)}</p>
    <div class="grid"><div class="entry"><small>Тренд веса за 7 дней</small><h3>${fmt(w.current.median,"кг")}</h3><small class="muted">${w.current.count}/7 измерений</small></div><div class="entry"><small>По сравнению с предыдущими 7 днями</small><h3>${w.delta===null?"—":signed22(w.delta,1)+" кг"}</h3><small class="muted">${w.previous.count}/7 измерений ранее</small></div></div>
    ${graph}
    ${r.target.weight!==null?`<div class="entry"><b>Сохранённая цель: ${fmt(r.target.weight,"кг")}</b><p>${r.target.gap===null?"Пока мало измерений для сравнения.":"Разница тренда и цели: "+signed22(r.target.gap,1)+" кг"}</p><small class="muted">Цель, которая действовала на конец периода. Это не прогноз даты её достижения.</small></div>`:""}
    <details><summary>Замеры и сравнение периодов</summary>${rows}</details>
    ${familyHasModule("athlete")?`<details><summary>Силовые результаты за 28 дней</summary><p class="muted">Отдельный период до ${dateLabel(end)}: две половины по 14 дней. Одинаковые упражнение, режим веса и число повторений.</p>${strengthRows||'<p class="empty">Нужно минимум два сопоставимых дня в каждой половине периода.</p>'}<p class="notice">Изменения силы и состава тела не доказывают изменение мышечной массы.</p></details>`:""}
    <p class="notice">Медианы рассчитываются минимум по трём измерениям. Пропуски не заполняются. Жировая и безжировая масса — оценки по весу и доле жира за один день; безжировая масса не равна мышечной. Дневные колебания жидкости и разные методы замера могут влиять на результаты.</p></section>${bodyMeasurementHistory(r,A)}`;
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
  const strength=active?'<label>Вариант упражнения<select id="healthStrength">'+options+'</select></label><div class="entry"><b>'+esc(active.name)+'</b><p>'+active.days+' дней · '+active.sets+' подх.</p>'+(active.best?'<p>Наибольший рабочий вес: '+num(active.best.load,1)+' кг × '+active.best.reps+' повт. · '+dateLabel(active.best.date)+'</p>':"")+(active.volume!==null?'<p>Объём: '+num(active.volume,1)+' кг·повт.</p>':"")+'</div>':'<p class="empty">Нет подходов с указанным способом учёта веса.</p>';
  return '<section class="card health-analytics-card"><h2>Спортивная аналитика</h2>'+stats+(t.legacy?'<p class="notice">Старые силовые записи без режима веса: '+t.legacy+'. Они сохранены в истории, но исключены из классифицированных итогов.</p>':"")+'<details><summary>По видам спорта</summary>'+(discipline||'<p class="empty">Нет записей.</p>')+'</details><details><summary>Подходы по основным группам мышц</summary>'+(muscles||'<p class="empty">Нет данных.</p>')+'<p class="muted">По указанной основной группе упражнения. Это число подходов, а не измерение нагрузки на мышцы.</p></details><div class="entry"><h3>Отдельные упражнения</h3>'+strength+'</div><p class="notice">Рабочие, облегчённые, отказные и дроп-сеты учтены; разминка исключена. Упражнения на время, помощь и вес тела не входят в объём повторений с внешним весом. RPE — субъективная оценка, не показатель риска травм.</p></section>';
}
document.addEventListener("change",event=>{
  if(event.target.id!=="healthStrength")return;
  selectedStrengthKey=event.target.value;render();$("#healthStrength")?.focus();
});


function recoveryJournalPanel(j,R){
  const fmt=(k,v)=>num(v,1)+" "+R.fields[k][1];
  const last=j.last?dateLabel(j.last):"Нет записей";
  const rows=j.recent.map(d=>'<div class="entry"><h3>'+esc(dateLabel(d.date))+'</h3>'+(d.count?'<div class="grid">'+Object.entries(d.values).map(([k,v])=>'<div><small class="muted">'+esc(R.fields[k][0])+'</small><br><b>'+esc(fmt(k,v))+'</b></div>').join("")+'</div>':'<p class="muted">Нет ручных измерений</p>')+'</div>').join("");
  const counts=Object.entries(j.counts).map(([k,n])=>'<div class="row between"><span>'+esc(R.fields[k][0])+'</span><b>'+n+' / '+j.days+'</b></div>').join("");
  return '<section class="card health-analytics-card"><h2>Дневник восстановления</h2><p class="muted">Ручные измерения за выбранный период до сегодняшнего дня. Данные устройств доступны отдельно.</p>'+
    (j.days?'<div class="grid"><div><small class="muted">Дней с записями</small><div class="big">'+j.recorded+' / '+j.days+'</div></div><div><small class="muted">Пропущено дней</small><div class="big">'+j.missing+'</div></div></div><progress max="'+j.days+'" value="'+j.recorded+'" aria-label="Полнота дневника восстановления"></progress><p class="muted">Последняя запись: '+esc(last)+' · подряд с записями к концу периода: '+j.streak+' дн.</p><details><summary>Наличие данных по показателям</summary>'+counts+'</details><details><summary>Последние '+j.recent.length+' дн.</summary>'+rows+'</details>':'<p class="empty">В выбранном периоде пока нет прошедших дат.</p>')+
    '<p class="muted">Пропуск означает отсутствие записи, а не плохое восстановление.</p></section>';
}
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
  return recoveryJournalPanel(R.journal(data,today()),R)+'<details class="card health-analytics-card"><summary>Анализ восстановления</summary><p class="muted">'+dateLabel(dates[0])+' — '+dateLabel(dates.at(-1))+' · медианы, минимум три наблюдения.</p>'+rows+(familyHasModule("athlete")?'<details><summary>Восстановление на следующий день</summary><p class="muted">После записанных занятий: '+trained+' дн. · после дней без записи занятия: '+(data.length-trained)+' дн. Сопоставление по календарной дате, включая предшествующий дню начала периода день.</p>'+paired+'<p class="notice">День без записи не обязательно был днём отдыха. Сравнение не учитывает все различия между днями и не доказывает влияние нагрузки.</p></details>':'')+'<p class="notice">Значения 1–5 — ваши субъективные оценки. Аналитика не определяет медицинскую норму, не вычисляет процент восстановления и не назначает тренировку.</p></details>';
}
