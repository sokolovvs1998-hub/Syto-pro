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
    sleep: ["asleep"],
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
      !(methods[raw.type] || ["sample"]).includes(raw.method) ||
      (raw.updatedAt != null && !time(raw.updatedAt)) ||
      (raw.offsetEnd != null && !offset(raw.offsetEnd)) ||
      (raw.activity != null && !text(raw.activity, 100)) ||
      (raw.zone != null && !text(raw.zone, 100))
    )
      return null;
    return {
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
        if (payloadKeys.every((k) => old[k] === next[k])) continue;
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
      if (!old) counts.added++;
      else if (
        (old.updatedAt !== null &&
          (next.updatedAt === null || old.updatedAt > next.updatedAt)) ||
        payloadKeys.every((k) => old[k] === next[k])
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
  function daily(data, type) {
    if (!Object.hasOwn(metrics, type)) throw Error("invalid-type");
    const groups = new Map(),
      typesources = new Map(),
      reducer = metrics[type][2];
    let crossDay = 0;
    for (const row of data.records) {
      if (row.type !== type) continue;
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
        continue;
      }
      const samples = bySource
        .get(selected)
        .sort(
          (a, b) =>
            a.start - b.start || a.end - b.end || a.id.localeCompare(b.id),
        );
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
    };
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
  };
})(globalThis);
