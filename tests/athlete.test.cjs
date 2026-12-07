const test = require("node:test");
const assert = require("node:assert/strict");
require("../preview/src/exercise-catalog.js");
require("../preview/src/athlete.js");
const A = globalThis.SytoAthlete;
const C = globalThis.SytoExercises;

test("exercise identifiers are unique and Russian aliases find distinct equipment", () => {
  assert.equal(new Set(C.exercises.map((x) => x.id)).size, C.exercises.length);
  assert.equal(C.search("жим лежа", { gear: "barbell" })[0].id, "bench-press");
  assert.ok(C.related(C.exercises[0]).some((e) => e.id === "push-up"));
  assert.equal(
    C.search("планка").find((e) => e.id === "plank").unit,
    "seconds",
  );
});

test("resumed rest uses the deadline, tracks pause and snapshots only completed sets", () => {
  const d = A.makeDraft(
    "one",
    "2026-12-07",
    "Зал",
    [A.exerciseRow(C.exercises[0]), A.exerciseRow(C.exercises[1])],
    1000,
  );
  assert.equal(A.toggleSet(d, 0, 0, 2000), true);
  assert.equal(JSON.parse(JSON.stringify(d)).restUntil, 92000);
  A.togglePause(d, 10000);
  assert.equal(A.elapsed(d, 70000), 9000);
  A.togglePause(d, 70000);
  assert.equal(A.elapsed(d, 75000), 14000);
  assert.equal(A.completed(d).length, 1);
  assert.ok(A.validDraft(d, () => true));
  assert.ok(
    A.validSession({
      athlete: { version: 1, rpe: null, slot: null },
      exercises: A.completed(d),
    }),
  );
  assert.ok(A.validSession({ exercises: [{ name: "Старое упражнение" }] }));
});

test("strength history separates exercise and load modes and omits warmup from records", () => {
  const e = A.exerciseRow(C.exercises[0]);
  e.sets = [
    { ...A.blankSet(), reps: 5, load: 60, done: true },
    { ...A.blankSet(), load: 80, kind: "warmup", done: true },
  ];
  const sport = [
    { date: "2026-12-07", exercises: [e, { ...e, mode: "assist" }] },
  ];
  const series = A.history(sport, e.exerciseId, "implement", "reps");
  assert.equal(series.length, 1);
  assert.deepEqual(A.stats(series, "implement", "reps"), {
    sessions: 1,
    sets: 1,
    volume: 300,
    load: 60,
    reps: 5,
    estimate: 70,
  });
  assert.equal(
    A.stats(A.history(sport, e.exerciseId, "assist", "reps"), "assist", "reps")
      .estimate,
    null,
  );
});

test("superset starts the rest timer only when all paired sets are completed", () => {
  const d = A.makeDraft(
    "one",
    "2026-12-07",
    "Зал",
    C.exercises.slice(0, 2).map((e) => ({ ...A.exerciseRow(e), group: "A" })),
    500,
  );
  assert.equal(A.toggleSet(d, 0, 0, 1000), true);
  assert.equal(d.restUntil, null);
  assert.equal(A.toggleSet(d, 1, 0, 2000), true);
  assert.equal(d.restUntil, 92000);
});

test("versioned energy snapshots remain valid for five disciplines and keep original inputs", () => {
  require("../preview/src/nutrition.js");
  require("../preview/src/sport.js");
  const E = globalThis.SytoEngine,
    Sport = globalThis.SytoSport;
  for (const [type, value] of [
    ["strength", 5],
    ["hockey", 10],
    ["run", 9.3],
    ["bike", 7],
    ["swim", 8],
    ["ski", 8.5],
  ]) {
    const form = {
      type,
      minutes: "60",
      ice: "32",
      kg: "80",
      intensity: "1",
      kind: type === "hockey" ? "match" : "",
    };
    const energy = Sport.snapshot(null, form, 38);
    assert.equal(energy.met, value);
    assert.equal(energy.minutes, type === "hockey" ? 32 : 60);
    assert.ok(energy.gross > energy.net);
    assert.ok(E.validEnergy(energy));
    assert.ok(!E.validEnergy({ ...energy, net: energy.net + 1 }));
    const details = Sport.activityDetails(form);
    assert.ok(Sport.validDetails({ details, minutes: 60 }));
    assert.equal(Sport.snapshot({ energy, details }, form, 70), energy);
    assert.equal(Sport.snapshot(null, form, 17), null);
  }
});

test("querying a movement in 50,000 workouts keeps variants isolated", () => {
  const match = {
    ...A.exerciseRow(C.exercises[0]),
    sets: [{ ...A.blankSet(), reps: 5, load: 60, done: true }],
  };
  const other = A.exerciseRow(C.exercises[1]);
  const workouts = Array.from({ length: 50000 }, (_, i) => ({
    date: "2026-12-07",
    exercises: [i % 10 === 0 ? match : other],
  }));
  const history = A.history(workouts, match.exerciseId, "implement", "reps");
  assert.equal(history.length, 5000);
  assert.equal(A.stats(history, "implement", "reps").volume, 1500000);
});
