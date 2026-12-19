const test = require("node:test");
const assert = require("node:assert/strict");
require("../preview/src/health-data.js");
const H = globalThis.SytoHealthData;
const now = Date.parse("2026-12-07T18:00:00Z");
const base = Date.parse("2026-12-05T22:00:00Z");
const raw = (key = "one", extras = {}) => ({
  type: "steps",
  sourceId: key,
  origin: "device",
  start: base,
  end: base + 3600000,
  offset: 180,
  value: 500,
  method: "sample",
  ...extras,
});
const range = { from: base - 86400000, to: now, types: ["steps"] };
const merge = (data, rows, provider = "apple") =>
  H.planImport(data, provider, rows, range, now);

test("idempotent import, revisions, corrections and invalid batches", () => {
  const h = H.state({});
  const initial = merge(h, [
    raw("one", { updatedAt: base }),
    raw("one", { updatedAt: base }),
  ]);
  assert.equal(initial.counts.added, 1);
  h.records = initial.records;
  assert.equal(merge(h, [raw("one", { updatedAt: base })]).counts.unchanged, 1);
  h.records[0].correction = { value: 550, at: now };
  const next = merge(h, [raw("one", { value: 600, updatedAt: base + 1000 })]);
  assert.equal(next.counts.retainedCorrections, 1);
  assert.equal(next.records[0].value, 600);
  assert.equal(H.valueOf(next.records[0]), 550);
  assert.equal(H.valid({ ...h, records: next.records }), true);
  assert.equal(
    merge({ ...h, records: next.records }, [raw("one", { updatedAt: base })])
      .counts.unchanged,
    1,
  );
  assert.throws(
    () => merge(h, [raw("duplicate"), raw("duplicate", { value: 501 })]),
    /invalid-import/,
  );
  assert.equal(merge(h, [raw("bad", { value: -1 })]).counts.rejected, 1);
  assert.equal(h.records[0].value, 500);
});
test("daily views isolate sources, ignore overlaps, and use recorded offset", () => {
  const h = H.state({});
  h.records = merge(h, [raw()]).records;
  assert.equal(H.measurementDate(h.records[0]), "2026-12-06");
  h.records = merge(h, [raw()], "android").records;
  assert.equal(H.daily(h, "steps").observations.size, 0);
  assert.equal(H.daily(h, "steps").unresolved, 1);
  h.choices.steps = H.sourceKey(h.records[0]);
  assert.equal(H.daily(h, "steps").observations.get("2026-12-06"), 500);
  h.records = merge(h, [raw("overlap", { start: base + 1000 })]).records;
  assert.equal(H.daily(h, "steps").overlapping, 1);
  const midnight = merge(H.state({}), [raw("late", { offset: 90 })]).records;
  assert.equal(H.daily({ ...h, records: midnight }, "steps").crossDay, 1);
  const data = { healthData: h };
  H.removeProvider(data, "apple");
  assert.equal(h.records.length, 1);
  assert.equal(h.choices.steps, undefined);
});
test("50,000 and 100,000 records validate, repeat and remain representable in backups", () => {
  const h = H.state({});
  const records = Array.from({ length: 100000 }, (_, i) =>
    raw(String(i), {
      start: base + i * 1000,
      end: base + i * 1000 + 1000,
      value: 1,
    }),
  );
  for (const size of [50000, 100000]) {
    const next = merge(h, records.slice(0, size));
    const copy = JSON.parse(JSON.stringify({ ...h, records: next.records }));
    assert.ok(H.valid(copy));
    assert.equal(copy.records.length, size);
    assert.equal(merge(copy, records.slice(0, size)).counts.unchanged, size);
  }
});

test("sleep uses the endpoint day and survives offset changes", () => {
  const h = H.state({});
  const clock = Date.parse("2026-10-24T21:15:00Z");
  const sleep = H.normalize(
    "apple",
    {
      sourceId: "sleep",
      type: "sleep",
      origin: "watch",
      start: clock,
      end: clock + 8 * 3600000,
      offset: 180,
      offsetEnd: 120,
      value: 8,
      method: "asleep",
    },
    now,
  );
  h.records = [sleep];
  assert.equal(H.measurementDate(sleep), "2026-10-25");
  assert.equal(H.daily(h, "sleep").observations.get("2026-10-25"), 8);
});

test("explicit deletion removes provider data and corrections from both on-device snapshots", async () => {
  const { IDBFactory } = require("fake-indexeddb");
  require("../preview/src/storage.js");
  const Store = globalThis.SytoStorage;
  const initial = {
    food: [{ id: "diary" }],
    healthData: {
      ...H.state({}),
      records: merge(H.state({}), [raw()]).records,
    },
  };
  const db = await Store.open(new IDBFactory());
  const first = await Store.initialize(db, () => initial);
  const next = await Store.put(db, first.revision, initial, true);
  await assert.rejects(Store.eraseHealth(db, first.revision, "apple"), {
    name: "RevisionConflict",
  });
  await Store.eraseHealth(db, next.revision, "apple");
  assert.deepEqual((await Store.read(db)).data.food, initial.food);
  assert.equal((await Store.read(db)).data.healthData.records.length, 0);
  assert.equal((await Store.read(db, "previous")).healthData.records.length, 0);
  db.close();
});

test("sleep stages survive imports, legacy records, correction and source selection", () => {
  const h = H.state({}), start=Date.parse("2026-12-05T23:00:00Z"), hour=3600000;
  const row=raw("night",{type:"sleep",start,end:start+4*hour,value:3,method:"asleep",sleepStages:[
    {start,end:start+hour,kind:"light"},{start:start+hour,end:start+2*hour,kind:"deep"},
    {start:start+2*hour,end:start+3*hour,kind:"awake"},{start:start+3*hour,end:start+4*hour,kind:"rem"}
  ]});
  const range={from:start-hour,to:start+5*hour,types:["sleep"]};
  h.records=H.planImport(h,"android",[row],range,now).records;
  assert.ok(H.valid(JSON.parse(JSON.stringify(h))));
  assert.equal(H.daily(h,"sleep").observations.get("2026-12-06"),3);
  assert.equal(H.sleepTimeline(h,"2026-12-06").duration.awake,60);
  assert.equal(H.sleepTimeline(h,"2026-12-06").duration.deep,60);
  assert.equal(H.planImport(h,"android",[row],range,now).counts.unchanged,1);
  const legacy={...row};delete legacy.sleepStages;
  h.records=H.planImport(h,"android",[legacy],range,now).records;
  assert.equal(h.records[0].sleepStages.length,4);
  h.records[0].correction={value:3.5,at:now};
  assert.equal(H.sleepTimeline(h,"2026-12-06").corrected,true);
  assert.equal(H.daily(h,"sleep").observations.get("2026-12-06"),3.5);
  assert.equal(H.normalize("android",{...row,value:4},now),null);
  assert.equal(H.normalize("android",{...row,sleepStages:[{start,end:start+hour,kind:"light"},{start,end:start+hour,kind:"deep"}]},now),null);
  h.records=H.planImport(h,"apple",[legacy],range,now).records;
  assert.equal(H.sleepTimeline(h,"2026-12-06").status,"unavailable");
  h.choices.sleep=H.sourceKey(h.records[0]);
  assert.equal(H.sleepTimeline(h,"2026-12-06").status,"recorded");
});

test("Android sleep windows are visible records, never counted as sleep duration",()=>{
  const h=H.state({}),night=raw("night",{type:"sleep",method:"session",end:base+8*3600000,value:8});
  const plan=r=>H.planImport(h,"android",[r],{...range,types:["sleep"]},now);
  h.records=plan(night).records;
  assert.equal(h.records.length,1);
  assert.ok(H.valid(h));
  assert.equal(H.daily(h,"sleep").observations.size,0);
  assert.equal(plan(night).counts.unchanged,1);
  assert.equal(H.normalize("android",{...night,value:3},now),null);
  h.records=plan({...night,method:"asleep",value:7}).records;
  assert.equal(H.daily(h,"sleep").observations.get("2026-12-06"),7);
  assert.equal(plan(night).records[0].method,"asleep");
});
