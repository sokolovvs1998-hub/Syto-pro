(function (root) {
  "use strict";
  const C = root.SytoCatalog;
  const E = root.SytoEngine;
  const breakfast = new Set([
    "08121",
    "01256",
    "01287",
    "01015",
    "01016",
    "01129",
    "09003",
    "09040",
  ]);
  const pulses = new Set(["16057", "16070", "16050", "16427"]);

  function ideas({
    profile,
    catalog,
    actual,
    target,
    meal,
    closed,
    favoriteIds,
    recent,
    minutes,
    sleep,
  }) {
    if (
      closed ||
      profile.restricted ||
      profile.allergies?.trim() ||
      profile.prefs?.trim() ||
      !root.SytoPersonal.macros(profile) ||
      !actual ||
      actual.k == null ||
      !target.k
    )
      return [];
    const remaining = target.k - actual.k;
    if (remaining < 170) return [];
    const snack = meal === "Перекус";
    const morning = meal === "Завтрак";
    const balance = Math.min(remaining, snack ? 300 : morning ? 500 : 680);
    const proteinNeed = actual.p == null ? 0 : Math.max(0, target.p - actual.p);
    const carbsNeed = actual.c == null ? 0 : Math.max(0, target.c - actual.c);
    const fiberNeed =
      actual.fib == null ? 0 : Math.max(0, target.fib - actual.fib);
    const favorCarbs = minutes >= 45 || profile.goal === "endurance";
    const counts = C.frequent(recent);
    const food = catalog.filter(
      (x) =>
        x.portion >= 20 &&
        x.unit === "g" &&
        x.source === "USDA SR28" &&
        C.saferDiet(x, profile.preference) &&
        C.keys.every((k) => x[k] != null),
    );
    const anchors = food.filter((x) =>
      morning || snack
        ? breakfast.has(x.sourceId) || pulses.has(x.sourceId)
        : ["meat", "fish", "dairy"].includes(x.category23) ||
          pulses.has(x.sourceId),
    );
    const sides = food.filter((x) =>
      morning || snack
        ? ["fruit", "nuts"].includes(x.category23) || x.sourceId === "08121"
        : ["groats", "veg"].includes(x.category23),
    );
    const candidates = [];
    for (const anchor of anchors) {
      for (const side of sides) {
        if (anchor.id === side.id) continue;
        const normal =
          (anchor.k * anchor.portion + side.k * side.portion) / 100;
        if (normal <= 0) continue;
        const scale = Math.min(1.45, balance / normal);
        if (scale < 0.55) continue;
        const items = [anchor, side].map((product) => ({
          product: C.snapshot(product),
          grams: Math.max(5, Math.floor((product.portion * scale) / 5) * 5),
        }));
        const t = E.sum(items);
        if (t.k < 140 || t.k > remaining || (!snack && t.k < balance * 0.4))
          continue;
        const familiarity = [anchor, side].reduce(
          (score, food) =>
            score +
            (favoriteIds.includes(food.id) ? 5 : 0) +
            Math.min(4, counts.get(food.id) || 0),
          0,
        );
        const score =
          Math.min(proteinNeed, t.p) * 0.75 +
          Math.min(fiberNeed, t.fib) * 1.4 +
          Math.min(carbsNeed, t.c) * (favorCarbs ? 0.3 : 0.12) -
          Math.abs(balance - t.k) / 45 +
          familiarity;
        let reason = "Порции рассчитаны по оставшемуся ориентиру";
        if (favorCarbs && t.c >= 25)
          reason = "Гарнир или фрукт добавляет углеводы к дню с нагрузкой";
        else if (proteinNeed >= 15 && t.p >= 18)
          reason = "Вариант добавляет белок к записанному рациону";
        else if (fiberNeed >= 5 && t.fib >= 5)
          reason = "Вариант добавляет клетчатку к записанному рациону";
        else if (sleep != null && sleep < 6)
          reason = "Два простых продукта для быстрого приёма пищи";
        candidates.push({
          anchor: anchor.id,
          side: side.id,
          name: [anchor.name, side.name].join(" + "),
          items,
          t,
          score,
          reason,
        });
      }
    }
    const selected = [];
    for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
      if (
        selected.some(
          (item) =>
            item.anchor === candidate.anchor || item.side === candidate.side,
        )
      )
        continue;
      selected.push(candidate);
      if (selected.length === 3) break;
    }
    return selected;
  }

  root.SytoCoach = { ideas };
})(globalThis);
