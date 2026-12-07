(function (root) {
  "use strict";
  const fields = {
    caffeine: ["Кофеин", "мг", 2000],
    sugar: ["Сахара", "г", 100],
    salt: ["Соль", "г", 100],
    sodium: ["Натрий", "мг", 100000],
    saturated: ["Насыщенные жиры", "г", 100],
    calcium: ["Кальций", "мг", 100000],
    iron: ["Железо", "мг", 100000],
    magnesium: ["Магний", "мг", 100000],
    potassium: ["Калий", "мг", 100000],
    vitC: ["Витамин C", "мг", 100000],
    vitD: ["Витамин D", "мкг", 100000],
    vitB12: ["Витамин B₁₂", "мкг", 100000],
  };
  const labels = {
    g: "г",
    ml: "мл",
    serving: "Порция",
    piece: "Штука",
    pack: "Упаковка",
    tbsp: "Ст. ложка",
    tsp: "Ч. ложка",
    cup: "Стакан",
  };
  const baseUnit = (product) => (product.unit === "ml" ? "ml" : "g");
  const round = (value, factor = 1000) => Math.round(value * factor) / factor;

  function units(product) {
    const base = baseUnit(product);
    return [
      { id: base, label: labels[base], factor: 1 },
      ...(product.portions || []),
    ];
  }

  function baseAmount(product, unit, value) {
    const measure = units(product).find((item) => item.id === unit);
    if (!measure || !Number.isFinite(value) || value <= 0) return null;
    const total = round(measure.factor * value);
    return total >= 1 && total <= 5000 ? total : null;
  }

  function validExtras(value, multiplier = 1) {
    if (value === undefined) return true;
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.entries(value).every(
        ([key, amount]) =>
          Object.hasOwn(fields, key) &&
          (amount === null ||
            (Number.isFinite(amount) &&
              amount >= 0 &&
              amount <= fields[key][2] * multiplier)),
      )
    );
  }

  function validMeasures(portions) {
    if (portions === undefined) return true;
    return (
      Array.isArray(portions) &&
      portions.length <= 8 &&
      portions.every(
        (x) =>
          x &&
          typeof x.id === "string" &&
          /^[\w-]{1,30}$/.test(x.id) &&
          x.id !== "g" &&
          x.id !== "ml" &&
          typeof x.label === "string" &&
          x.label.trim().length > 0 &&
          x.label.length <= 70 &&
          Number.isFinite(x.factor) &&
          x.factor >= 1 &&
          x.factor <= 5000 &&
          typeof x.origin === "string" &&
          x.origin.length <= 40,
      ) &&
      new Set(portions.map((x) => x.id)).size === portions.length
    );
  }

  function validQuantity(item) {
    if (item.quantity === undefined) return true;
    const quantity = item.quantity;
    return (
      !!quantity &&
      baseAmount(item.product, quantity.unit, quantity.value) === item.grams
    );
  }

  function coverage(items, supplements = []) {
    const keys = ["k", "p", "f", "c", "fib", ...Object.keys(fields)];
    const count = items.length + supplements.length;
    return Object.fromEntries(
      keys.map((key) => {
        let known = 0;
        let total = 0;
        const add = (value, factor) => {
          if (!Number.isFinite(value)) return;
          known++;
          total += value * factor;
        };
        for (const { product, grams } of items)
          add(product[key] ?? product.extras?.[key], grams / 100);
        for (const entry of supplements)
          add(entry[key] ?? entry.extras?.[key], 1);
        return [
          key,
          {
            total: known ? total : null,
            known,
            count,
            complete: count > 0 && known === count,
          },
        ];
      }),
    );
  }

  function extraTotals(items, cooked) {
    const estimates = coverage(items);
    return Object.fromEntries(
      Object.keys(fields)
        .filter((key) => estimates[key].complete)
        .map((key) => [key, round((estimates[key].total * 100) / cooked)]),
    );
  }

  root.SytoFoodDetail = {
    fields,
    labels,
    baseUnit,
    units,
    baseAmount,
    validExtras,
    validMeasures,
    validQuantity,
    coverage,
    extraTotals,
  };
})(globalThis);
