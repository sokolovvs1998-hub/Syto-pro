(function (root) {
  "use strict";
  const values = {
    p: /^(?:бел(?:ки|ок)|protein(?:s)?)/,
    f: /^(?:жир(?:ы)?|total fat|fat)/,
    c: /^(?:углевод(?:ы|ов)?|total carbohydrate|carbohydrate(?:s)?|carbs)/,
    fib: /^(?:пищевые волокна|клетчатк[аи]|dietary fib(?:er|re)|fib(?:er|re))/,
    sugar: /^(?:сахар(?:а|ов)?|total sugar(?:s)?|sugar(?:s)?)/,
    sodium: /^(?:натрий|sodium)/,
    salt: /^(?:соль|salt)/,
    saturated: /^(?:насыщенн\S*(?: жир\S*| жирн\S*)?|saturated fat)/,
    calcium: /^(?:кальций|calcium)/,
    iron: /^(?:железо|iron)/,
    magnesium: /^(?:магний|magnesium)/,
    potassium: /^(?:калий|potassium)/,
    vitC: /^(?:витамин [cс]|vitamin c)/,
    vitD: /^(?:витамин [dд]|vitamin d)/,
    vitB12: /^(?:витамин [bв]\s*12|vitamin b\s*12)/,
  };
  const measure =
    /(-?\d+(?:[.,]\d+)?)\s*(kcal|ккал|kj|кдж|мкг|mcg|[µμ]g|мг|mg|мл|ml|г|g)(?![a-zа-я])/gi;
  const unitAlias = {
    ккал: "kcal",
    кдж: "kj",
    мкг: "mcg",
    mg: "mg",
    мг: "mg",
    мл: "ml",
    г: "g",
    µg: "mcg",
    μg: "mcg",
  };
  const lower = (text) =>
    text
      .toLowerCase()
      .replaceAll("ё", "е")
      .replaceAll("₁", "1")
      .replaceAll("₂", "2");
  const round = (value) => Math.round(value * 1000) / 1000;
  const numeric = (text) => Number(text.replace(",", "."));
  const clean = (text) => text.replace(/^\s*[-–•*]+\s*/, "").trim();

  function amounts(line) {
    return [...line.matchAll(measure)].map(([, value, unit]) => [
      numeric(value),
      unitAlias[unit] || unit,
    ]);
  }

  function basisOf(text) {
    const hits = new Set();
    if (/(?:на |per )?100\s*(?:мл|ml)(?![а-яa-z])/.test(text)) hits.add("ml");
    if (/(?:на |per )?100\s*(?:г|g)(?![а-яa-z])/.test(text)) hits.add("g");
    if (/(?:на\s+порци[юя]|в порции|per serving)/.test(text))
      hits.add("serving");
    return hits.size === 1 ? [...hits][0] : null;
  }

  function convert(amount, from, to) {
    if (from === to) return amount;
    const units = { g: 1, mg: 0.001, mcg: 0.000001 };
    return Object.hasOwn(units, from) && Object.hasOwn(units, to)
      ? (amount * units[from]) / units[to]
      : null;
  }

  function parse(text, options = {}) {
    const original = String(text)
      .split(/\r?\n/)
      .map(clean)
      .filter(Boolean)
      .slice(0, 200);
    const lines = original.map(lower);
    const basis =
      options.basis ||
      basisOf(
        lines
          .filter(
            (line) => !/^(?:масса|объем|net |serving size|порция)/.test(line),
          )
          .join("\n"),
      );
    let pack = null,
      serving = null,
      name = "";
    const fields = {},
      unclear = new Set();
    function add(key, value) {
      if (value === null || !Number.isFinite(value) || value < 0) return;
      if (fields[key] !== undefined && fields[key] !== value) unclear.add(key);
      fields[key] = value;
    }
    function portion(line) {
      const amountsFound = amounts(line).filter(
        ([value, unit]) => value > 0 && ["g", "ml"].includes(unit),
      );
      return amountsFound.length === 1
        ? { amount: amountsFound[0][0], unit: amountsFound[0][1] }
        : null;
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^(?:размер порции|масса порции|порция|serving size)/.test(line)) {
        serving = portion(line);
        continue;
      }
      if (
        /^(?:масса(?: нетто| упаковки)?|объем|количество|net (?:weight|contents)|pack weight)/.test(
          line,
        )
      ) {
        pack = portion(line);
        continue;
      }
      const found = amounts(line);
      if (
        /^(?:энерг|калор|energy|calories)/.test(line) ||
        found.some(([, unit]) => unit === "kcal" || unit === "kj")
      ) {
        const kcal = found.filter(([, unit]) => unit === "kcal"),
          kj = found.filter(([, unit]) => unit === "kj");
        if (kcal.length > 1 || kj.length > 1) unclear.add("k");
        else if (kcal.length === 1) add("k", kcal[0][0]);
        else if (kj.length === 1) add("k", round(kj[0][0] / 4.184));
        else {
          const bare = line.match(
            /^(?:calories|калорийность)\s*[:–-]?\s*(\d+(?:[.,]\d+)?)\s*$/,
          );
          if (bare) add("k", numeric(bare[1]));
        }
        continue;
      }
      const key = Object.keys(values).find((key) => values[key].test(line));
      if (key) {
        const list = found.filter(([, unit]) =>
          ["g", "mg", "mcg"].includes(unit),
        );
        if (list.length !== 1) {
          if (list.length > 1) unclear.add(key);
          continue;
        }
        const target = [
          "sodium",
          "calcium",
          "iron",
          "magnesium",
          "potassium",
          "vitC",
          "salt",
        ].includes(key)
          ? "mg"
          : ["vitD", "vitB12"].includes(key)
            ? "mcg"
            : "g";
        const converted = convert(list[0][0], list[0][1], target);
        add(key, converted);
        continue;
      }
      if (
        !name &&
        i < 4 &&
        /[а-яa-z]{3}/i.test(original[i]) &&
        !/пищевая|nutrition|nutritional|состав|ingredients|per serving|на порцию/.test(
          line,
        )
      )
        name = original[i].slice(0, 120);
    }
    for (const key of unclear) delete fields[key];
    if (
      fields.sodium === undefined &&
      fields.salt !== undefined &&
      !unclear.has("sodium")
    )
      fields.sodium = fields.salt / 2.5;
    const unit = basis === "serving" ? serving?.unit : basis;
    const factor =
      basis === "serving" && serving ? 100 / serving.amount : unit ? 1 : null;
    const limits = {
      k: 1000,
      p: 100,
      f: 100,
      c: 100,
      fib: 100,
      sugar: 100,
      saturated: 100,
    };
    const normalized =
      factor === null
        ? {}
        : Object.fromEntries(
            Object.entries(fields)
              .map(([key, value]) => [
                key,
                key === "salt" ? value / 1000 : value,
              ])
              .filter(
                ([key, value]) => value * factor <= (limits[key] || 100000),
              )
              .map(([key, value]) => [key, round(value * factor)]),
          );
    return {
      name,
      basis,
      unit,
      serving,
      pack,
      raw: fields,
      fields: normalized,
      unclear: [...unclear],
    };
  }
  root.SytoLabel = { parse };
})(globalThis);
