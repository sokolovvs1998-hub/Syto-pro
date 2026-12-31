"use strict";

const Health = window.SytoHealthData;
const methodNames = {
  sample: "измерение",
  point: "точечный пульс",
  "interval-mean": "среднее внутри интервала",
  asleep: "записанные стадии сна",
  session: "сеанс",
  sdnn: "SDNN",
  rmssd: "RMSSD",
};
let healthOperation = 0;
let healthPreview = null;
let healthListType = "steps";
let healthListProvider = "all";
let healthListPage = 0;
const healthListSize=40;

function healthProviderLabel(provider) {
  return Health.providers[provider];
}
function healthNativeStatus(status, provider) {
  if (!status || !status.available)
    return status?.needsProvider
      ? "Установите или обновите Health Connect"
      : "Источник недоступен";
  if (provider === "apple")
    return "Apple не раскрывает статус разрешения на чтение. Отсутствие записей может означать ограниченный доступ.";
  return status.granted?.length
    ? "Разрешено типов: " +
        status.granted.length +
        " из " +
        (status.types?.length||Object.keys(Health.metrics).length)
    : "Доступ на чтение пока не предоставлен.";
}
// Explicit per-metric consent. Legacy opt-in stays limited to sleep and resting pulse.
const atelierHealthSyncKey="syto-health-foreground-sync-v1",atelierDefaultSyncTypes=["sleep","resting"];
const atelierSyncTypes=["sleep","resting","hrv","steps","distance","active","workout","weight","fat"];
let atelierSyncRunning=false,atelierSyncAttempt=0,atelierSyncMessage="";
function atelierSyncNormalize(types){
  return Array.isArray(types)?atelierSyncTypes.filter(k=>types.includes(k)):[...atelierDefaultSyncTypes];
}
function atelierSyncPrefs(provider){
  const fallback={provider,enabled:false,types:[...atelierDefaultSyncTypes]};
  try{
    const raw=localStorage.getItem(atelierHealthSyncKey);
    if(raw===provider)return {...fallback,enabled:true};
    const p=JSON.parse(raw||"null");
    return p?.provider===provider?{provider,enabled:p.enabled===true,types:atelierSyncNormalize(p.types)}:fallback;
  }catch{return fallback;}
}
function atelierSyncEnabled(provider){
  const prefs=atelierSyncPrefs(provider);
  return prefs.enabled&&prefs.types.length>0&&Health.state(S).sources[provider]?.enabled===true;
}
function atelierSyncSet(provider,enabled,types=atelierSyncPrefs(provider).types){
  try{
    const chosen=atelierSyncNormalize(types);
    localStorage.setItem(atelierHealthSyncKey,JSON.stringify({provider,enabled:!!enabled&&chosen.length>0,types:chosen}));
    return true;
  }catch{return false;}
}
function atelierSyncControls(provider){
  const p=atelierSyncPrefs(provider);
  return `<section class="atelier-sync-settings"><h3>Автообновление при открытии</h3><p class="muted">Последние 7 дней. Только выбранные показатели и разрешённые системные источники.</p><label class="atelier-switch-row"><span class="atelier-switch-copy"><b>Автоматическая синхронизация</b></span><input class="atelier-switch" type="checkbox" role="switch" id="atelier-health-sync" ${atelierSyncEnabled(provider)?"checked":""} ${p.types.length?"":"disabled"}><span class="atelier-switch-track" aria-hidden="true"></span></label><details><summary>Показатели для обновления · ${p.types.length}</summary><form id="atelierHealthSyncTypes">${atelierSyncTypes.map(k=>`<label class="atelier-switch-row"><span class="atelier-switch-copy"><b>${esc(Health.metrics[k][0])}</b></span><input class="atelier-switch" type="checkbox" role="switch" name="syncType" value="${k}" ${p.types.includes(k)?"checked":""}><span class="atelier-switch-track" aria-hidden="true"></span></label>`).join("")}<p class="muted">Для новых показателей сначала предоставьте системный доступ через импорт. Подробные измерения пульса нужно импортировать вручную.</p><button type="submit" class="btn secondary full">Сохранить выбор</button></form></details>${atelierSyncMessage?`<p role="status" class="muted">${esc(atelierSyncMessage)}</p>`:""}${atelierSyncEnabled(provider)?'<button class="btn secondary" data-action="health-sync-now">Обновить сейчас</button>':""}</section>`;
}
function atelierSyncIdle(){return !busy&&!storageProblem&&!!db&&!document.hidden&&!document.querySelector("dialog[open]")&&!document.activeElement?.matches("input,textarea,select,[contenteditable=true]");}
let atelierSyncRetry=null;
function atelierSyncSummary(selected,types,response,counts){
  const seen=new Set(response.records.map(r=>r?.type));
  const issues=[];
  for(const k of selected){
    const reason=!types.includes(k)||response.skipped?.includes(k)?"нет доступа":
      response.failed?.includes(k)?"ошибка чтения":
      response.limited?.includes(k)?"выберите короткий период в ручном импорте":
      !seen.has(k)?"нет записей":"";
    if(reason)issues.push(Health.metrics[k][0]+" — "+reason);
  }
  if(counts.rejected)issues.push("Пропущено записей — "+counts.rejected);
  const saved=counts.added+counts.updated;
  if(saved)issues.unshift("Добавлено или обновлено — "+saved);
  return issues.join(" · ")||"Записи проверены";
}
async function atelierForegroundHealthSync(force=false,retries=5){
  const provider=SytoPlatform.healthProvider();
  if(!provider||!atelierSyncEnabled(provider)||atelierSyncRunning||document.hidden||!db||storageProblem)return;
  const now=Date.now();
  if(!force&&now-atelierSyncAttempt<15*60000)return;
  clearTimeout(atelierSyncRetry);
  atelierSyncRetry=null;
  const consent=JSON.stringify(atelierSyncPrefs(provider));
  function retry(){
    if(!retries||document.hidden||storageProblem)return;
    atelierSyncRetry=setTimeout(()=>{
      atelierSyncRetry=null;
      if(provider===SytoPlatform.healthProvider()&&JSON.stringify(atelierSyncPrefs(provider))===consent)
        return atelierForegroundHealthSync(force,retries-1);
    },Math.min(12000,1500*2**(5-retries)));
  }
  if(!atelierSyncIdle())return retry();
  atelierSyncRunning=true;
  const before=revision;
  function stale(){
    if(provider!==SytoPlatform.healthProvider()||!atelierSyncEnabled(provider)||JSON.stringify(atelierSyncPrefs(provider))!==consent)return true;
    if(!atelierSyncIdle()||revision!==before){retry();return true;}
    return false;
  }
  try{
    const status=await SytoPlatform.healthStatus();
    if(!status?.available)throw Error("unavailable");
    if(stale())return;
    const types=atelierSyncPrefs(provider).types.filter(k=>status.types?.includes(k)&&(provider==="apple"||status.granted?.includes(k)));
    if(!types.length)throw Error("permissions");
    const range={from:new Date(shift(today(),-6)+"T00:00:00").valueOf(),to:Date.now(),types};
    const response=await SytoPlatform.healthRead(range);
    if(stale())return;
    if(provider==="android"){
      const current=await SytoPlatform.healthStatus();
      if(!current?.available||!types.every(k=>current.granted?.includes(k)))throw Error("permissions");
    }
    if(stale())return;
    if(!Array.isArray(response.records))throw Error("invalid-import");
    const plan=Health.planImport(Health.state(S),provider,response.records,range,now);
    // A successful repeat read is still a synchronization, even with no new rows.
    if(plan.counts.added+plan.counts.updated+plan.counts.unchanged){
      const ok=await change(s=>{const h=Health.writable(s);h.records=plan.records;h.sources[provider]={enabled:true,lastImport:now};});
      if(!ok)throw Error("save");
    }
    atelierSyncMessage=atelierSyncSummary(JSON.parse(consent).types,types,response,plan.counts);
    atelierSyncAttempt=now;
    if(atelierSyncIdle())render();
  }catch(error){
    if(provider!==SytoPlatform.healthProvider()||!atelierSyncEnabled(provider)||JSON.stringify(atelierSyncPrefs(provider))!==consent)return;
    atelierSyncMessage=error.code==="permissions"||error.message==="permissions"?"Нет доступа к выбранным данным":error.message==="save"?"Не удалось сохранить импорт":"Проверьте источник и доступ к данным";
    if(atelierSyncIdle())render();
  }
  finally{atelierSyncRunning=false;}
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)atelierForegroundHealthSync();});
window.addEventListener("focus",()=>atelierForegroundHealthSync());
function atelierHealthObservation(type,date){
  const series=importedHealthSeries(type),value=series.observations.get(date);
  const source=series.sources.find(s=>s.key===series.selected);
  const conflict=series.sources.length>0&&!source;
  return {value:!conflict&&Number.isFinite(value)?value:null,label:source?Health.providers[source.provider]+" · "+source.origin:"",method:source?.method||"",sourceKey:source?.key??null,conflict};
}
function atelierSourceRow(type,series){
  const label=Health.metrics[type][0],selected=series.sources.find(s=>s.key===series.selected);
  const description=selected?healthProviderLabel(selected.provider)+" · "+selected.origin+(type==="hrv"?" · "+(methodNames[selected.method]||selected.method):""):series.sources.length?"Нужно выбрать источник":"Нет импортированных записей";
  return `<div class="atelier-source-row"><div><b>${esc(label)}</b><small>${esc(description)}</small></div><button class="btn plain" type="button" data-action="health-source-select" data-id="${type}" ${series.sources.length?"":"disabled"}>${selected?"Изменить":"Выбрать"}</button></div>`;
}
function atelierSourceSettings(){
  const keys=["sleep","resting","hrv","steps","distance","active","workout","weight","fat","heart"];
  return '<section class="atelier-source-settings"><h3>Источники показателей</h3><p class="muted">Для расчётов каждого показателя используется один выбранный источник. Данные разных часов и приложений не суммируются.</p>'+keys.map(k=>atelierSourceRow(k,importedHealthSeries(k))).join("")+'</section>';
}
function atelierDeviceSummary(date,kind="activity"){
  if(date>today())return "";
  const keys=kind==="body"?["weight","fat"]:kind==="recovery"?["hrv"]:["steps","distance","active","workout"];
  const labels={steps:"Шаги",distance:"Дистанция",active:"Активная энергия",workout:"Время тренировок",weight:"Вес с весов",fat:"Доля жира",hrv:"Вариабельность ритма"};
  const values=keys.map(k=>({key:k,...atelierHealthObservation(k,date)}));
  const hasData=values.some(v=>v.value!==null||v.conflict);
  if(!hasData&&!SytoPlatform.healthProvider()&&!Health.state(S).records.length)return "";
  return `<section class="card atelier-device-card"><div class="atelier-recovery-heading"><div><small>Импортированные измерения · ${esc(dateLabel(date))}</small><h2>${kind==="body"?"Умные весы":kind==="recovery"?"Данные восстановления":"Активность с устройств"}</h2></div></div>
  <div class="atelier-device-grid">${values.map(v=>`<div><span>${labels[v.key]}</span><strong>${v.value===null?"—":num(v.value,["distance","weight","fat","hrv"].includes(v.key)?1:0)} <small>${esc(Health.metrics[v.key][1])}</small></strong><small class="atelier-health-origin">${v.conflict?"Выберите источник":v.value!==null?esc(v.label):"Нет данных"}</small></div>`).join("")}</div>
  <p class="muted">${kind==="activity"?"Не прибавляются к ручным тренировкам и расходу калорий.":kind==="body"?"Не заменяют ручные измерения и не меняют цели.":"HRV зависит от метода измерения; это не оценка готовности."}</p><button class="btn plain" data-action="nav" data-page="settings" data-section="settings-health">Источники данных</button></section>`;
}
let watchSessionRecords=null,watchSessionsByDate=new Map();
function watchSession(date){
  // A stage-free interval is displayed separately and never feeds the sleep average.
  const records=S.healthData?.records;
  if(!records?.length)return "";
  if(records!==watchSessionRecords){
    watchSessionRecords=records;
    watchSessionsByDate=new Map();
    for(const r of records)if(r.type==="sleep"&&r.method==="session"){
      const key=Health.measurementDate(r);
      if(!watchSessionsByDate.has(key))watchSessionsByDate.set(key,[]);
      watchSessionsByDate.get(key).push(r);
    }
  }
  const rows=watchSessionsByDate.get(date)||[];
  if(rows.length!==1)return rows.length?"Сеансов без фаз: "+num(rows.length):"";
  const r=rows[0],clock=(ms,zone)=>new Date(ms+(zone??0)*60000).toISOString().slice(11,16);
  return "Сеанс "+clock(r.start,r.offset)+"–"+clock(r.end,r.offsetEnd??r.offset)+(r.offset==null?" UTC":"")+" · без фаз";
}
function watchConflicts(){
  return Object.keys(Health.metrics).filter(k=>atelierHealthObservation(k,today()).conflict);
}
function watchAccessHint(){
  return '<details class="watch-help"><summary>Если данные с Galaxy Watch не пришли</summary><p>Откройте Samsung Health на телефоне. Сначала проверьте, что шаги и сон уже видны там.</p><p>В Health Connect откройте разрешения приложений. Для Samsung Health разрешите запись нужных показателей, а для СЫТО PRO — их чтение.</p><button class="btn secondary" type="button" data-action="health-os-settings">Открыть Health Connect</button></details>';
}
function watchReport(range,response){
  const counts=new Map();
  for(const r of response.records)counts.set(r.type,(counts.get(r.type)||0)+1);
  const rows=range.types.map(k=>{
    const value=response.skipped?.includes(k)?"Нет доступа":response.limited?.includes(k)?"Сократите период":
      response.failed?.includes(k)?"Ошибка чтения":counts.has(k)?num(counts.get(k))+" зап.":"Нет записей";
    return '<div><span>'+esc(Health.metrics[k][0])+'</span><b>'+value+'</b></div>';
  });
  return '<div class="watch-report">'+rows.join("")+'</div>';
}
function watchStatus(provider){
  const src=Health.state(S).sources[provider],missing=watchConflicts();
  if(missing.length)return "Выберите источник · "+missing.map(k=>Health.metrics[k][0]).join(", ");
  if(!src?.enabled)return "Импорт выключен";
  if(atelierSyncMessage)return atelierSyncMessage;
  return (atelierSyncEnabled(provider)?"Автообновление":"Ручной импорт")+(src.lastImport?" · "+new Date(src.lastImport).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"");
}
function healthCoverageCard(native){
  const dates=Array.from({length:7},(_,i)=>shift(today(),i-6));
  const reasons={"source-conflict":"Выберите источник","source-missing":"Нет выбранного источника","overlap":"Пересечение записей","cross-day":"Интервал пересекает полночь",missing:"Нет данных",present:"Есть данные"};
  const rows=["steps","sleep","resting","hrv","active","workout","weight","distance","fat","heart"].map(type=>{
    const series=importedHealthSeries(type), cells=Health.coverage(series,dates);
    const received=cells.filter(c=>c.status==="present").length;
    const selected=series.sources.find(s=>s.key===series.selected);
    const latest=cells.at(-1);
    const warning=latest.status==="present"?"":reasons[latest.status];
    return '<div class="health-coverage-row"><div class="health-coverage-label"><b>'+esc(Health.metrics[type][0])+'</b><small>'+esc(selected?selected.origin:series.sources.length?"Несколько источников":"Не поступало")+'</small></div><div class="health-coverage-days">'+cells.map(c=>'<span role="img" data-status="'+c.status+'" title="'+esc(c.date+" · "+reasons[c.status])+'" aria-label="'+esc(c.date+" · "+reasons[c.status])+'"></span>').join("")+'</div><div class="health-coverage-right"><b>'+received+'/7</b>'+ (warning?'<small>'+esc(warning)+'</small>':'')+(series.sources.length?'<button class="btn plain" type="button" data-action="health-source-select" data-id="'+type+'">Источник</button>':'')+'</div></div>';
  }).join("");
  return '<section class="health-coverage"><div class="row between"><div><h3>Качество данных с устройств</h3><p class="muted">'+esc(dateLabel(dates[0]))+' — '+esc(dateLabel(dates[6]))+'</p></div><span class="health-coverage-tag">7 дней</span></div><div class="health-coverage-legend"><span><i data-status="present"></i> Есть данные</span><span><i data-status="source-conflict"></i> Требует проверки</span><span><i data-status="missing"></i> Нет данных</span></div>'+rows+'<p class="muted">Ячейка означает, что день содержит показатель, а не что он записан полностью. Пропуски не равны нулю.</p>'+(native?'<button class="btn secondary full" type="button" data-action="health-open" data-id="'+native+'">Проверить доступ и импорт</button>':'')+'</section>';
}
function healthSettingsCard() {
  const local = Health.state(S),
    native = SytoPlatform.healthProvider();
  const counts=new Map();
  for(const row of local.records)counts.set(row.provider,(counts.get(row.provider)||0)+1);
  const providerCard = Object.entries(Health.providers)
    .filter(([key])=>key===native||counts.has(key))
    .map(([key, title]) => {
      const source = local.sources[key];
      const count = counts.get(key)||0;
      return `<div class="entry"><h3>${title}</h3>
      <p class="muted">${key === native ? (source?.enabled ? "Ранее импорт использовался" : "Импорт не настроен или отключён") : "Прямой импорт недоступен в этой сборке"}
      · записей: ${num(count)}${source?.lastImport ? " · последний импорт " + new Date(source.lastImport).toLocaleString("ru-RU") : ""}</p>
      ${key===native?'<p class="muted">Системный доступ проверяется при открытии импорта.</p>':""}
      ${
        key === native
          ? `<div class="row wrap"><button class="btn secondary" data-action="health-open" data-id="${key}">Открыть импорт</button>
      ${source?.enabled ? `<button class="btn plain" data-action="health-disable" data-id="${key}">Отключить импорт</button>` : ""}</div>`
          : ""
      }
      ${count ? `<button class="btn plain" data-action="health-delete" data-id="${key}">Удалить импортированные данные</button>` : ""}</div>`;
    })
    .join("");
  return `<section class="card health-analytics-card"><h2>Данные здоровья</h2>
    <p class="notice">Первый импорт подтверждается вручную. Затем можно включить автоматическое обновление выбранных показателей при открытии приложения. Ручной дневник, цели и калорийность не перезаписываются.</p>
    ${native?"":'<p class="muted">В браузере нет прямого доступа к Apple Health или Health Connect. Уже импортированные измерения можно просматривать и переносить через резервную копию.</p>'}
    <p class="muted">Отключение импорта не отзывает системные разрешения и не удаляет сохранённые записи.</p>
    ${native==="android"?watchAccessHint():""}
    ${providerCard}
    ${native||local.records.length?healthCoverageCard(native):""}
    ${native&&local.sources[native]?.enabled?atelierSyncControls(native):""}
    ${local.records.length?atelierSourceSettings():""}
    ${local.records.length ? '<button class="btn secondary" data-action="health-records">Записи и совпадающие измерения</button>' : ""}
  </section>`;
}
function selectedHealthTypes(form) {
  return new FormData(form)
    .getAll("types")
    .filter((k) => Object.hasOwn(Health.metrics, k));
}
async function healthImportForm(provider) {
  if (provider !== SytoPlatform.healthProvider()) return;
  const token = ++healthOperation;
  healthPreview = null;
  openSheet(
    "Импорт из " + healthProviderLabel(provider),
    `<form id="healthImport" data-provider="${provider}">
    ${provider==="android"?watchAccessHint():""}
    <p role="status" id="healthStatus">Проверяем доступность источника…</p>
    <div class="grid"><label>С<input type="date" name="from" required value="${shift(today(), -6)}"></label>
    <label>По<input type="date" name="to" required max="${today()}" value="${today()}"></label></div>
    <fieldset><legend>Что импортировать</legend>
    ${provider==="android"?'<button class="btn secondary full" type="button" data-action="health-watch" disabled>Выбрать сон, шаги и пульс покоя</button><details class="watch-list"><summary>Выбрать показатели вручную</summary>':""}<div class="row wrap"><button class="btn plain" type="button" data-action="health-select-all" disabled>Все доступные</button><button class="btn plain" type="button" data-action="health-select-none" disabled>Снять выбор</button></div>
      ${Object.entries(Health.metrics)
        .map(
          ([key, [label]]) =>
            `<label class="row"><input type="checkbox" name="types" value="${key}" style="width:auto"> ${label}<small class="watch-access"></small></label>`,
        )
        .join("")}
    ${provider==="android"?"</details>":""}
    <p class="muted" id="healthTypeCount" role="status">Выбрано: 0</p>
    </fieldset>
    <p class="notice">${provider==="android"?"Сначала разрешите чтение в Health Connect. Проверьте записи перед сохранением.":"На iPhone доступ меняется в приложении «Здоровье»."}</p>
    <div class="watch-controls"><button class="btn secondary" type="button" data-action="health-permission" disabled>Запросить доступ</button>
    <button class="btn" type="submit" disabled>Предпросмотр импорта</button>
    <button class="btn plain" type="button" data-action="health-os-settings">Системные настройки</button></div>
    </form>`,
  );
  let status;
  try {
    status = await SytoPlatform.healthStatus();
  } catch {
    status = { available: false };
  }
  const form = $("#healthImport");
  if (token !== healthOperation || !form || !$("#sheet").open) return;
  $("#healthStatus").textContent = healthNativeStatus(status, provider);
  if (!status.available) return;
  form.querySelectorAll("button[disabled]").forEach((b) => {
    b.disabled = false;
  });
  form.querySelectorAll("input[name=types]").forEach((c) => {
    c.disabled = !status.types?.includes(c.value);
    c.checked = !c.disabled&&status.granted?.includes(c.value) === true;
  });
  watchUpdateAccess(form,status);
  updateHealthTypeCount(form);
}
function watchUpdateAccess(form,status){
  if(form.dataset.provider!=="android")return;
  for(const c of form.querySelectorAll("input[name=types]")){
    c.parentElement.querySelector(".watch-access").textContent=c.disabled?"Недоступно":status.granted?.includes(c.value)?"Доступ есть":"Нет доступа";
  }
}
function updateHealthTypeCount(form){
  const status=form?.querySelector("#healthTypeCount");
  const types=selectedHealthTypes(form);
  if(status)status.textContent=types.length?"Выбрано: "+types.map(k=>Health.metrics[k][0]).join(", "):"Показатели не выбраны";
}
function importHealthPreview(provider, range, response, token) {
  const records = response.records;
  if (!Array.isArray(records)) throw Error("invalid-import");
  const stamp = Date.now(),
    planned = Health.planImport(
      Health.state(S),
      provider,
      records,
      range,
      stamp,
    );
  // Keep the new rows in memory only until an explicit, current confirmation.
  healthPreview = { provider, range, records, token, stamp, revision };
  const n = planned.counts;
  const unavailable = (response.skipped || [])
    .filter((key) => Object.hasOwn(Health.metrics, key))
    .map((key) => Health.metrics[key][0]);
  const accepted=new Set(records.filter(r=>r&&r.start<range.to&&r.end>=range.from&&Health.normalize(provider,r,stamp)).map(r=>r.type));
  const autoTypes=atelierSyncNormalize(range.types).filter(k=>accepted.has(k));
  healthPreview.autoTypes=autoTypes;
  const imported = records.slice(0, 20).flatMap((raw) => {
    const row = Health.normalize(provider, raw, stamp);
    return row ? [healthRecordMarkup(row)] : [];
  });
  openSheet(
    "Предпросмотр импорта",
    `<div id="healthImportPreview"><p>Новых: ${n.added} · обновлений: ${n.updated} · без изменений: ${n.unchanged}.</p>
    ${provider==="android"?watchReport(range,response):""}
    ${provider==="android"&&records.some(r=>r.type==="sleep"&&r.method==="session")?'<p class="muted">Для сеанса без фаз показываем только интервал. В средний сон он не входит.</p>':""}
    ${n.rejected ? `<p class="notice">Записей за пределами периода или с неподдерживаемыми значениями: ${n.rejected}.</p>` : ""}
    ${n.retainedCorrections ? `<p class="notice">Сохранено ручных исправлений: ${n.retainedCorrections}.</p>` : ""}
    ${unavailable.length ? `<p class="notice">Нет доступа: ${esc(unavailable.join(", "))}.</p>` : ""}
    ${records.length ? `<details><summary>Посмотреть первые ${Math.min(records.length, 20)} записей</summary>${imported.join("")}</details>` : '<p class="empty">За этот период источник не предоставил данных. Проверьте период и разрешения.</p>'}
    ${provider==="android"&&!records.length?watchAccessHint()+'<button class="btn secondary full" data-action="health-open" data-id="android">Проверить доступ и период</button>':""}
    ${provider==="android"&&autoTypes.length&&!atelierSyncEnabled(provider)&&(n.added+n.updated||n.unchanged)?'<label class="row"><input style="width:auto" type="checkbox" id="watchAuto"> Обновлять при открытии: '+esc(autoTypes.map(k=>Health.metrics[k][0]).join(", "))+'</label>':""}
    ${n.added + n.updated || (n.unchanged&&!Health.state(S).sources[provider]?.enabled) || (provider==="android"&&autoTypes.length&&!atelierSyncEnabled(provider)&&n.unchanged) ? '<button class="btn full" data-action="health-commit">Сохранить импорт</button>' : ""}
    <button class="btn plain full" data-action="close">Закрыть</button></div>`,
  );
}
function healthRecordMarkup(row, editable = false) {
  const label = row.type==="sleep"&&row.method==="session"?"Интервал без фаз":Health.metrics[row.type][0];
  const zone =
    row.zone ||
    (row.offset == null
      ? "UTC, зона неизвестна"
      : "UTC" +
        (row.offset < 0 ? "−" : "+") +
        String(Math.floor(Math.abs(row.offset) / 60)).padStart(2, "0") +
        ":" +
        String(Math.abs(row.offset) % 60).padStart(2, "0"));
  const at = new Date(row.start + (row.offset ?? 0) * 60000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
  return `<div class="entry"><div class="row between"><b>${label} · ${num(Health.valueOf(row), 2)} ${row.unit}</b>
  ${editable && !(row.type==="sleep"&&row.method==="session") ? `<button class="btn plain" data-action="health-edit" data-id="${esc(row.id)}">Исправить</button>` : ""}</div>
  <p class="muted">${at} · ${esc(zone)} · ${healthProviderLabel(row.provider)} · ${esc(row.origin)} · ${methodNames[row.method] || row.method}
  ${row.correction ? " · исправлено вручную" : ""}</p></div>`;
}
function healthRecordsForm() {
  const local = Health.state(S),
    type = healthListType,
    data = Health.daily(local, type);
  const matching = local.records
    .filter((r) => r.type === type && (healthListProvider==="all"||r.provider===healthListProvider))
    .sort((a, b) => b.start - a.start||a.id.localeCompare(b.id));
  const pages=Math.max(1,Math.ceil(matching.length/healthListSize));
  healthListPage=Math.max(0,Math.min(healthListPage,pages-1));
  const rows=matching.slice(healthListPage*healthListSize,(healthListPage+1)*healthListSize);
  openSheet(
    "Записи здоровья",
    `<form id="healthChoice"><label>Показатель<select id="healthListType">${Object.entries(
      Health.metrics,
    )
      .map(
        ([key, [label]]) =>
          `<option value="${key}" ${type === key ? "selected" : ""}>${label}</option>`,
      )
      .join("")}</select></label>
    <label>Показывать записи<select id="healthListProvider"><option value="all" ${healthListProvider==="all"?"selected":""}>Все источники</option>${Object.entries(Health.providers).map(([key,title])=>`<option value="${key}" ${healthListProvider===key?"selected":""}>${esc(title)}</option>`).join("")}</select></label>
    <label>Источник для графика<select name="source"><option value="">Автоматически, если источник один</option>
       ${data.sources.map((s) => `<option value="${esc(s.key)}" ${local.choices[type] === s.key ? "selected" : ""}>${healthProviderLabel(s.provider)} · ${esc(s.origin)} · ${methodNames[s.method] || s.method}</option>`).join("")}</select></label>
    ${data.sources.length ? '<button class="btn secondary" type="submit">Сохранить источник</button>' : ""}
    <p class="notice">Для графика используется один источник и метод. Дней без выбранного источника: ${data.unresolved}. Дней с пересечением в источнике: ${data.overlapping}. Точных дублей исключено из расчётов: ${data.duplicates}. Записей с интервалом через полночь, оставленных только в списке: ${data.crossDay}. Сон относится к дате окончания записи.</p>
    </form><p class="muted">Фильтр меняет только список записей, но не данные на графике.</p><div class="row between wrap health-list-paging"><button class="btn secondary" data-action="health-list-prev" ${healthListPage===0?"disabled":""}>Назад</button><span role="status" id="healthListCount">${matching.length?num(healthListPage*healthListSize+1)+"–"+num(Math.min((healthListPage+1)*healthListSize,matching.length))+" из "+num(matching.length):"0 записей"}</span><button class="btn secondary" data-action="health-list-next" ${healthListPage+1>=pages?"disabled":""}>Далее</button></div>${rows.length ? rows.map((row) => healthRecordMarkup(row, true)).join("") : '<p class="empty">Записей этого типа для выбранного источника пока нет.</p>'}`,
  );
}
function healthCorrectionForm(row) {
  const [label, unit, , min, max] = Health.metrics[row.type];
  openSheet(
    "Исправление измерения",
    `<form id="healthCorrection" data-id="${esc(row.id)}">
    <p class="muted">Исходное значение: ${num(row.value, 2)} ${unit}. Пустое поле снимает исправление.</p>
    <label>${label}, ${unit}<input name="value" type="number" inputmode="decimal" min="${min}" max="${max}" step="${row.type === "steps" ? "1" : "any"}" value="${row.correction?.value ?? ""}"></label>
    <button class="btn">Сохранить</button></form>`,
  );
}
$("#sheet").addEventListener("close", () => {
  ++healthOperation;
  healthPreview = null;
});
document.addEventListener("change", (ev) => {
  if (
    ev.target.id === "healthListType" &&
    Object.hasOwn(Health.metrics, ev.target.value)
  ) {
    healthListType = ev.target.value;
    healthListPage=0;
    healthRecordsForm();
    $("#healthListType").focus();
  } else if(ev.target.id==="healthListProvider"&&(ev.target.value==="all"||Object.hasOwn(Health.providers,ev.target.value))){
    healthListProvider=ev.target.value;
    healthListPage=0;
    healthRecordsForm();
    $("#healthListProvider").focus();
  } else if(ev.target.name==="types"&&ev.target.form?.id==="healthImport")updateHealthTypeCount(ev.target.form);
});
document.addEventListener("submit", async (ev) => {
  const form = ev.target;
  if (!["healthImport", "healthChoice", "healthCorrection"].includes(form.id))
    return;
  ev.preventDefault();
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  if (form.id === "healthImport") {
    const types = selectedHealthTypes(form),
      provider = form.dataset.provider;
    const start = values.get("from"),
      end = values.get("to");
    const from = new Date(start + "T00:00:00").valueOf(),
      to = new Date(shift(end, 1) + "T00:00:00").valueOf();
    if (
      !types.length ||
      !validDate(start) ||
      !validDate(end) ||
      end < start ||
      end > today() ||
      to - from > 367 * 86400000
    ) {
      notify("Выберите показатели и период до года.");
      return;
    }
    const token = ++healthOperation;
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    $("#healthStatus").textContent = "Читаем записи на устройстве…";
    try {
      const range = { from, to, types };
      const response = await SytoPlatform.healthRead(range);
      if (
        token !== healthOperation ||
        !$("#sheet").open ||
        $("#healthImport") !== form
      )
        return;
      importHealthPreview(provider, range, response, token);
    } catch (error) {
      if (token === healthOperation && $("#healthImport") === form)
        $("#healthStatus").textContent =
          error.code === "health-limit" || error.message === "health-limit"
            ? "Слишком много записей. Выберите более короткий период."
            : error.code === "permissions"
              ? "Разрешения изменились. Проверьте доступ и повторите."
              : "Импорт не завершился. Данные не сохранены.";
    } finally {
      submit.disabled = false;
    }
  } else if (form.id === "healthChoice") {
    const value = values.get("source");
    const type=healthListType;
    if(value&&!Health.daily(Health.state(S),type).sources.some(s=>s.key===value)){notify("Источник больше недоступен. Откройте список заново.");return;}
    if (
      await change((s) => {
        const h = Health.writable(s);
        if (value) h.choices[type] = value;
        else delete h.choices[type];
      })
    ) {
      render();
      healthRecordsForm();
      notify("Источник сохранён");
    }
  } else if (
    await change((s) => {
      const row = Health.writable(s).records.find(
        (r) => r.id === form.dataset.id,
      );
      if (row)
        row.correction =
          values.get("value") === ""
            ? null
            : { value: Number(values.get("value")), at: Date.now() };
    })
  ) {
    healthRecordsForm();
    notify("Исправление сохранено");
  }
});
document.addEventListener("click", async (ev) => {
  const button = ev.target.closest("[data-action^='health-']");
  if (!button) return;
  const action = button.dataset.action,
    provider = button.dataset.id;
  if(action==="health-sync-now")await atelierForegroundHealthSync(true);
  else if (action === "health-open") healthImportForm(provider);
  else if (action === "health-records") {healthListPage=0;healthRecordsForm();}
  else if(action==="health-source-select"&&Object.hasOwn(Health.metrics,provider)){healthListType=provider;healthListProvider="all";healthListPage=0;healthRecordsForm();}
  else if(action==="health-list-prev"||action==="health-list-next"){
    healthListPage+=action==="health-list-next"?1:-1;
    healthRecordsForm();
    const next=document.querySelector('[data-action="'+action+'"]');
    if(next&&!next.disabled)next.focus();
    else $("#healthListType").focus();
  }
  else if(action==="health-watch"||action==="health-select-all"||action==="health-select-none"){
    const form=$("#healthImport");
    if(!form)return;
    for(const input of form.querySelectorAll('input[name="types"]:not(:disabled)'))input.checked=action==="health-watch"?["sleep","steps","resting"].includes(input.value):action==="health-select-all";
    updateHealthTypeCount(form);
  }
  else if (action === "health-edit") {
    const row = Health.state(S).records.find((r) => r.id === button.dataset.id);
    if (row) healthCorrectionForm(row);
  } else if (action === "health-os-settings") {
    try {
      await SytoPlatform.healthSettings();
    } catch {
      notify("Откройте настройки данных здоровья вручную.");
    }
  } else if (action === "health-permission") {
    const form = $("#healthImport"),
      types = selectedHealthTypes(form);
    if (!types.length) {
      notify("Выберите хотя бы один показатель.");
      return;
    }
    button.disabled = true;
    try {
      const status = await SytoPlatform.healthPermissions(types);
      if(form === $("#healthImport") && $("#sheet").open)watchUpdateAccess(form,status);
      if (form === $("#healthImport") && $("#sheet").open)
        $("#healthStatus").textContent = healthNativeStatus(
          status,
          form.dataset.provider,
        );
    } catch {
      notify("Запрос доступа не завершён.");
    } finally {
      button.disabled = false;
    }
  } else if (action === "health-commit") {
    const preview = healthPreview;
    if (
      !preview ||
      preview.revision !== revision ||
      preview.token !== healthOperation ||
      !$("#healthImportPreview")
    ) {
      notify("Откройте предпросмотр заново.");
      return;
    }
    const automatic=$("#watchAuto")?.checked===true;
    button.disabled=true;
    if(preview.provider==="android"){
      try{
        const current=await SytoPlatform.healthStatus();
        if(!current?.available||preview.records.some(r=>!current.granted?.includes(r.type)))throw Error("permissions");
      }catch{
        button.disabled=false;
        notify("Проверьте разрешения и повторите импорт.");
        return;
      }
      if(preview!==healthPreview||preview.revision!==revision||!button.isConnected||!$("#sheet").open){button.disabled=false;return;}
    }
    // A native read happens only in the preceding user-initiated preview. Confirming writes the shown batch.
    const { records } = Health.planImport(
      Health.state(S),
      preview.provider,
      preview.records,
      preview.range,
      preview.stamp,
    );
    if (
      await change((s) => {
        const h = Health.writable(s);
        h.records = records;
        h.sources[preview.provider] = {
          enabled: true,
          lastImport: preview.stamp,
        };
      })
    ) {
      healthPreview = null;
      const synced=!automatic||atelierSyncSet(preview.provider,true,preview.autoTypes);
      atelierSyncMessage="";
      done(synced?"Данные здоровья сохранены":"Импорт сохранён. Автообновление не включилось.");
    }else button.disabled=false;
  } else if (
    action === "health-disable" &&
    Object.hasOwn(Health.providers, provider)
  ) {
    if (
      await change((s) => {
        Health.writable(s).sources[provider].enabled = false;
      })
    ) {
      atelierSyncSet(provider,false);
      render();
      notify(
        "Импорт отключён. Системные разрешения можно отозвать в настройках.",
      );
    }
  } else if (
    action === "health-delete" &&
    Object.hasOwn(Health.providers, provider) &&
    confirm(
      "Удалить импортированные записи этого источника и их исправления? Ручной дневник сохранится.",
    )
  ) {
    if (busy || !db) return;
    busy = true;
    try {
      accept(await Store.eraseHealth(db, revision, provider));
      if(SytoPlatform.healthProvider()===provider)atelierSyncSet(provider,false);
      done("Импортированные данные удалены");
    } catch {
      notify(
        "Записи не удалены. Проверьте, открыт ли дневник в другой вкладке.",
      );
    } finally {
      busy = false;
    }
  }
});

document.addEventListener("change",e=>{if(e.target.id!=="atelier-health-sync")return;const provider=SytoPlatform.healthProvider();if(!provider||!atelierSyncSet(provider,e.target.checked)){e.target.checked=false;notify("Не удалось сохранить настройку.");return;}atelierSyncMessage="";render();if(atelierSyncEnabled(provider))atelierForegroundHealthSync(true);});

document.addEventListener("submit",e=>{if(e.target.id!=="atelierHealthSyncTypes")return;e.preventDefault();const provider=SytoPlatform.healthProvider();if(!provider)return;const p=atelierSyncPrefs(provider),types=new FormData(e.target).getAll("syncType");if(!atelierSyncSet(provider,p.enabled,types)){notify("Не удалось сохранить выбор.");return;}atelierSyncMessage="";render();notify("Показатели синхронизации сохранены");if(atelierSyncEnabled(provider))atelierForegroundHealthSync(true);});
