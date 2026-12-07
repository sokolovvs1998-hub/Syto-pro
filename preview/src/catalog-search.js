(function (root) {
  "use strict";
  const C = root.SytoCatalog;
  const aliases = {
    греч: "гречка гречневая греча",
    геркулес: "овсяные хлопья овсянка",
    овсянка: "овсяные овсяная геркулес",
    семга: "семга лосось",
    курица: "курица куриная куриное куриный",
    тефтели: "фрикадельки тефтели",
    макар: "макароны паста спагетти",
    помидор: "помидор томат",
    картош: "картофель картошка",
    творог: "творог творожный",
    свар: "отварной отварная вареный готовый",
  };
  const cooked = /отвар|варен|готов|запеч|тушен|жарен/;
  const dry = /сух|сыр/;
  const variants = (token) => {
    const rule = Object.keys(aliases).find((key) => token.startsWith(key));
    return rule ? [...new Set([token, ...aliases[rule].split(" ")])] : [token];
  };

  function index(products, category) {
    const byId = new Map();
    const rows = [];
    for (const product of products) {
      if (byId.has(product.id)) continue;
      byId.set(product.id, product);
      const name = C.normalize(product.name);
      rows.push({
        product,
        name,
        extra: C.normalize(product.syn),
        tokens: name.split(" "),
        category: category(product),
      });
    }
    return { byId, rows };
  }

  function search(catalog, input, options = {}) {
    const q = C.normalize(input).slice(0, 120);
    const tokens = q ? q.split(" ") : [];
    const expanded = tokens.map(variants);
    const favorite = options.favorite || new Set();
    const recent = options.recent || new Map();
    const frequency = options.frequency || new Map();
    const hits = [];
    for (const row of catalog.rows) {
      const { product, name, extra, category } = row;
      if (
        options.exclude === product.id ||
        (options.category &&
          options.category !== "all" &&
          options.category !== category)
      )
        continue;
      const fav = favorite.has(product.id);
      const last = recent.get(product.id) ?? recent.get(name) ?? 0;
      const used = frequency.get(product.id) ?? frequency.get(name) ?? 0;
      if (
        (options.mode === "fav" && !fav) ||
        (options.mode === "recent" && !last) ||
        (options.mode === "frequent" && !used)
      )
        continue;
      let score = 0,
        matched = true;
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i],
          words = expanded[i];
        if (row.tokens.includes(token)) score += 28;
        else if (row.tokens.some((word) => word.startsWith(token))) score += 19;
        else if (name.includes(token)) score += 12;
        else if (
          words.some((word) => name.includes(word) || extra.includes(word))
        )
          score += 7;
        else {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
      if (q) {
        if (name === q) score += 160;
        else if (name.startsWith(q)) score += 50;
        if (cooked.test(q) && dry.test(name) && !cooked.test(name)) score -= 65;
        if (dry.test(q) && cooked.test(name) && !dry.test(name)) score -= 65;
      }
      score +=
        (product.source === "USDA SR28"
          ? 12
          : product.source === "Справочник 0.2.3"
            ? 0
            : 10) +
        (fav ? 8 : 0) +
        Math.min(7, used) +
        (last ? 3 : 0);
      if (!q || options.mode === "recent") score += Math.min(30, last / 2);
      if (options.mode === "frequent") score += Math.min(500, used) * 2;
      hits.push({ row, score });
    }
    const seen = new Set();
    const result = [];
    hits.sort(
      (a, b) =>
        (!q && options.mode==="recent" ? (recent.get(b.row.product.id)??recent.get(b.row.name)??0)-(recent.get(a.row.product.id)??recent.get(a.row.name)??0) : 0) ||
        b.score - a.score ||
        a.row.name.localeCompare(b.row.name, "ru") ||
        a.row.product.id.localeCompare(b.row.product.id),
    );
    const verifiedNames = new Set(
      hits
        .filter(({ row }) => row.product.source === "USDA SR28")
        .map(({ row }) => row.name),
    );
    for (const { row } of hits) {
      if (
        row.product.source === "Справочник 0.2.3" &&
        !favorite.has(row.product.id) &&
        verifiedNames.has(row.name)
      )
        continue;
      if (seen.has(row.product.id)) continue;
      seen.add(row.product.id);
      result.push(row.product);
      if (result.length === (options.limit || 40)) break;
    }
    return result;
  }

  // Editing or importing an old entry must not make it the latest meal.
  // Sort a bounded copy by calendar date, with stable array order for ties.
  function recentEntries(entries, asOf, limit=100){
    const rows=entries.map((entry,i)=>({entry,i})).filter(({entry})=>entry.date<=asOf);
    rows.sort((a,b)=>a.entry.date.localeCompare(b.entry.date)||a.i-b.i);
    const recent=new Map();
    rows.slice(-limit).forEach(({entry:{product}},i)=>recent.set(product.id||C.normalize(product.name),i+1));
    return recent;
  }
  root.SytoSearch = { index, search, recentEntries };
})(globalThis);
