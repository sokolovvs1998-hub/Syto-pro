const test = require("node:test");
const assert = require("node:assert/strict");
const { IDBFactory } = require("fake-indexeddb");
require("../preview/src/nutrition.js");
require("../preview/src/personalization.js");
require("../preview/src/storage.js");

const E = globalThis.SytoEngine;
const P = globalThis.SytoPersonal;
const St = globalThis.SytoStorage;
const profile = {
  ...E.emptyProfile(),
  sex: "m",
  age: 35,
  height: 184,
  weight: 115,
  pal: "light",
  goal: "lose",
  trainFreq: 3,
};

test("Mifflin, high mass protein and net training snapshots", () => {
  assert.equal(P.estimate(profile).bmr, 2130);
  assert.ok(P.macros(profile).p < profile.weight * 1.4);
  const energy = E.energy("hockey", 115, 60, 2);
  assert.ok(energy.net < energy.gross && energy.low < energy.high);
  assert.equal(E.validEnergy(energy), true);
  assert.equal(E.validEnergy({ ...energy, net: energy.net + 1 }), false);
});

test("all goals, low mass, restricted and age boundaries", () => {
  for (const goal of Object.keys(E.G)) {
    const expected = !["habits", "recovery", "free"].includes(goal);
    assert.equal(Boolean(P.macros({ ...profile, goal })), expected, goal);
  }
  for (const [age, height, weight, trainFreq, goal] of [
    [30, 162, 63, 0, "maintain"],
    [21, 177, 73, 2, "recomp"],
    [32, 180, 92, 5, "gain"],
    [35, 184, 115, 3, "endurance"],
    [73, 174, 79, 0, "maintain"],
  ])
    assert.ok(P.macros({ ...profile, age, height, weight, trainFreq, goal }));
  for (const p of [
    { age: 17 },
    { age: 79 },
    { weight: 52 },
    { restricted: true },
  ]) {
    assert.equal(P.macros({ ...profile, ...p }), null);
  }
});

test("adaptive suggestions require four complete weeks of comparable evidence", () => {
  const targets = P.macros(profile);
  const days = Array.from({ length: 28 }, () => ({
    complete: true,
    k: targets.k,
    kg: 115,
    goal: targets.k,
    minutes: 20,
  }));
  const context = { profile, days, targets };
  assert.ok(P.adaptation(context).targets.k < targets.k);
  assert.equal(P.adaptation({ ...context, days: days.slice(1) }), null);
  assert.equal(P.adaptation({ ...context, supplementsChanged: true }), null);
  assert.equal(
    P.adaptation({
      ...context,
      days: days.map((d, i) => ({ ...d, complete: i % 7 > 2 })),
    }),
    null,
  );
  assert.equal(
    P.adaptation({
      ...context,
      days: days.map((d, i) => ({ ...d, minutes: i > 21 ? 100 : 10 })),
    }),
    null,
  );
});

test("nutrition snapshots preserve missing measures", () => {
  const t = E.sum([
    { grams: 125, product: { k: 100, p: 20, f: null, c: 0, fib: null } },
  ]);
  assert.deepEqual(t, { k: 125, p: 25, f: null, c: 0, fib: null });
});

test("migration reads prior versions without modifying either key", () => {
  const map = new Map([
    [St.sources[0], '{"n":2}'],
    [St.sources[1], '{"n":1}'],
  ]);
  const storage = { getItem: (key) => map.get(key) ?? null };
  const valid = (x) => x?.n === 2;
  const migrate = (x) => ({ ...x, n: 2 });
  assert.deepEqual(St.legacySnapshot(storage, valid, migrate), { n: 2 });
  assert.equal(map.get(St.sources[1]), '{"n":1}');
  map.delete(St.sources[0]);
  assert.deepEqual(St.legacySnapshot(storage, valid, migrate), { n: 2 });
  map.set(St.sources[0], "{");
  assert.throws(() => St.legacySnapshot(storage, valid, migrate));
});

test("IndexedDB serializes concurrent writers and retains the prior import", async () => {
  const factory = new IDBFactory();
  const a = await St.open(factory),
    b = await St.open(factory);
  await St.initialize(a, () => ({ value: 0 }));
  const edits = await Promise.allSettled([
    St.put(a, 1, { value: 1 }),
    St.put(b, 1, { value: 2 }),
  ]);
  assert.deepEqual(edits.map((x) => x.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  assert.ok(
    edits.find((x) => x.status === "rejected").reason.name ===
      "RevisionConflict",
  );
  const current = await St.read(a);
  await St.put(b, 2, { value: 42 }, true);
  assert.deepEqual(await St.read(a, "previous"), current.data);
  assert.equal((await St.read(a)).data.value, 42);
  a.close();
  b.close();
});

test("backup checksum detects tampering and malformed legacy data", async () => {
  const valid = (x) => x?.name === "Дневник";
  const migrate = (x) => x;
  const copy = await St.encode({ name: "Дневник" });
  assert.deepEqual(await St.decode(copy, valid, migrate), { name: "Дневник" });
  await assert.rejects(
    St.decode(copy.replace("Дневник", "Подмена"), valid, migrate),
    /checksum/,
  );
  await assert.rejects(
    St.decode('{"person":{}}', valid, migrate),
    /Invalid backup/,
  );
});

for (const length of [1000, 10000, 50000]) {
  test(`save, reopen and back up ${length.toLocaleString("ru-RU")} records`, async () => {
    const factory = new IDBFactory();
    const db = await St.open(factory);
    const data = {
      food: Array.from({ length }, (_, i) => ({
        id: String(i),
        date: "2026-03-01",
        meal: "Обед",
        grams: 120,
        product: { name: "Рис", k: 130, p: 2.7, f: 0.3, c: 28.2, fib: null },
      })),
    };
    const initialized = await St.initialize(db, () => ({ food: [] }));
    await St.put(db, initialized.revision, data);
    db.close();
    const reopened = await St.open(factory);
    const restored = (await St.read(reopened)).data;
    assert.equal(restored.food.length, length);
    assert.deepEqual(restored.food.at(-1), data.food.at(-1));
    const backup = await St.encode(restored);
    assert.equal(
      (await St.decode(backup, (x) => x.food?.length === length)).food.length,
      length,
    );
    reopened.close();
  });
}

require("../preview/src/catalog-data.js");
require("../preview/src/catalog.js");
require("../preview/src/coach.js");
require("../preview/src/sport.js");
require("../preview/src/scan.js");

test("local coach chooses from sourced foods and suppresses unsafe suggestions", () => {
  const catalog = SytoCatalog.products;
  const target = P.macros(profile);
  const input = {
    profile,
    catalog,
    target,
    actual: { k: target.k - 570, p: 60, c: 130, fib: 8 },
    meal: "Обед",
    favoriteIds: [],
    recent: [],
    minutes: 65,
    sleep: 7,
  };
  const ideas = SytoCoach.ideas(input);
  assert.ok(ideas.length >= 2);
  assert.ok(
    ideas.every(
      (x) =>
        x.t.k <= 570 &&
        x.items.every((item) => item.product.source === "USDA SR28"),
    ),
  );
  assert.deepEqual(
    SytoCoach.ideas({ ...input, profile: { ...profile, allergies: "Орехи" } }),
    [],
  );
  assert.deepEqual(SytoCoach.ideas({ ...input, closed: true }), []);
  const vegan = SytoCoach.ideas({
    ...input,
    profile: { ...profile, preference: "vegan" },
  });
  assert.ok(
    vegan.length > 0 &&
      vegan.every((x) => x.items.every((i) => i.product.diet === "vegan")),
  );
});
test("hockey energy uses active minutes and retains the old calculation on a profile edit", () => {
  const input = {
    type: "hockey",
    kg: "115",
    minutes: "80",
    ice: "45",
    intensity: "1",
  };
  const result = SytoSport.snapshot(null, input, 35);
  assert.equal(result.minutes, 45);
  assert.equal(result.met, 9);
  const old = E.energy("hockey", 115, 45, 1, true);
  assert.equal(old.met, 8.5);
  assert.equal(E.validEnergy(old), true);
  assert.equal(SytoSport.snapshot({ energy: old }, input, 70), old);
  assert.equal(SytoSport.snapshot({ energy: result }, input, 70), result);
  assert.equal(SytoSport.snapshot(null, { ...input, ice: "90" }, 35), null);
  assert.equal(SytoSport.snapshot(null, input, 70), null);
});
test("barcode validation and unknown nutrient fields from an API product", async () => {
  assert.equal(SytoScan.validBarcode("3017620422003"), true);
  assert.equal(SytoScan.validBarcode("3017620422004"), false);
  const parsed = await SytoScan.lookup(
    "3017620422003",
    async (url, options) => {
      assert.match(url.href, /\/3017620422003\?/);
      assert.equal(options.credentials, "omit");
      return {
        ok: true,
        json: async () => ({
          status: 1,
          product: {
            product_name_ru: "Продукт",
            nutriments: { "energy-kcal_100g": 80, proteins_100g: 0 },
          },
        }),
      };
    },
  );
  assert.equal(parsed.k, 80);
  assert.equal(parsed.p, 0);
  assert.equal(parsed.fib, null);
  await assert.rejects(
    SytoScan.lookup("3017620422003", async () => ({ status: 404, ok: false })),
    /missing/,
  );
});

require("../preview/src/food-detail.js");
require("../preview/src/catalog-search.js");

test("verified catalogue IDs, nutrients and household measures", () => {
  const catalogue = SytoCatalog.products;
  const food = SytoFoodDetail;
  assert.equal(catalogue.length, 170);
  assert.equal(new Set(catalogue.map((x) => x.id)).size, catalogue.length);
  assert.ok(
    catalogue.every(
      (x) => food.validExtras(x.extras) && food.validMeasures(x.portions),
    ),
  );
  assert.equal(catalogue.filter((x) => x.portions.length).length, 96);
  assert.equal(
    catalogue.find((x) => x.id === "sr28-20009").extras.sugar,
    undefined,
  );
  const rice = catalogue.find((x) => x.id === "sr28-20445");
  assert.equal(food.baseAmount(rice, rice.portions[0].id, 0.5), 79);
  assert.equal(food.baseAmount(rice, "ml", 250), null);
  const label = {
    unit: "ml",
    portions: [
      { id: "pack", label: "Упаковка", factor: 330, origin: "Этикетка" },
    ],
  };
  assert.equal(food.baseAmount(label, "pack", 2), 660);
  assert.equal(food.baseAmount(label, "g", 300), null);
  assert.equal(food.baseAmount(label, "pack", 30), null);
});

test("nutrient coverage knows zero, partial totals and single-count supplements", () => {
  const milk = { unit: "ml", k: 40, extras: { sugar: 0, calcium: 110 } };
  const unknown = { k: null, extras: {} };
  const totals = SytoFoodDetail.coverage(
    [
      { product: milk, grams: 250 },
      { product: unknown, grams: 100 },
    ],
    [{ k: 20, extras: { calcium: 50 } }],
  );
  assert.deepEqual(totals.k, {
    total: 120,
    known: 2,
    count: 3,
    complete: false,
  });
  assert.deepEqual(totals.sugar, {
    total: 0,
    known: 1,
    count: 3,
    complete: false,
  });
  assert.equal(totals.calcium.total, 325);
  assert.equal(totals.iron.total, null);
  assert.equal(
    SytoFoodDetail.extraTotals([{ product: milk, grams: 250 }], 500).calcium,
    55,
  );
});

test("ranked Russian queries distinguish preparation and work over 10,000 products", (t) => {
  const products = SytoCatalog.products;
  const start = performance.now();
  const catalog = SytoSearch.index(
    [
      ...products,
      ...Array.from({ length: 10000 - products.length }, (_, i) => ({
        id: "fixture-" + i,
        name: "Тестовый рис упаковка " + i,
        category23: "groats",
      })),
    ],
    (x) => x.category23,
  );
  t.diagnostic(
    "cold catalog index: " + Math.round(performance.now() - start) + " ms",
  );
  const queries = [
    "рис длиннозёрный отварной",
    "рис длиннозёрный сухой",
    "греча",
    "сёмга",
    "геркулес",
    "чернослив",
    "таблетки отсутствуют",
    "творог",
    "курица запеч",
    "говядина",
  ];
  const durations = [];
  for (const _ of [0, 1, 2])
    for (const query of queries) {
      const from = performance.now();
      const results = SytoSearch.search(catalog, query);
      durations.push(performance.now() - from);
      if (query === queries[0]) assert.equal(results[0].id, "sr28-20445");
      if (query === queries[1]) assert.equal(results[0].id, "sr28-20444");
      if (query === "сёмга") assert.match(results[0].name, /Лосось/);
      if (query === "геркулес") assert.match(results[0].name, /Овсян/);
      if (query === "таблетки отсутствуют") assert.equal(results.length, 0);
    }
  durations.sort((a, b) => a - b);
  const p95 = durations[Math.ceil(durations.length * 0.95) - 1];
  t.diagnostic("warm search p95: " + p95.toFixed(1) + " ms");
  assert.ok(p95 < 100);
});

require("../preview/src/meal-plan.js");

test("meal plan shopping splits weight from volume and expands ingredient snapshots", () => {
  const product = { id: "rice", name: "Рис", unit: "g" };
  const drink = { id: "milk", name: "Молоко", unit: "ml" };
  const recipe = {
    cooked: 600,
    items: [
      { product, grams: 200 },
      { product: drink, grams: 250 },
    ],
  };
  const item = {
    product: { id: "porridge", name: "Каша", unit: "g" },
    grams: 150,
  };
  const ingredients = SytoMealPlan.ingredientSnapshot(item, recipe);
  assert.deepEqual(
    ingredients.map((x) => x.grams),
    [50, 62.5],
  );
  recipe.items[0].grams = 600;
  assert.equal(ingredients[0].grams, 50);
  const items = [
    { ...item, ingredients },
    { product, grams: 100 },
  ];
  const values = SytoMealPlan.shoppingList([{ items }]);
  assert.equal(values.find((x) => x.unit === "g").amount, 150);
  assert.equal(values.find((x) => x.unit === "ml").amount, 62.5);
  const date = "2026-03-01",
    meal = "Обед";
  const valid = (p) =>
    SytoMealPlan.validPlan(
      p,
      (x) => x === date,
      [meal],
      (x) => typeof x.name === "string",
    );
  const itemSlot = {
    id: SytoMealPlan.slotId(date, meal),
    date,
    meal,
    items,
    logged: false,
  };
  const plan = { version: 1, slots: [itemSlot], checked: [] };
  assert.equal(valid(undefined), true);
  assert.equal(valid(plan), true);
  assert.equal(valid({ ...plan, slots: [itemSlot, itemSlot] }), false);
  assert.equal(valid({ ...plan, slots: [{ ...itemSlot, items: [] }] }), false);
  assert.equal(
    valid({ ...plan, slots: [{ ...itemSlot, items: [], logged: true }] }),
    true,
  );
});

require("../preview/src/label-parser.js");
const { codes, labelFixture } = require("./fixtures/smart-scan.cjs");

test("20 GTIN controls verify check digits, legacy leading zeros and UPC-E expansion", () => {
  assert.equal(codes.length, 20);
  for (const { type, code, expected } of codes) {
    const format = type === "upce" ? "upc_e" : undefined;
    assert.equal(SytoScan.canonical(code, format), expected || code);
  }
  assert.equal(SytoScan.canonical("00000000"), null);
  assert.equal(SytoScan.canonical("036000291453"), null);
  assert.equal(SytoScan.equivalent("0036000291452", "036000291452"), true);
});
test("30 Russian and English label layouts parse without substituting missing values", () => {
  for (let i = 0; i < 30; i++) {
    const { label, expected, unit } = labelFixture(i);
    const parsed = SytoLabel.parse(label);
    assert.equal(parsed.unit, unit, i);
    assert.deepEqual(parsed.fields, expected, i);
    assert.equal(parsed.pack.amount, 250);
    assert.equal(parsed.fields.iron, undefined);
  }
  assert.deepEqual(
    SytoLabel.parse("Nutrition Facts\nPer 100 g / Per serving\nFat: 12 g   6 g")
      .fields,
    {},
  );
  assert.equal(SytoLabel.parse("На 100 г\nЭнергия 418,4 кДж").fields.k, 100);
  assert.equal(SytoLabel.parse("На 100 г\nНатрий 1000 мкг").fields.sodium, 1);
  assert.equal(
    SytoLabel.parse("На 100 г\nСоль 1 г\nНатрий 390 мг").fields.sodium,
    390,
  );
});
test("lookup shares in-flight work, validates offline and survives full cache storage", async () => {
  const values = new Map();
  let requests = 0;
  const cached = SytoScan.cachedLookup(
    { getItem: (key) => values.get(key), setItem: (k, v) => values.set(k, v) },
    async (code) => {
      requests++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { barcode: code, name: "fixture" };
    },
  );
  const a = await Promise.all([
    cached("036000291452"),
    cached("0036000291452"),
  ]);
  assert.equal(requests, 1);
  assert.deepEqual(a[0], a[1]);
  assert.equal((await cached("036000291452", null, false)).source, "cache");
  await assert.rejects(cached("3017620422003", null, false), /offline/);
  const full = SytoScan.cachedLookup(
    {
      getItem: () => null,
      setItem: () => {
        throw Error("quota");
      },
    },
    async () => ({ name: "fixture" }),
  );
  assert.equal((await full("3017620422003")).product.name, "fixture");
});
test("real expanded catalogue and capacity benchmarks at 10k, 50k and 100k", (t) => {
  const fs = require("node:fs"),
    zlib = require("node:zlib");
  const source = JSON.parse(
    zlib.gunzipSync(
      fs.readFileSync(require.resolve("../preview/catalog/sr28.json.gz")),
    ),
  );
  assert.equal(source.foods.length, 8620);
  assert.equal(new Set(source.foods.map((row) => row[0])).size, 8620);
  const allIds = new Set(source.foods.map(row => row[0]));
  for (const product of SytoCatalog.products) {
    assert.equal(allIds.has(product.sourceId), false, product.sourceId);
    allIds.add(product.sourceId);
  }
  assert.equal(allIds.size, 8790);
  for (const amount of [10000, 50000, 100000]) {
    const products = Array.from({ length: amount }, (_, i) => {
      const [code, name] = source.foods[i % source.foods.length];
      return {
        id: code + "-" + i,
        name,
        source: "USDA SR28",
        category23: "other",
      };
    });
    const from = performance.now();
    const index = SytoSearch.index(products, (x) => x.category23);
    const indexing = performance.now() - from;
    const queries = [
      "milk",
      "yogurt",
      "whole",
      "rice",
      "chicken",
      "whey",
      "cheese",
      "frozen",
    ];
    const timings = queries.map((q) => {
      const start = performance.now();
      assert.ok(SytoSearch.search(index, q).length > 0);
      return performance.now() - start;
    });
    t.diagnostic(
      `${amount}: индекс ${indexing.toFixed(1)} мс, самый долгий запрос ${Math.max(...timings).toFixed(1)} мс`,
    );
  }
});
