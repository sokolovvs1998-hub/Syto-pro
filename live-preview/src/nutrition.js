/* Independent calculation engine. Estimates for healthy adults, not prescriptions. */
(function (root) {
  "use strict";
  const G = {
    lose: ["Снижение веса", -0.12],
    cut: ["Сушка с сохранением мышц", -0.1],
    maintain: ["Поддержание", 0],
    gain: ["Набор массы", 0.08],
    recomp: ["Рекомпозиция", 0],
    endurance: ["Выносливость", 0],
    habits: ["Пищевые привычки", null],
    recovery: ["Восстановление", null],
    free: ["Свободный режим", null],
  };
  const PAL = {
    low: ["Преимущественно сидя", 1.25],
    light: ["Бытовая активность", 1.4],
    medium: ["Работа на ногах", 1.55],
    high: ["Физический труд", 1.7],
  };
  const A = {
    strength: ["Силовая тренировка", 3.5, 6],
    hockey: ["Хоккей на льду", 7, 10],
    walk: ["Ходьба", 3, 5],
    run: ["Бег", 7, 12],
    bike: ["Велосипед", 4, 8],
    swim: ["Плавание", 5, 9],
    football: ["Футбол", 6, 10],
    yoga: ["Йога / растяжка", 2, 3],
    basketball: ["Баскетбол", 5, 9.3],
    volleyball: ["Волейбол", 3, 6],
    tennis: ["Теннис", 4.5, 8],
    badminton: ["Бадминтон", 5.5, 9],
    boxing: ["Бокс", 5.8, 12.3],
    martial: ["Единоборства", 5.3, 10.3],
    elliptical: ["Эллиптический тренажёр", 5, 9],
    rowing: ["Гребной тренажёр", 5, 11],
    circuit: ["Круговая тренировка", 3.5, 7.5],
    bodyweight: ["Упражнения с весом тела", 3, 6.5],
    ski: ["Беговые лыжи", 6.8, 11.3],
    other: ["Другая активность", null, null],
  };
  const n = (x, a, b) =>
    typeof x === "number" && Number.isFinite(x) && x >= a && x <= b;
  function profileOK(p) {
    return (
      p &&
      ["m", "f"].includes(p.sex) &&
      n(p.age, 19, 78) &&
      n(p.height, 100, 250) &&
      n(p.weight, 25, 400) &&
      Object.hasOwn(G, p.goal) &&
      Object.hasOwn(PAL, p.pal)
    );
  }
  function metRange(type, legacy = false) {
    if (!Object.hasOwn(A, type)) return null;
    return type === "hockey" && !legacy ? [8, 10] : A[type].slice(1);
  }
  function energy(type, kg, minutes, intensity, legacy = false) {
    const range = metRange(type, legacy);
    if (
      !range ||
      range[0] === null ||
      !n(kg, 25, 400) ||
      !n(minutes, 1, 1440) ||
      !n(intensity, 0, 2)
    )
      return null;
    const [lo, hi] = range,
      met = lo + ((hi - lo) * intensity) / 2,
      f = (3.5 * kg * minutes) / 200;
    return {
      type,
      kg,
      minutes,
      met,
      net: Math.round((met - 1) * f),
      gross: Math.round(met * f),
      low: Math.round((lo - 1) * f),
      high: Math.round((hi - 1) * f),
      method:
        type === "hockey" && !legacy
          ? "hockey-compendium-2024"
          : "standard-met-approx-v1",
    };
  }
  // Adult Compendium 2024 anchors. Intermediate intensities interpolate between adjacent anchors.
  const athleteMethod = "adult-compendium-2024-v2";
  const athleteAnchors = {
    strength: [3.5, 5, 6],
    hockey: [8, 9, 10],
    run: [7.5, 9.3, 12],
    bike: [4.3, 7, 9],
    swim: [5.8, 8, 9.8],
    ski: [6.8, 8.5, 11.3],
  };
  function athleteEnergy(type, kg, minutes, intensity, match = false) {
    if (!Object.hasOwn(athleteAnchors, type))
      return energy(type, kg, minutes, intensity);
    if (!n(kg, 25, 400) || !n(minutes, 1, 1440) || !n(intensity, 0, 2))
      return null;
    const [lo, mid, hi] = athleteAnchors[type];
    const met =
      type === "hockey" && match
        ? hi
        : intensity <= 1
          ? lo + (mid - lo) * intensity
          : mid + (hi - mid) * (intensity - 1);
    const factor = (3.5 * kg * minutes) / 200;
    return {
      type,
      kg,
      minutes,
      met,
      net: Math.round((met - 1) * factor),
      gross: Math.round(met * factor),
      low: Math.round((lo - 1) * factor),
      high: Math.round((hi - 1) * factor),
      method: athleteMethod,
      intensity,
      match: type === "hockey" && match,
    };
  }
  function validEnergy(e) {
    if (!e) return e === null;
    if (e.method === athleteMethod) {
      if (
        !Object.hasOwn(athleteAnchors, e.type) ||
        typeof e.match !== "boolean"
      )
        return false;
      const snapshot = athleteEnergy(
        e.type,
        e.kg,
        e.minutes,
        e.intensity,
        e.match,
      );
      return (
        !!snapshot &&
        ["met", "net", "gross", "low", "high", "match"].every(
          (k) => snapshot[k] === e[k],
        )
      );
    }
    const legacy = e.method !== "hockey-compendium-2024";
    const range = metRange(e.type, legacy);
    if (!range) return false;
    const [lo, hi] = range;
    const r = energy(
      e.type,
      e.kg,
      e.minutes,
      (2 * (e.met - lo)) / (hi - lo),
      legacy,
    );
    return !!r && ["net", "gross", "low", "high"].every((k) => r[k] === e[k]);
  }
  function profileValid(p) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return false;
    return (
      (p.sex === null || ["m", "f"].includes(p.sex)) &&
      (p.age === null || n(p.age, 13, 100)) &&
      (p.height === null || n(p.height, 100, 250)) &&
      (p.weight === null || n(p.weight, 25, 400)) &&
      (p.goal === null || Object.hasOwn(G, p.goal)) &&
      (p.pal === null || Object.hasOwn(PAL, p.pal)) &&
      typeof p.restricted === "boolean" &&
      typeof p.sports === "string" &&
      p.sports.length <= 200 &&
      typeof p.prefs === "string" &&
      p.prefs.length <= 200 &&
      typeof p.allergies === "string" &&
      p.allergies.length <= 200 &&
      (p.trainFreq === null || n(p.trainFreq, 0, 14)) &&
      (p.targetWeight === null || n(p.targetWeight, 25, 400))
    );
  }
  const emptyProfile = () => ({
    sex: null,
    age: null,
    height: null,
    weight: null,
    goal: null,
    pal: null,
    restricted: false,
    sports: "",
    prefs: "",
    allergies: "",
    trainFreq: null,
    targetWeight: null,
  });
  function targetAt(history, date) {
    return (
      history
        .filter((x) => x.from <= date)
        .sort((a, b) => a.from.localeCompare(b.from))
        .at(-1)?.targets || null
    );
  }
  function sum(items, supps = []) {
    const t = { k: 0, p: 0, f: 0, c: 0, fib: 0 };
    for (const e of items)
      for (const k of Object.keys(t)) {
        const v = e.product[k];
        t[k] = v === null || t[k] === null ? null : t[k] + (v * e.grams) / 100;
      }
    for (const e of supps)
      for (const k of Object.keys(t)) {
        const v = e[k];
        t[k] = v === null || t[k] === null ? null : t[k] + v;
      }
    return t;
  }
  root.SytoEngine = {
    G,
    PAL,
    A,
    n,
    energy,
    validEnergy,
    athleteEnergy,
    profileOK,
    profileValid,
    emptyProfile,
    targetAt,
    sum,
  };
})(typeof window === "undefined" ? globalThis : window);
