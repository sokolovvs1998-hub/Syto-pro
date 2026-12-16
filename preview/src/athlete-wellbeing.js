"use strict";

const recoveryFields = {
  quality: "Качество сна",
  feeling: "Самочувствие",
  fatigue: "Усталость",
  soreness: "Болезненность мышц",
  stress: "Стресс",
  readiness: "Готовность к занятию",
};
let recoveryIndexSnapshot,recoveryIndex=new Map();
function recoveryDay(date) {
  if(recoveryIndexSnapshot!==S){
    recoveryIndexSnapshot=S;recoveryIndex=new Map();
    // Keep first observation, matching the original lookup.
    for(const row of Athlete.state(S).recovery)if(!recoveryIndex.has(row.date))recoveryIndex.set(row.date,row);
  }
  const r = recoveryIndex.get(date);
  const old = byDate("wellbeing", date)[0];
  return {
    date,
    ...r,
    sleep: old ? old.sleep : (r?.sleep ?? null),
    feeling: old ? old.mood : (r?.feeling ?? null),
  };
}
// Analytics may use an explicitly selected device source. The manual editor
// continues to use recoveryDay, so imported observations never become manual records.
function recoveryObservedDay(date){
  if(date>today())return {date,sleep:null,pulse:null,sleepKind:"missing",pulseKind:"missing"};
  const r=recoveryDay(date),sleepDevice=atelierHealthObservation("sleep",date),pulseDevice=atelierHealthObservation("resting",date);
  const sleep=orbitSleepObservation(r.sleep,sleepDevice);
  const manualPulse=Number.isFinite(r.pulse)&&r.pulse>=25&&r.pulse<=220;
  const devicePulse=!pulseDevice.conflict&&Number.isFinite(pulseDevice.value)&&pulseDevice.value>=25&&pulseDevice.value<=220;
  return {...r,sleep:sleep.value,sleepKind:sleep.kind,sleepConflict:sleep.conflict,
    sleepSourceKey:sleep.kind==="device"?sleepDevice.sourceKey:null,
    pulse:manualPulse?r.pulse:devicePulse?pulseDevice.value:null,
    pulseKind:manualPulse?"manual":devicePulse?"device":"missing",
    pulseSourceKey:!manualPulse&&devicePulse?pulseDevice.sourceKey:null,
    pulseConflict:!manualPulse&&pulseDevice.conflict===true};
}
let recoveryPeriod=7;
function recoveryReport(end,days=7){
  const last=end>today()?today():end;
  const custom=Athlete.state(S).custom;
  const a=Athlete.muscleAnalytics(S.sport,{end:last,days,custom});
  const previous=Athlete.muscleAnalytics(S.sport,{end:shift(last,-days),days,custom});
  if(!a||!previous)return null;
  const load=new Map([...previous.timeline,...a.timeline].map(r=>[r.date,r]));
  const rows=Array.from({length:days*2},(_,i)=>{
    const date=shift(last,i-days*2+1),sport=daySport(date),training=load.get(date);
    return {...recoveryObservedDay(date),sessions:sport.length,minutes:sport.reduce((n,w)=>n+(Number.isFinite(w.minutes)?w.minutes:0),0),
      sets:training?.sets??null,timedSets:training?.timedSets??null,closed:completeDay(date),
      nutrition:Food.coverage(dayFood(date),daySupp(date)),goals:goalsAt(date)};
  });
  return Athlete.recoveryAnalytics(rows,{end:last,days});
}
function athleteRecoveryPanel(){
  const r=recoveryReport(day,recoveryPeriod);
  if(!r)return "";
  const selected=r.today, labels={sleep:"Сон",pulse:"Пульс покоя",...recoveryFields};
  const units={sleep:" ч",pulse:" уд/мин"};
  const title={caution:"Есть факторы, требующие внимания",insufficient:"Пока мало данных о восстановлении",observed:"Самочувствие записано"}[r.status];
  const measures=Object.entries(r.metrics).map(([key,m])=>{
    const unit=units[key]||"/5";
    return `<div class="entry"><div class="row between"><b>${labels[key]}</b><span>${m.mean===null?"—":num(m.mean,1)+unit}</span></div><small class="muted">Записей: ${m.count}/${r.days} · предыдущий период: ${m.previous.mean===null?"мало данных":num(m.previous.mean,1)+unit}${m.delta===null?"":" · изменение "+(m.delta>0?"+":"")+num(m.delta,1)}</small>${m.sources?`<p class="muted">Вручную: ${m.sources.manual} · с устройств: ${m.sources.device}${m.sources.mixed?" · смешанные источники":""}${m.sourceChanged?" · изменение не рассчитано: источники несопоставимы":""}</p>`:""}</div>`;
  }).join("");
  const nutrition=Object.entries(r.nutrition).map(([k,n])=>`<div class="entry"><div class="row between"><span>${({k:"Энергия",p:"Белок",c:"Углеводы"})[k]}</span><b>${n.mean===null?"—":num(n.mean,0)+(k==="k"?" ккал":" г")}</b></div><small class="muted">Подтверждено ${n.count}/${r.days} дней${n.paired?" · ниже записанной цели "+n.belowGoal+"/"+n.paired+" дней":""}</small></div>`).join("");
  const timeline=r.timeline.slice().reverse().map(t=>`<div class="entry"><b>${dateLabel(t.date)}</b><p>${t.sessions??"—"} записанных занятий · ${t.sets??"—"} подх.${t.timedSets?" · "+t.timedSets+" на время":""}</p><p class="muted">Сон: ${t.sleep===null?"—":num(t.sleep,1)+" ч"+(t.sleepKind==="device"?" (устройство)":" (вручную)")} · готовность: ${t.readiness===null?"—":t.readiness+"/5"} · усталость: ${t.fatigue===null?"—":t.fatigue+"/5"}</p><p class="muted">Питание: ${t.nutrition.k.actual===null?"—":num(t.nutrition.k.actual,0)+" ккал"} · белок: ${t.nutrition.p.actual===null?"—":num(t.nutrition.p.actual,0)+" г"}</p></div>`).join("");
  return `<section class="card" id="recovery-intelligence"><h2>Восстановление и нагрузка</h2>
    <label>Период<select id="athlete-recovery-period">${athleteOptions({"7":"7 дней","14":"14 дней","28":"28 дней"},String(recoveryPeriod))}</select></label>
    <p class="muted">${dateLabel(r.start)} — ${dateLabel(r.end)}</p>
    <div class="entry"><h3>${title}</h3><p class="muted">Оценка за ${dateLabel(selected.date)} · известно ${r.selfCount}/5 основных показателей.</p>${r.signals.length?`<ul>${r.signals.map(s=>"<li>"+esc(s.text)+"</li>").join("")}</ul><p>Учитывайте самочувствие при выборе нагрузки. Подсказки не заменяют медицинскую оценку.</p>`:"<p>Даже если предупреждений нет, ориентируйтесь на самочувствие.</p>"}</div>
    <div class="grid"><div class="entry"><small>Записано занятий</small><h3>${r.training.sessions.total??"—"}</h3></div><div class="entry"><small>Подходы с повторениями</small><h3>${r.training.sets.total??"—"}</h3></div></div>
    <details><summary>Сон и самочувствие · сравнение периодов</summary>${measures}</details>
    <details><summary>Питание · подтверждённые дни</summary>${nutrition}<p class="muted">Сравнение с целью не показывает, хватает ли организму энергии или белка. Среднее рассчитывается при наличии хотя бы трёх полностью заполненных дней.</p></details>
    <details><summary>Динамика по дням</summary>${timeline}</details>
    <p class="notice">Пустые показатели не считаются нулём. Записанные занятия отражают только дневник. Сравнение периодов не устанавливает причин ухудшения самочувствия и не является медицинской рекомендацией.</p>
    ${day<=today()?'<button class="btn secondary" data-action="athlete-recovery">Записать восстановление</button>':""}</section>`;
}
document.addEventListener("change",ev=>{
  if(ev.target.id==="athlete-recovery-period"&&[7,14,28].includes(Number(ev.target.value))){
    recoveryPeriod=Number(ev.target.value);
    const panel=document.getElementById("recovery-intelligence");
    if(panel)panel.outerHTML=athleteRecoveryPanel();
  }
});
const atelierRecoveryScale={quality:["Очень плохое","Отличное"],feeling:["Очень плохое","Отличное"],fatigue:["Нет или почти нет","Очень сильная"],soreness:["Нет или почти нет","Очень сильная"],stress:["Нет или почти нет","Очень сильный"],readiness:["Очень низкая","Очень высокая"]};
function atelierRecoveryRating(key,label,value){
  const ends=atelierRecoveryScale[key],selected=[1,2,3,4,5].includes(value)?String(value):"";
  return `<fieldset class="atelier-rating"><legend>${esc(label)}</legend><div class="atelier-rating-options">${[1,2,3,4,5].map(n=>`<label><input type="radio" name="${key}" value="${n}" ${selected===String(n)?"checked":""}><span>${n}</span></label>`).join("")}</div><div class="atelier-rating-caption"><small>${ends[0]}</small><small>${ends[1]}</small></div><label class="atelier-rating-unset"><input type="radio" name="${key}" value="" ${selected===""?"checked":""}><span>Не отмечено</span></label></fieldset>`;
}
function recoveryForm() {
  if(day>today())return;
  const r=recoveryDay(day);
  openSheet("Восстановление",`<form id="athleteRecovery" data-date="${day}"><p class="muted">${dateLabel(day)} · достаточно одного показателя.</p>
    <section class="atelier-recovery-form-section"><label>Сон, часов<input type="number" inputmode="decimal" name="sleep" min="0" max="24" step="any" value="${r.sleep??""}" placeholder="Например, 7,5"></label>
    ${atelierRecoveryRating("feeling",recoveryFields.feeling,r.feeling)}</section>
    <details id="recoveryExtra" class="food-details"><summary>Дополнительные показатели</summary><p class="muted">Необязательно. Если вы заполнили показатель вручную, он используется вместо данных устройства. Пустые поля не считаются нулём.</p>
    <label>Пульс покоя, уд/мин<input type="number" inputmode="numeric" name="pulse" min="25" max="220" value="${r.pulse??""}" placeholder="—"></label>
    ${Object.entries(recoveryFields).filter(([k])=>k!=="feeling").map(([k,label])=>atelierRecoveryRating(k,label,r[k])).join("")}</details>
    <button class="btn full" type="submit">Сохранить</button></form>`);

}
function sportsPlanPanel() {
  const a = Athlete.state(S),
    summaries = new Map(S.supps.map((s) => [s.id, s]));
  const checks = new Map(
    a.supplementChecks
      .filter(
        (c) => c.date === day && (c.record === null || summaries.has(c.record)),
      )
      .map((c) => [c.plan, c]),
  );
  const dates = a.supplementChecks
    .filter(
      (c) => c.date <= day && (c.record === null || summaries.has(c.record)),
    )
    .slice()
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 20);
  return `<section class="card"><h2>Расписание спортивного питания</h2>
    <p class="muted">Ежедневные записи по вашему расписанию. Порция копируется из выбранной записи.</p>
    <button class="btn secondary" data-action="athlete-supp-plan">Добавить в расписание</button>
    ${a.supplementPlan
      .map(
        (
          p,
        ) => `<div class="entry row wrap"><div class="grow"><b>${esc(p.name)}</b> · ${p.time} ${checks.has(p.id) ? " · записано" : ""}</div>
      ${day <= today() && !checks.has(p.id) && (p.source === null || summaries.has(p.source)) ? `<button class="btn plain" data-action="athlete-supp-check" data-id="${esc(p.id)}">${p.source === null ? "Отметить приём" : "Записать приём"}</button>` : ""}
      <button class="iconbtn" data-action="athlete-supp-edit" data-id="${esc(p.id)}" aria-label="Изменить напоминание">✎</button></div>`,
      )
      .join("")}
    ${dates.length ? `<details><summary>История выполнения</summary>${dates.map((c) => `<p>${dateLabel(c.date)} · ${esc(summaries.get(c.record)?.name || a.supplementPlan.find((p) => p.id === c.plan)?.name || "Ручная отметка")}</p>`).join("")}</details>` : ""}</section>`;
}
function supplementPlanForm(p) {
  const source = S.supps
    .slice()
    .sort((x, y) => y.date.localeCompare(x.date))
    .slice(0, 100);
  if (p?.source && !source.some((x) => x.id === p.source)) {
    const previous = S.supps.find((x) => x.id === p.source);
    if (previous) source.push(previous);
  }
  openSheet(
    "Расписание спортивного питания",
    `<form id="athleteSuppPlan" data-id="${esc(p?.id || "")}">
    <label>Название<input name="name" required maxlength="120" value="${esc(p?.name || "")}"></label>
    <label>Время<input name="time" type="time" required value="${p?.time || "08:00"}"></label>
    <label>Запись, из которой брать порцию<select name="source">${athleteOptions({ "": "Только отметка в расписании", ...Object.fromEntries(source.map((x) => [x.id, x.name + " · " + dateLabel(x.date)])) }, p?.source || "")}</select></label>
    <p class="notice">Расписание не добавляет нутриенты заранее. Нажмите «Записать приём» после фактического приёма добавки.</p>
    <button class="btn full">Сохранить</button>
    ${p ? '<button class="btn danger" type="button" data-action="athlete-supp-remove">Удалить из расписания</button>' : ""}</form>`,
  );
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-action^='athlete-']");
  if (!b) return;
  const a = Athlete.state(S);
  switch (b.dataset.action) {
    case "athlete-recovery":
      if (day <= today()) recoveryForm();
      break;
    case "athlete-supp-plan":
      supplementPlanForm();
      break;
    case "athlete-supp-edit": {
      const p = a.supplementPlan.find((x) => x.id === b.dataset.id);
      if (p) supplementPlanForm(p);
      break;
    }
    case "athlete-supp-remove":
      if (
        await change((s) => {
          const w = Athlete.writable(s);
          w.supplementPlan = w.supplementPlan.filter(
            (x) => x.id !== $("#athleteSuppPlan").dataset.id,
          );
        })
      )
        done("Удалено из расписания");
      break;
    case "athlete-supp-check": {
      if (day > today()) return;
      const p = a.supplementPlan.find((x) => x.id === b.dataset.id),
        source = S.supps.find((x) => x.id === p?.source);
      if (!p || (p.source !== null && !source)) return;
      if (
        await change((s) => {
          const w = Athlete.writable(s),
            key = p.id + "-" + day;
          if (
            w.supplementChecks.some(
              (c) =>
                c.id === key &&
                (c.record === null || s.supps.some((x) => x.id === c.record)),
            )
          )
            return;
          let record = null;
          if (source) {
            const same = s.supps.find(
              (x) =>
                x.date === day &&
                x.time === p.time &&
                [
                  "category",
                  "name",
                  "maker",
                  "amount",
                  "unit",
                  "ingredients",
                  "k",
                  "p",
                  "f",
                  "c",
                  "fib",
                  "caffeine",
                ].every((k) => x[k] === source[k]) &&
                JSON.stringify(x.extras || {}) ===
                  JSON.stringify(source.extras || {}),
            );
            record = same?.id || id();
            if (!same)
              s.supps.push({ ...source, id: record, date: day, time: p.time });
          }
          w.supplementChecks = w.supplementChecks.filter((c) => c.id !== key);
          w.supplementChecks.push({ id: key, plan: p.id, date: day, record });
        })
      )
        done("Приём записан");
      break;
    }
  }
});
document.addEventListener("submit", async (ev) => {
  const f = ev.target;
  if (!["athleteSuppPlan", "athleteRecovery"].includes(f.id)) return;
  ev.preventDefault();
  if (!f.reportValidity()) return;
  const d = Object.fromEntries(new FormData(f));
  if (f.id === "athleteSuppPlan") {
    const p = {
      id: f.dataset.id || id(),
      name: d.name.trim(),
      time: d.time,
      source: d.source || null,
    };
    if (
      await change((s) => {
        const a = Athlete.writable(s);
        a.supplementPlan = a.supplementPlan.filter((x) => x.id !== p.id);
        a.supplementPlan.push(p);
      })
    )
      done("Расписание сохранено");
  } else if (validDate(f.dataset.date) && f.dataset.date <= today()) {
    const r = {
      date: f.dataset.date,
      ...Object.fromEntries(
        ["sleep", "pulse", ...Object.keys(recoveryFields)].map((k) => [
          k,
          d[k] == null || d[k] === "" ? null : Number(d[k]),
        ]),
      ),
    };
    if (!Object.entries(r).some(([k, v]) => k !== "date" && v !== null)) {
      notify("Укажите хотя бы один показатель.");
      return;
    }
    if (
      await change((s) => {
        const a = Athlete.writable(s);
        a.recovery = a.recovery.filter((x) => x.date !== r.date);
        const { sleep, feeling, ...observations } = r;
        a.recovery.push(observations);
        const old = s.wellbeing?.find((x) => x.date === r.date);
        s.wellbeing = (s.wellbeing || []).filter((x) => x.date !== r.date);
        s.wellbeing.push({
          date: r.date,
          sleep,
          mood: feeling,
          energy: old?.energy ?? null,
          note: old?.note ?? "",
        });
      })
    )
      done("Данные восстановления сохранены");
  }
});

function athleteNutritionCard(date) {
  const count = daySport(date).length,
    planned = scheduledTraining(date);
  const target = goalsAt(date),
    actual = Food.coverage(dayFood(date), daySupp(date));
  const keys = { k: "Энергия", p: "Белок", c: "Углеводы" };
  const confirmed = completeDay(date);
  const dates = Array.from({ length: 30 }, (_, i) => shift(date, -i)).filter(
    completeDay,
  );
  const cohorts = [[], []];
  for (const d of dates) {
    const coverage = Food.coverage(dayFood(d), daySupp(d));
    if (!Object.keys(keys).every((k) => coverage[k].complete)) continue;
    cohorts[Number(daySport(d).length > 0)].push(coverage);
  }
  const metrics = (rows) =>
    Object.keys(keys)
      .map(
        (k) =>
          num(rows.reduce((sum, c) => sum + c[k].total, 0) / rows.length) +
          " " +
          (k === "k" ? "ккал" : "г"),
      )
      .join(" · ");
  return `<section class="card"><h2>Питание и нагрузка</h2>
    <p class="muted">${dateLabel(date)} · ${count ? "Выполнено занятий: " + count : planned.length ? "По программе: " + planned.length : "Тренировок в дневнике нет"}. ${confirmed ? "Дневник подтверждён" : "Дневник не отмечен как полный"}.</p>
    ${Object.entries(keys)
      .map(([k, label]) => {
        const c = actual[k],
          unit = k === "k" ? "ккал" : "г";
        return `<div class="row between"><span>${label}</span><b>${c.total === null ? "—" : num(c.total) + " " + unit}${target[k] ? " / " + num(target[k]) + " " + unit : ""}${c.known && !c.complete ? " · частично" : ""}</b></div>`;
      })
      .join("")}
    <details><summary>Сравнить подтверждённые дни за 30 дней</summary>
      <p>Порядок показателей: энергия, белок, углеводы.</p>
      ${cohorts.map((rows, i) => `<p>${i ? "С тренировкой" : "Без записанной тренировки"}: ${rows.length >= 3 ? metrics(rows) : "мало данных"} (${rows.length} дн.)</p>`).join("")}
      <p class="muted">Учитываются дни с заполненными значениями. Средние не показывают причину изменений в тренировочных результатах.</p></details>
    <p class="notice">Ориентир меняется только после подтверждения в плане питания. Калории, потраченные на тренировке, не увеличивают цель питания автоматически.</p></section>`;
}
