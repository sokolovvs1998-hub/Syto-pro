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

  function oneEdit(a, b) {
    if (a.length < 4 || a.length > 32 || Math.abs(a.length - b.length) > 1 || a === b) return false;
    let i = 0;
    while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
    if (a.length === b.length) {
      return a.slice(i + 1) === b.slice(i + 1)
        || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    }
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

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
        brand: C.normalize(product.brand || ""),
        extra: C.normalize((product.syn || "")+" "+(product.brand || "")),
        tokens: name.split(" "),
        fuzzyTokens: [...new Set((name + " " + C.normalize(product.syn)).split(" "))],
        category: category(product),
      });
    }
    return { byId, rows };
  }

  // Immutable catalog packs are indexed once; user foods retain first-source priority.
  // A layered view avoids copying or re-normalizing tens of thousands of records.
  function combine(primary, reference) {
    const byId = {
      get(id) { return primary.byId.has(id) ? primary.byId.get(id) : reference.byId.get(id); },
      has(id) { return primary.byId.has(id) || reference.byId.has(id); },
    };
    const rows = {
      *[Symbol.iterator]() {
        yield* primary.rows;
        for (const row of reference.rows) {
          if (!primary.byId.has(row.product.id)) yield row;
        }
      },
    };
    return { byId, rows };
  }

  function catalogCache(category) {
    let references, referenceIndex, customKey, customIndex, combined;
    return (custom, ...packs) => {
      const changed = !references || packs.length !== references.length ||
        packs.some((pack, i) => pack !== references[i]);
      const key = JSON.stringify(custom);
      const customChanged = !customIndex || key !== customKey;
      if (changed) {
        referenceIndex = index(packs.flat(), category);
        references = packs;
      }
      if (customChanged) {
        customIndex = index(custom, category);
        customKey = key;
      }
      if (changed || customChanged) combined = combine(customIndex, referenceIndex);
      return combined;
    };
  }

  function ranked(catalog, input, options, allowTypo = false) {
    const q = C.normalize(input).slice(0, 120);
    const codeMatch=/^(?:sr28 )?(\d{5})$/.exec(q);
    const fnddsMatch=/^(?:fndds )?(\d{8})$/.exec(q);
    const barcode=/^\d{8,14}$/.test(q)?root.SytoScan?.canonical(q):null;
    const tokens = q ? q.split(" ") : [];
    const expanded = tokens.map(variants);
    const favorite = options.favorite || new Set();
    const recent = options.recent || new Map();
    const frequency = options.frequency || new Map();
    const hits = [];
    for (const row of catalog.rows) {
      const { product, name, extra, category, brand } = row;
      if (
        options.exclude === product.id ||
        (options.category &&
          options.category !== "all" &&
          options.category !== category)
      )
        continue;
      const sourceFilter=options.sourceFilter||"all";
      const foreignBrand=/^USDA Branded/.test(product.source||"");
      if(sourceFilter==="international"&&!foreignBrand)continue;
      if(["local-default","branded"].includes(sourceFilter)&&foreignBrand&&!(sourceFilter==="local-default"&&barcode&&root.SytoScan.equivalent(product.barcode,barcode)))continue;
      if(sourceFilter==="regional"&&!["Open Food Facts · ODbL","Российская карточка товара"].includes(product.source))continue;
      if(sourceFilter==="branded"&&!product.brand)continue;
      if(sourceFilter==="reference"&&(product.brand||product.barcode))continue;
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
        matched = true,
        typoUsed = false;
      const exactBarcode=barcode&&root.SytoScan.equivalent(product.barcode,barcode);
      const exactReference=(codeMatch&&product.sourceId===codeMatch[1]&&product.id==="sr28-"+codeMatch[1])||(fnddsMatch&&product.sourceId===fnddsMatch[1]&&product.id==="fndds-"+fnddsMatch[1]);
      // A valid GTIN is an identity, not a substring of a name or alias.
      // Eight-digit FNDDS identifiers may overlap EAN-8; keep an explicit
      // reference match, but never show loosely matching numeric text.
      if(barcode&&!exactBarcode&&!exactReference)continue;
      if(exactBarcode||exactReference)score+=300;
      else for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i],
          words = expanded[i];
        if (row.tokens.includes(token)) score += 28;
        else if (row.tokens.some((word) => word.startsWith(token))) score += 19;
        else if (name.includes(token)) score += 12;
        else if (brand && brand.split(" ").some(word=>word===token||word.startsWith(token))) score += 24;
        else if (
          words.some((word) => name.includes(word) || extra.includes(word))
        )
          score += 7;
        else if (allowTypo && !typoUsed && /^[a-zа-я]+$/i.test(token) &&
          row.fuzzyTokens.some((candidate) => oneEdit(token, candidate))) {
          typoUsed = true;
          score -= 18;
        } else {
          matched = false;
          break;
        }
      }
      if (!matched || (allowTypo && !typoUsed)) continue;
      if (!q && options.mode==="all" && !used && !last && !fav && /^USDA Branded/.test(product.source||"")) score-=30;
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
      // Favor known regional sales markets for similarly matching text, never override exact GTIN.
      if(q&&!barcode&&["Open Food Facts · ODbL","Российская карточка товара"].includes(product.source))score+=product.market?.includes("en:russia")?40:product.market?.length?32:20;
      if(q&&!barcode&&/[а-я]/i.test(q)&&/^USDA Branded/.test(product.source||""))score-=35;
      if (!q || options.mode === "recent") score += Math.min(30, last / 2);
      if (options.mode === "frequent") score += Math.min(500, used) * 2;
      hits.push({ row, score });
    }
    const seen = new Set(), seenIdentity=new Set();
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
      const p=row.product;
      // Keep distinct brands, formulations and preparation states. Only suppress demonstrably identical references.
      const gtin=p.barcode&&root.SytoScan?.canonical(p.barcode);
      const identity=gtin?`gtin:${gtin.padStart(14,"0")}:${p.k}:${p.p}:${p.f}:${p.c}:${p.unit||"g"}`:!p.brand&&!favorite.has(p.id)&&!["Мой продукт","Мой рецепт","Этикетка"].includes(p.source)?JSON.stringify([row.name,p.unit||"g",p.k,p.p,p.f,p.c,p.fib]):null;
      if(identity&&seenIdentity.has(identity))continue;
      if(identity)seenIdentity.add(identity);
      result.push(row.product);
      if (result.length === (options.limit || 40)) break;
    }
    return result;
  }

  function searchDetailed(catalog, input, options = {}) {
    const exact = ranked(catalog, input, options);
    if (exact.length || !/[a-zа-я]{4}/i.test(C.normalize(input)))
      return { items: exact, approximate: false };
    const nearby = ranked(catalog, input, options, true);
    return { items: nearby, approximate: nearby.length > 0 };
  }

  function search(catalog, input, options) {
    return searchDetailed(catalog, input, options).items;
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
  root.SytoSearch = { index, combine, catalogCache, search, searchDetailed, recentEntries };
})(globalThis);
