(function (root) {
  "use strict";

  const providers = { apple: "Apple Health", android: "Health Connect" };
  const metrics = {
    steps: ["Шаги", "шаг.", "sum", 0, 1000000],
    distance: ["Дистанция", "км", "sum", 0, 10000],
    weight: ["Масса тела", "кг", "last", 1, 700],
    fat: ["Доля жира", "%", "last", 0, 100],
    sleep: ["Время сна", "ч", "sum", 0, 48],
    heart: ["Пульс", "уд/мин", "mean", 1, 400],
    resting: ["Пульс покоя", "уд/мин", "mean", 1, 400],
    hrv: ["Вариабельность ритма", "мс", "mean", 0, 10000],
    active: ["Активная энергия", "ккал", "sum", 0, 100000],
    workout: ["Тренировки", "мин", "sum", 0, 2880],
  };
  const maxRecords = 100000;
  const methods = {
    sleep: ["asleep", "session"],
    heart: ["point", "interval-mean"],
    hrv: ["sdnn", "rmssd"],
    workout: ["session"],
  };
  const text = (x, max) =>
    typeof x === "string" && x.trim().length > 0 && x.length <= max;
  const time = (x) => Number.isSafeInteger(x) && x >= 0 && x < 4102444800000;
  const offset = (x) =>
    x === null || (Number.isInteger(x) && Math.abs(x) <= 840);
  const isProvider = (key) => Object.hasOwn(providers, key);
  const known = (x, type) =>
    Number.isFinite(x) &&
    x >= metrics[type][3] &&
    x <= metrics[type][4] &&
    (type !== "steps" || Number.isInteger(x));
  const empty = () => ({ version: 1, records: [], sources: {}, choices: {} });
  const state = (data) => data.healthData || empty();
  const writable = (data) => (data.healthData ??= empty());
  const keyOf = (provider, type, sourceId) =>
    JSON.stringify([provider, type, sourceId]);
  const sourceKey = (row) =>
    JSON.stringify([row.provider, row.origin, row.method]);

  const sleepStageKinds=["awake","light","deep","rem","asleep","unknown"];
  function normalizeSleepStages(raw){
    if(raw.sleepStages==null)return null;
    if(raw.type!=="sleep"||!Array.isArray(raw.sleepStages)||!raw.sleepStages.length||raw.sleepStages.length>512)return false;
    const sorted=raw.sleepStages.map(s=>({start:s?.start,end:s?.end,kind:s?.kind})).sort((a,b)=>a.start-b.start||a.end-b.end);
    let last=raw.start,total=0;
    for(const s of sorted){
      if(!time(s.start)||!time(s.end)||s.start<last||s.end<=s.start||s.start<raw.start||s.end>raw.end||!sleepStageKinds.includes(s.kind))return false;
      last=s.end;if(["light","deep","rem","asleep"].includes(s.kind))total+=s.end-s.start;
    }
    return Math.abs(total/3600000-raw.value)<1e-6?sorted:false;
  }

  function normalize(provider, raw, importedAt) {
    if (
      !isProvider(provider) ||
      !raw ||
      !Object.hasOwn(metrics, raw.type) ||
      !text(raw.sourceId, 240) ||
      !text(raw.origin, 200) ||
      !time(raw.start) ||
      !time(raw.end) ||
      raw.end < raw.start ||
      !offset(raw.offset ?? null) ||
      !time(importedAt) ||
      !known(raw.value, raw.type) ||
      (raw.type==="sleep" && raw.method==="session" &&
        (provider!=="android" || raw.end<=raw.start || raw.sleepStages!=null ||
         Math.abs((raw.end-raw.start)/3600000-raw.value)>1e-6)) ||
      !(methods[raw.type] || ["sample"]).includes(raw.method) ||
      (raw.updatedAt != null && !time(raw.updatedAt)) ||
      (raw.offsetEnd != null && !offset(raw.offsetEnd)) ||
      (raw.activity != null && !text(raw.activity, 100)) ||
      (raw.zone != null && !text(raw.zone, 100))
    )
      return null;
    const sleepStages=normalizeSleepStages(raw);
    if(sleepStages===false)return null;
    return {
      ...(sleepStages?{sleepStages}:{}),
      id: keyOf(provider, raw.type, raw.sourceId),
      provider,
      type: raw.type,
      sourceId: raw.sourceId,
      origin: raw.origin,
      start: raw.start,
      end: raw.end,
      offset: raw.offset ?? null,
      offsetEnd: raw.offsetEnd ?? null,
      zone: raw.zone ?? null,
      unit: metrics[raw.type][1],
      value: raw.value,
      method: raw.method,
      importedAt,
      updatedAt: raw.updatedAt ?? null,
      activity: raw.activity ?? null,
      correction: null,
    };
  }
  function valid(data) {
    if (data === undefined) return true;
    if (
      data?.version !== 1 ||
      !Array.isArray(data.records) ||
      data.records.length > maxRecords ||
      !data.sources ||
      Array.isArray(data.sources) ||
      typeof data.sources !== "object" ||
      !data.choices ||
      Array.isArray(data.choices) ||
      typeof data.choices !== "object"
    )
      return false;
    const ids = new Set();
    for (const row of data.records) {
      const r = normalize(row?.provider, row, row?.importedAt);
      if (
        !r ||
        r.id !== row.id ||
        r.unit !== row.unit ||
        ids.has(r.id) ||
        !(
          row.correction === null ||
          (row.correction &&
            known(row.correction.value, row.type) &&
            time(row.correction.at))
        )
      )
        return false;
      ids.add(r.id);
    }
    return (
      Object.entries(data.sources).every(
        ([key, s]) =>
          isProvider(key) &&
          s &&
          typeof s.enabled === "boolean" &&
          (s.lastImport === null || time(s.lastImport)),
      ) &&
      Object.entries(data.choices).every(
        ([type, value]) => Object.hasOwn(metrics, type) && text(value, 480),
      )
    );
  }

  const payloadKeys = [
    "value",
    "start",
    "end",
    "offset",
    "offsetEnd",
    "method",
    "origin",
    "activity",
    "updatedAt",
    "zone",
  ];
  function samePayload(a,b){
    return payloadKeys.every(k=>a[k]===b[k])&&JSON.stringify(a.sleepStages??null)===JSON.stringify(b.sleepStages??null);
  }
  function planImport(data, provider, records, range, now) {
    if (
      !isProvider(provider) ||
      !Array.isArray(records) ||
      records.length > maxRecords ||
      !time(range.from) ||
      !time(range.to) ||
      range.to <= range.from ||
      !Array.isArray(range.types) ||
      !range.types.length ||
      !range.types.every((k) => Object.hasOwn(metrics, k))
    )
      throw Error("invalid-import");
    const rows = new Map(data.records.map((r) => [r.id, r]));
    const incoming = new Map();
    const counts = {
      added: 0,
      updated: 0,
      unchanged: 0,
      rejected: 0,
      retainedCorrections: 0,
    };
    for (const raw of records) {
      const next = normalize(provider, raw, now);
      if (
        !next ||
        next.start >= range.to ||
        next.end < range.from ||
        !range.types.includes(next.type)
      ) {
        counts.rejected++;
        continue;
      }
      const old = incoming.get(next.id);
      if (old) {
        if (samePayload(old,next)) continue;
        // Ambiguous duplicates without a monotonic provider revision abort before persistence.
        if (
          old.updatedAt === null ||
          next.updatedAt === null ||
          old.updatedAt === next.updatedAt
        )
          throw Error("invalid-import");
        if (old.updatedAt > next.updatedAt) continue;
      }
      incoming.set(next.id, next);
    }
    for (const next of incoming.values()) {
      const old = rows.get(next.id);
      // A legacy adapter may omit metadata; retain verified stages only when interval and value are unchanged.
      if(old?.method==="asleep"&&next.method==="session"){counts.unchanged++;continue;}
      if(old?.sleepStages&&!next.sleepStages&&old.start===next.start&&old.end===next.end&&old.value===next.value)next.sleepStages=old.sleepStages;
      if (!old) counts.added++;
      else if (
        (old.updatedAt !== null &&
          (next.updatedAt === null || old.updatedAt > next.updatedAt)) ||
        samePayload(old,next)
      ) {
        counts.unchanged++;
        continue;
      } else {
        counts.updated++;
        next.correction = old.correction;
        if (next.correction) counts.retainedCorrections++;
      }
      rows.set(next.id, next);
    }
    if (rows.size > maxRecords) throw Error("health-limit");
    return { counts, records: [...rows.values()] };
  }
  function checkedDate(timestamp, minutes) {
    return new Date(timestamp + (minutes ?? 0) * 60000)
      .toISOString()
      .slice(0, 10);
  }
  const measurementDate = (row) =>
    row.type === "sleep"
      ? checkedDate(row.end, row.offsetEnd ?? row.offset)
      : checkedDate(row.start, row.offset);
  const valueOf = (row) => row.correction?.value ?? row.value;
  // Exact duplicates from the same selected source are safe to collapse for display.
  // Never merge differing intervals, values, stages or corrected measurements.
  function uniqueSamples(rows) {
    const seen=new Set(), result=[];
    for(const row of rows){
      const key=JSON.stringify([sourceKey(row),row.start,row.end,row.offset,row.offsetEnd,row.value,row.correction?.value??null,row.sleepStages??null,row.activity??null]);
      if(seen.has(key))continue;
      seen.add(key);result.push(row);
    }
    return result;
  }
  function daily(data, type) {
    if (!Object.hasOwn(metrics, type)) throw Error("invalid-type");
    const groups = new Map(),
      typesources = new Map(),
      reducer = metrics[type][2];
    let crossDay = 0;
    const issuesByDate=new Map();
    let duplicates=0;
    for (const row of data.records) {
      if (row.type !== type || (type==="sleep" && row.method==="session")) continue;
      const key = sourceKey(row),
        date = measurementDate(row);
      typesources.set(key, {
        key,
        method: row.method,
        provider: row.provider,
        origin: row.origin,
      });
      if (
        reducer === "sum" &&
        type !== "sleep" &&
        checkedDate(
          Math.max(row.start, row.end - 1),
          row.offsetEnd ?? row.offset,
        ) !== date
      ) {
        crossDay++;
        issuesByDate.set(date,"cross-day");
        continue;
      }
      if (!groups.has(date)) groups.set(date, new Map());
      const sources = groups.get(date);
      if (!sources.has(key)) sources.set(key, []);
      sources.get(key).push(row);
    }
    const selected =
      data.choices[type] ??
      (typesources.size === 1 ? typesources.keys().next().value : null);
    const observations = new Map();
    let unresolved = 0,
      overlapping = 0;
    for (const [date, bySource] of groups) {
      if (!selected || !bySource.has(selected)) {
        unresolved++;
        issuesByDate.set(date,selected?"source-missing":"source-conflict");
        continue;
      }
      const all=bySource.get(selected);
      const samples = uniqueSamples(all).sort(
          (a, b) =>
            a.start - b.start || a.end - b.end || a.id.localeCompare(b.id),
        );
      duplicates+=all.length-samples.length;
      let lastEnd = -1,
        lastStart = -1,
        conflict = false;
      for (const r of samples) {
        if (
          (r.start < lastEnd || r.start === lastStart) &&
          (reducer === "sum" || r.method === "interval-mean")
        )
          conflict = true;
        lastEnd = Math.max(lastEnd, r.end);
        lastStart = r.start;
      }
      if (conflict) {
        overlapping++;
        issuesByDate.set(date,"overlap");
        continue;
      }
      const total = samples.reduce((sum, r) => sum + valueOf(r), 0);
      observations.set(
        date,
        reducer === "last"
          ? valueOf(samples.at(-1))
          : reducer === "mean"
            ? total / samples.length
            : total,
      );
    }
    return {
      observations,
      sources: [...typesources.values()],
      selected,
      unresolved,
      overlapping,
      crossDay,
      duplicates,
      issuesByDate,
    };
  }
  function sleepTimeline(data,date){
    const series=daily(data,"sleep"),selected=series.selected;
    const rows=uniqueSamples(data.records.filter(r=>r.type==="sleep"&&measurementDate(r)===date&&sourceKey(r)===selected)).sort((a,b)=>a.start-b.start);
    if(!series.observations.has(date)||!rows.length)return {status:"unavailable",segments:[],source:null};
    const segments=rows.flatMap(r=>r.sleepStages||[]).sort((a,b)=>a.start-b.start);
    if(!segments.length)return {status:"legacy",segments:[],source:selected};
    const duration=Object.fromEntries(sleepStageKinds.map(k=>[k,0]));
    for(const s of segments)duration[s.kind]+=(s.end-s.start)/60000;
    return {status:rows.every(r=>r.sleepStages)?"recorded":"partial",segments,duration,source:selected,start:rows[0].start,end:Math.max(...rows.map(r=>r.end)),corrected:rows.some(r=>r.correction!=null),provider:rows[0].provider,offset:rows[0].offset};
  }
  function coverage(series, dates) {
    return dates.map(date=>({
      date,
      value:series.observations.has(date)?series.observations.get(date):null,
      status:series.observations.has(date)?"present":series.issuesByDate?.get(date)||"missing",
    }));
  }
  function removeProvider(data, provider) {
    const h = writable(data);
    h.records = h.records.filter((r) => r.provider !== provider);
    delete h.sources[provider];
    for (const [type, source] of Object.entries(h.choices))
      if (source.startsWith(JSON.stringify([provider]).slice(0, -1) + ","))
        delete h.choices[type];
  }
  root.SytoHealthData = {
    providers,
    metrics,
    maxRecords,
    state,
    writable,
    normalize,
    valid,
    planImport,
    daily,
    measurementDate,
    valueOf,
    sourceKey,
    removeProvider,
    sleepTimeline,
    coverage,
  };
})(globalThis);
