(function (root) {
  "use strict";
  const setKinds = {
    work: "Рабочий",
    warmup: "Разминочный",
    failure: "Отказной",
    light: "Облегчённый",
    drop: "Дроп-сет",
  };
  const loadModes = {
    implement: "Вес снаряда",
    body: "Вес тела",
    added: "Доп. вес",
    assist: "Помощь тренажёра",
  };
  const planKinds = {
    full: "Всё тело",
    upper: "Верх / низ",
    ppl: "Жим / тяга / ноги",
    split: "Сплит",
    home: "Домашняя",
    sport: "Спортивная подготовка",
    custom: "Своя программа",
  };
  const text = (value, limit = 120) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= limit;
  const n = (value, min, max) =>
    Number.isFinite(value) && value >= min && value <= max;
  const optional = (value, min, max) => value == null || n(value, min, max);
  const arrays = (a, max, check) =>
    Array.isArray(a) && a.length <= max && a.every(check);
  const distinct = (a, key = "id") =>
    new Set(a.map((x) => x[key])).size === a.length;
  const blankSet = () => ({
    reps: 10,
    load: 0,
    rest: 90,
    rir: null,
    rpe: null,
    kind: "work",
    done: false,
  });

  function exerciseRow(exercise) {
    return {
      exerciseId: exercise.id,
      name: exercise.name,
      muscle: root.SytoExercises.muscles[exercise.primary] || "",
      unit: exercise.unit,
      mode: exercise.loadMode,
      group: "",
      sets: [blankSet()],
    };
  }
  function validSet(s, draft = false) {
    return (
      s &&
      ((draft && s.reps === null) ||
        (Number.isInteger(s.reps) && n(s.reps, 1, 1000))) &&
      ((draft && s.load === null) || n(s.load, 0, 1000)) &&
      optional(s.rest, 0, 3600) &&
      optional(s.rir, 0, 10) &&
      optional(s.rpe, 1, 10) &&
      Object.hasOwn(setKinds, s.kind) &&
      typeof s.done === "boolean"
    );
  }
  function validRow(e, draft = false) {
    return (
      e &&
      text(e.name) &&
      text(e.exerciseId, 160) &&
      typeof e.muscle === "string" &&
      e.muscle.length <= 80 &&
      ["seconds", "reps"].includes(e.unit) &&
      Object.hasOwn(loadModes, e.mode) &&
      ["", "A", "B", "C", "D"].includes(e.group) &&
      arrays(e.sets, 100, (s) => validSet(s, draft)) &&
      e.sets.length > 0
    );
  }
  function validSession(w) {
    return (
      w.athlete === undefined ||
      (w.athlete?.version === 1 &&
        optional(w.athlete.rpe, 1, 10) &&
        (w.athlete.slot == null || text(w.athlete.slot)) &&
        arrays(w.exercises, 50, (e) => validRow(e)) &&
        w.exercises.length > 0 &&
        w.exercises.every((e) => e.sets.every((s) => s.done)))
    );
  }
  function validState(data, validDate) {
    const a = data.athlete;
    if (a === undefined) return true;
    return (
      a?.version === 1 &&
      arrays(
        a.custom,
        500,
        (e) =>
          e &&
          text(e.id) &&
          e.id.startsWith("custom-") &&
          text(e.name) &&
          arrays(e.aliases, 10, (x) => text(x)) &&
          Object.hasOwn(root.SytoExercises.equipment, e.gear) &&
          Object.hasOwn(root.SytoExercises.muscles, e.primary) &&
          arrays(e.secondary, 10, (x) =>
            Object.hasOwn(root.SytoExercises.muscles, x),
          ) &&
          ["reps", "seconds"].includes(e.unit) &&
          Object.hasOwn(loadModes, e.loadMode) &&
          ["strength", "functional"].includes(e.type) &&
          typeof e.technique === "string" &&
          e.technique.length <= 500,
      ) &&
      distinct(a.custom) &&
      arrays(a.favorites, 600, (e) => text(e)) &&
      new Set(a.favorites).size === a.favorites.length &&
      arrays(
        a.templates,
        500,
        (t) =>
          t &&
          text(t.id) &&
          text(t.name) &&
          arrays(t.exercises, 50, (e) => validRow(e)) &&
          t.exercises.length > 0,
      ) &&
      distinct(a.templates) &&
      arrays(
        a.programs,
        100,
        (p) =>
          p &&
          text(p.id) &&
          text(p.name) &&
          Object.hasOwn(planKinds, p.kind) &&
          Number.isInteger(p.weeks) &&
          n(p.weeks, 1, 52) &&
          validDate(p.start) &&
          Array.isArray(p.days) &&
          p.days.length === 7 &&
          p.days.every((x) => x === null || text(x)),
      ) &&
      distinct(a.programs) &&
      arrays(
        a.schedule,
        5000,
        (s) =>
          s &&
          text(s.id) &&
          text(s.program) &&
          validDate(s.date) &&
          (s.template === null || text(s.template)) &&
          (s.time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)),
      ) &&
      distinct(a.schedule) &&
      arrays(
        a.recovery,
        20000,
        (r) =>
          r &&
          validDate(r.date) &&
          optional(r.sleep, 0, 24) &&
          optional(r.pulse, 25, 220) &&
          [
            "quality",
            "feeling",
            "fatigue",
            "soreness",
            "stress",
            "readiness",
          ].every((k) => optional(r[k], 1, 5)),
      ) &&
      distinct(a.recovery, "date") &&
      arrays(
        a.supplementPlan,
        500,
        (t) =>
          t &&
          text(t.id) &&
          text(t.name) &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) &&
          (t.source === null || text(t.source)),
      ) &&
      distinct(a.supplementPlan) &&
      arrays(
        a.supplementChecks,
        30000,
        (t) =>
          t &&
          text(t.id) &&
          validDate(t.date) &&
          text(t.plan) &&
          (t.record === null || text(t.record)),
      ) &&
      distinct(a.supplementChecks)
    );
  }
  function state(s) {
    return (
      s.athlete ?? {
        version: 1,
        custom: [],
        favorites: [],
        templates: [],
        programs: [],
        schedule: [],
        recovery: [],
        supplementPlan: [],
        supplementChecks: [],
      }
    );
  }
  function writable(s) {
    return (s.athlete ??= state(s));
  }
  function rowFromLegacy(e) {
    return {
      ...e,
      exerciseId: e.exerciseId || "legacy:" + e.name,
      unit: e.unit || "reps",
      mode: e.mode || "implement",
      group: e.group || "",
      sets: e.sets.map((s) => ({ ...blankSet(), ...s, done: false })),
    };
  }
  function makeDraft(id, date, name, rows, now, slot = null) {
    return {
      version: 1,
      id,
      date,
      name,
      slot,
      rev: 0,
      started: now,
      paused: null,
      pausedMs: 0,
      restUntil: null,
      exercises: rows.map(rowFromLegacy),
    };
  }
  function validDraft(d, dateCheck) {
    return (
      d?.version === 1 &&
      text(d.id) &&
      dateCheck(d.date) &&
      typeof d.name === "string" &&
      d.name.length <= 120 &&
      Number.isSafeInteger(d.rev) &&
      d.rev >= 0 &&
      n(d.started, 0, 8.64e15) &&
      n(d.pausedMs, 0, 8.64e15) &&
      optional(d.paused, 0, 8.64e15) &&
      optional(d.restUntil, 0, 8.64e15) &&
      (d.slot === null || text(d.slot)) &&
      arrays(d.exercises, 50, (e) => validRow(e, true))
    );
  }
  function elapsed(draft, now) {
    return Math.max(0, (draft.paused ?? now) - draft.started - draft.pausedMs);
  }
  function togglePause(draft, now) {
    if (draft.paused === null) draft.paused = now;
    else {
      draft.pausedMs += Math.max(0, now - draft.paused);
      draft.paused = null;
    }
  }
  function toggleSet(draft, i, j, now) {
    const set = draft.exercises[i].sets[j];
    if (!validSet(set)) return false;
    set.done = !set.done;
    if (!set.done) draft.restUntil = null;
    else {
      const row = draft.exercises[i];
      const pairedPending =
        row.group &&
        draft.exercises.some(
          (e, k) =>
            i !== k && e.group === row.group && e.sets[j] && !e.sets[j].done,
        );
      draft.restUntil =
        !pairedPending && set.rest > 0
          ? now + Math.round(set.rest * 1000)
          : null;
    }
    return true;
  }
  function completed(draft) {
    return draft.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
      .filter((e) => e.sets.length > 0);
  }
  function history(sport, key, mode, unit) {
    return sport
      .flatMap((w) =>
        (w.exercises || [])
          .filter(
            (e) =>
              (e.exerciseId || "legacy:" + e.name) === key &&
              (e.mode || "implement") === mode &&
              (e.unit || "reps") === unit,
          )
          .map((e) => ({ date: w.date, sets: e.sets })),
      )
      .reverse()
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  function stats(sessions, mode, unit) {
    const sets = sessions
      .flatMap((e) => e.sets)
      .filter((s) => s.kind !== "warmup");
    const external = mode === "implement" || mode === "added";
    return {
      sessions: sessions.length,
      sets: sets.length,
      volume:
        external && unit === "reps"
          ? sets.reduce((sum, s) => sum + s.reps * s.load, 0)
          : null,
      load:
        external && sets.length
          ? sets.reduce((max, s) => Math.max(max, s.load), 0)
          : null,
      reps: sets.reduce((max, s) => Math.max(max, s.reps), 0),
      estimate:
        mode === "implement" && unit === "reps"
          ? sets.reduce(
              (max, s) =>
                s.reps <= 10
                  ? Math.max(max, s.load * (s.reps === 1 ? 1 : 1 + s.reps / 30))
                  : max,
              0,
            )
          : null,
    };
  }
  // Controls deliberately leave workout pause state and elapsed time untouched.
  function adjustRest(draft, seconds, now) {
    if (!n(now,0,8.64e15) || !Number.isInteger(seconds) || seconds<0 || seconds>3600 || draft.restUntil===null) return false;
    draft.restUntil=seconds===0?null:Math.min(now+3600000,Math.max(now,draft.restUntil)+seconds*1000);
    return true;
  }
  function progress(draft) {
    let total=0,done=0,exercises=0,next=null;
    for(const [i,row] of draft.exercises.entries()){
      if(row.sets.some(s=>s.done))exercises++;
      for(const [j,set] of row.sets.entries()){
        total++;
        if(set.done)done++;
        else if(next===null)next={i,j};
      }
    }
    return {total,done,exercises,next};
  }
  // Completed sets retain their original exercise and load semantics.
  // Never transfer kilograms or reps to a different movement automatically.
  function replaceExercise(draft,index,exercise){
    const old=draft.exercises[index];
    if(!old||!exercise||old.exerciseId===exercise.id)return false;
    const finished=old.sets.filter(s=>s.done);
    if(finished.length&&draft.exercises.length>=50)return false;
    const next=exerciseRow(exercise);
    const count=Math.max(1,old.sets.length-finished.length);
    next.sets=Array.from({length:count},()=>blankSet());
    if(finished.length){
      draft.exercises.splice(index,1,{...old,sets:finished},next);
    }else draft.exercises.splice(index,1,next);
    return true;
  }
  root.SytoAthlete = {
    replaceExercise,
    adjustRest,
    progress,
    setKinds,
    loadModes,
    planKinds,
    blankSet,
    exerciseRow,
    validSet,
    validRow,
    validSession,
    validState,
    state,
    writable,
    rowFromLegacy,
    makeDraft,
    validDraft,
    elapsed,
    togglePause,
    toggleSet,
    completed,
    history,
    stats,
  };
})(globalThis);
