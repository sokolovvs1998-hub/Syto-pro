(function (root) {
  "use strict";
  const C = root.SytoCatalog;
  const aliases = {
    греч: "гречка гречневая греча",
    геркулес: "овсяные хлопья овсянка",
    овсянка: "овсяные овсяная геркулес",
    семга: "семга лосось",
    курица: "курица куриная куриное куриный",
    тефтели: "тефтел",
    макар: "макароны паста спагетти",
    помидор: "помидор томат",
    картош: "картофель картошка",
    творог: "творог творожный",
    свар: "отварной отварная вареный вареная",
    варен: "отвар варен",
    отвар: "отвар варен",
    картох: "картофель картошка",
    сгущенк: "сгущенк сгущенн",
    сгущенн: "сгущенк сгущенн",
    свекл: "свекла свекольн",
    буряк: "свекла свекольн",
    синеньк: "баклажан",
    баклажан: "баклажан синеньк",
    пшенка: "пшено пшенная",
    перловка: "перловая перловка",
    ячка: "ячневая ячка",
    ряженка: "ряженк",
    кефирчик: "кефир",
    курин: "курица курин",
    лосос: "лосось семга",
    томат: "томат помидор",
  };
  const cooked = /отвар|варен|готов|запеч|тушен|жарен/;
  const dry = /(?:^| )(?:сух[а-я]*|сыр(?:ой|ая|ое|ые|ого|ую|ом)|неприготов[а-я]*)(?: |$)/u;
  const nameOrder=new Intl.Collator("ru");
  const aliasKeys=Object.keys(aliases).sort((a,b)=>b.length-a.length);
  const variants = (token) => {
    const rule = aliasKeys.find((key) => token.startsWith(key));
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

  // Explicit label percentages are not interchangeable: 2,5% != 5% != 15%.
  const percentages=value=>[...String(value??"").matchAll(/(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{1,3})?)\s*%/g)].map(m=>Number(m[1].replace(",",".")));
  function index(products, category) {
    const byId = new Map();
    const rows = [];
    for (const product of products) {
      if (byId.has(product.id)) continue;
      byId.set(product.id, product);
      const name = C.normalize(product.name);
      const extra=C.normalize([product.syn,product.brand].filter(Boolean).join(" "));
      rows.push({
        product,
        name,
        percentages:percentages(product.name),
        extra,
        tokens: name.split(" "),
        fuzzyTokens: [...new Set((name + " " + extra).split(" "))],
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

  // Each immutable pack owns its index. Publishing another pack must not
  // normalize every existing product again or allocate a flattened product array.
  function layeredIndex(layers){
    const byId={
      get(id){for(const layer of layers)if(layer.byId.has(id))return layer.byId.get(id);},
      has(id){return layers.some(layer=>layer.byId.has(id));}
    };
    const rows={
      *[Symbol.iterator](){
        for(let i=0;i<layers.length;i++){
          for(const row of layers[i].rows){
            let shadowed=false;
            for(let j=0;j<i;j++)if(layers[j].byId.has(row.product.id)){shadowed=true;break;}
            if(!shadowed)yield row;
          }
        }
      }
    };
    return {byId,rows};
  }
  function catalogCache(category) {
    let references,referenceIndex,customKey,customIndex,combined;
    const indexedPacks=new WeakMap();
    return (custom,...packs)=>{
      const changed=!references||packs.length!==references.length||packs.some((pack,i)=>pack!==references[i]);
      const key=JSON.stringify(custom);
      const customChanged=!customIndex||key!==customKey;
      if(changed){
        const layers=packs.map(pack=>{
          if(!indexedPacks.has(pack))indexedPacks.set(pack,index(pack,category));
          return indexedPacks.get(pack);
        });
        referenceIndex=layeredIndex(layers);
        references=packs;
      }
      if(customChanged){
        customIndex=index(custom,category);
        customKey=key;
      }
      if(changed||customChanged)combined=combine(customIndex,referenceIndex);
      return combined;
    };
  }

  // Normalization omits unsupported alphabets; that must never turn a mixed-script imported label into a false exact Russian match.
  function foreignLetters(value){
    return (String(value||"").match(/\p{L}/gu)||[]).some(letter=>!/[\p{Script=Cyrillic}\p{Script=Latin}]/u.test(letter));
  }
  function ranked(catalog, input, options, allowTypo = false) {
    const q = C.normalize(input).slice(0, 120);
    const codeMatch=/^(?:sr28 )?(\d{5})$/.exec(q);
    const fnddsMatch=/^(?:fndds )?(\d{8})$/.exec(q);
    const barcode=/^\d{8,14}$/.test(q)?root.SytoScan?.canonical(q):null;
    const explicitPercentages=percentages(input);
    const textQuery=explicitPercentages.length?C.normalize(String(input).replace(/\d{1,3}(?:[.,]\d{1,3})?\s*%/g," ")).slice(0,120):q;
    const russianLabelSearch=options.regionalPriority&&/[а-яё]/i.test(String(input))&&!foreignLetters(input)&&!barcode&&!codeMatch&&!fnddsMatch;
    const tokens = textQuery ? textQuery.split(" ") : [];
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
      if(explicitPercentages.length&&!explicitPercentages.every(v=>row.percentages.includes(v)))continue;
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
      if(barcode&&!root.SytoScan.equivalent(product.barcode,barcode))continue;
      if((barcode&&root.SytoScan.equivalent(product.barcode,barcode))||(codeMatch&&product.sourceId===codeMatch[1]&&product.id==="sr28-"+codeMatch[1])||(fnddsMatch&&product.sourceId===fnddsMatch[1]&&product.id==="fndds-"+fnddsMatch[1]))score+=300;
      else for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i],
          words = expanded[i];
        if (row.tokens.includes(token)) score += 28;
        else if (row.tokens.some((word) => word.startsWith(token))) score += 19;
        else if (name.includes(token)) score += 12;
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
      const mixedLabel=russianLabelSearch&&foreignLetters(product.name);
      if (q) {
        if (name === q&&!mixedLabel) score += 160;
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
      // Keep imported names reachable, but do not rank a lossy normalized title as a Russian exact match.
      if(mixedLabel&&!fav&&!used&&options.mode!=="recent"&&options.mode!=="frequent")score-=70;
      // Favor known regional sales markets for similarly matching text, never override exact GTIN.
      if(q&&!barcode&&product.source==="Open Food Facts · ODbL"&&Array.isArray(product.market)&&product.market.length)score+=product.market.includes("en:russia")?16:12;
      // Text search prioritizes local labels and general ingredients over US retail labels.
      // Exact barcodes and explicit brand/name queries remain searchable.
      if(q&&!barcode&&product.source==="USDA Branded · этикетка"&&options.regionalPriority)score-=24;
      if (!q || options.mode === "recent") score += Math.min(30, last / 2);
      if (options.mode === "frequent") score += Math.min(500, used) * 2;
      hits.push({ row, score });
    }
    const compare=(a,b)=>
      (!q && options.mode==="recent" ? (recent.get(b.row.product.id)??recent.get(b.row.name)??0)-(recent.get(a.row.product.id)??recent.get(a.row.name)??0) : 0) ||
      b.score-a.score || nameOrder.compare(a.row.name,b.row.name) || a.row.product.id.localeCompare(b.row.product.id);
    const verifiedNames=new Set(hits.filter(({row})=>row.product.source==="USDA SR28").map(({row})=>row.name));
    const eligible=hits.filter(({row})=>!(row.product.source==="Справочник 0.2.3"&&!favorite.has(row.product.id)&&verifiedNames.has(row.name)));
    const limit=options.limit||40;
    // Indexed catalogs contain unique IDs. Preserve the original fallback for
    // nonstandard limits and duplicate IDs in manually constructed catalogs.
    const ids=new Set();
    const unique=eligible.every(({row})=>{const id=row.product.id;if(ids.has(id))return false;ids.add(id);return true;});
    let ordered;
    if(unique&&Number.isSafeInteger(limit)&&limit>0&&limit<eligible.length/2){
      ordered=[];
      for(const hit of eligible){
        if(ordered.length===limit&&compare(hit,ordered[limit-1])>=0)continue;
        let lo=0,hi=ordered.length;
        while(lo<hi){const mid=(lo+hi)>>>1;if(compare(hit,ordered[mid])<0)hi=mid;else lo=mid+1;}
        ordered.splice(lo,0,hit);
        if(ordered.length>limit)ordered.pop();
      }
    }else ordered=eligible.sort(compare);
    const seen=new Set(),result=[];
    for(const {row} of ordered){
      if(seen.has(row.product.id))continue;
      seen.add(row.product.id);result.push(row.product);
      if(result.length===limit)break;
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
    // Keep the most recent N rows in a bounded min-heap. Array position
    // resolves same-day ties exactly as the original stable date sort.
    const compare=(a,b)=>a.entry.date.localeCompare(b.entry.date)||a.i-b.i;
    const heap=[];
    if(!Number.isSafeInteger(limit)||limit<=0){
      const rows=entries.map((entry,i)=>({entry,i})).filter(({entry})=>entry.date<=asOf).sort(compare);
      const recent=new Map();
      rows.slice(-limit).forEach(({entry:{product}},i)=>recent.set(product.id||C.normalize(product.name),i+1));
      return recent;
    }
    for(let i=0;i<entries.length;i++){
      const entry=entries[i];
      if(entry.date>asOf)continue;
      const row={entry,i};
      if(heap.length<limit){
        heap.push(row);
        let j=heap.length-1;
        while(j>0){
          const parent=(j-1)>>>1;
          if(compare(heap[parent],heap[j])<=0)break;
          [heap[parent],heap[j]]=[heap[j],heap[parent]];j=parent;
        }
      }else if(compare(row,heap[0])>0){
        heap[0]=row;
        let j=0;
        while(2*j+1<heap.length){
          let child=2*j+1;
          if(child+1<heap.length&&compare(heap[child+1],heap[child])<0)child++;
          if(compare(heap[j],heap[child])<=0)break;
          [heap[j],heap[child]]=[heap[child],heap[j]];j=child;
        }
      }
    }
    const recent=new Map();
    heap.sort(compare).forEach(({entry:{product}},i)=>recent.set(product.id||C.normalize(product.name),i+1));
    return recent;
  }
  // Coalesce expensive asynchronous catalog work, not the immediate local results.
  // Superseded queued work settles without running; in-flight work cannot publish stale results.
  function latestRequest({schedule=setTimeout,cancel=clearTimeout}={}){
    let generation=0,pending=null;
    return (task,delay=100)=>{
      const token=++generation;
      if(pending){cancel(pending.timer);pending.resolve(null);pending=null;}
      return new Promise((resolve,reject)=>{
        const start=()=>{
          pending=null;
          const current=()=>token===generation;
          if(!current()){resolve(null);return;}
          Promise.resolve().then(()=>current()?task(current):null).then(
            value=>resolve(current()?value:null),
            error=>current()?reject(error):resolve(null)
          );
        };
        if(delay<=0)start();
        else pending={timer:schedule(start,delay),resolve};
      });
    };
  }
  root.SytoSearch = { variants, index, combine, catalogCache, search, searchDetailed, recentEntries, latestRequest };
})(globalThis);
