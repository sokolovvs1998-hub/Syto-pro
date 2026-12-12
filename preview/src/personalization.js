(function (root) {
  "use strict";
  const E = root.SytoEngine;
  const goalChanges = {
    lose: -0.1,
    cut: -0.08,
    maintain: 0,
    gain: 0.05,
    recomp: 0,
    endurance: 0,
    habits: null,
    recovery: null,
    free: null,
  };
  const adultWater = { m: 3700, f: 2700 };

  function profileValid(profile) {
    return (
      E.profileValid(profile) &&
      (profile.bodyFat == null || E.n(profile.bodyFat, 3, 70)) &&
      (profile.steps == null ||
        (Number.isInteger(profile.steps) && E.n(profile.steps, 0, 100000))) &&
      (profile.sessionMinutes == null || E.n(profile.sessionMinutes, 5, 720)) &&
      (profile.experience == null ||
        ["new", "regular", "advanced"].includes(profile.experience)) &&
      (profile.preference == null ||
        ["any", "vegetarian", "vegan"].includes(profile.preference))
    );
  }

  function estimate(profile) {
    if (!E.profileOK(profile) || profile.restricted) return null;
    const { sex, age, height, weight, pal, goal } = profile;
    const bmr = Math.round(
      10 * weight + 6.25 * height - 5 * age + (sex === "m" ? 5 : -161),
    );
    const base = Math.round(bmr * E.PAL[pal][1]);
    const bmi = weight / (height / 100) ** 2;
    const adj = goalChanges[goal];
    const target =
      bmi < 18.5 || adj === null || bmr < 900 || base > 6500
        ? null
        : Math.max(
            Math.round(base * (1 + adj)),
            Math.min(base, Math.max(bmr, sex === "m" ? 1500 : 1200)),
          );
    return { bmr, base, bmi, adj, target };
  }

  function macros(profile, energy = estimate(profile)?.target) {
    const estimateResult = estimate(profile);
    if (
      !estimateResult?.target ||
      !Number.isFinite(energy) ||
      energy < 1000 ||
      energy > 6500
    )
      return null;
    const { bmi } = estimateResult;
    const weightAt25 = 25 * (profile.height / 100) ** 2;
    const ref =
      bmi >= 30
        ? weightAt25 + 0.25 * (profile.weight - weightAt25)
        : profile.weight;
    const trains = profile.trainFreq > 0;
    const rates = {
      cut: 1.6,
      gain: 1.6,
      recomp: 1.6,
      endurance: 1.4,
      lose: 1.4,
      maintain: 1.3,
    };
    const rate = trains ? rates[profile.goal] : profile.age >= 65 ? 1.1 : 1;
    const p = Math.min(Math.round(rate * ref), Math.floor((energy * 0.3) / 4));
    const fatShare = profile.goal === "endurance" ? 0.25 : 0.3;
    const f = Math.round((energy * fatShare) / 9);
    const c = Math.max(0, Math.round((energy - p * 4 - f * 9) / 4));
    return {
      k: energy,
      p,
      f,
      c,
      fib: Math.round(energy * 0.014),
      ref: Math.round(ref * 10) / 10,
      rate,
      fatShare,
      totalWater: adultWater[profile.sex],
    };
  }

  const mean = (values) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

  function adaptation({
    profile,
    days,
    targets,
    recentAdjustment,
    supplementsChanged,
    allowDailyGoals = false,
  }) {
    const base = estimate(profile);
    if (
      !base?.target ||
      !targets?.k ||
      recentAdjustment ||
      supplementsChanged ||
      days.length !== 28
    )
      return null;
    const weeks = Array.from({ length: 4 }, (_, i) =>
      days.slice(i * 7, (i + 1) * 7),
    );
    if (
      weeks.some(
        (week) =>
          week.filter((day) => day.complete && E.n(day.k, 500, 10000)).length <
            5 || week.filter((day) => E.n(day.kg, 25, 400)).length < 3,
      )
    )
      return null;
    const kilos = weeks.map((week) =>
      mean(week.filter((day) => E.n(day.kg, 25, 400)).map((day) => day.kg)),
    );
    const food = days.filter((day) => day.complete && E.n(day.k, 500, 10000));
    if (food.some((day) =>
      !E.n(day.goal, 1000, 10000) || (!allowDailyGoals && day.goal !== targets.k)
    )) return null;
    // Paired residuals: compare each complete day's actual intake to its own
    // recorded target. No subtraction of estimated exercise calories.
    const adherent = (rows) => {
      const known = rows.filter(day => day.complete && E.n(day.k, 500, 10000));
      return Math.abs(mean(known.map(day => day.k - day.goal))) <=
        Math.max(120, mean(known.map(day => day.goal)) * 0.07);
    };
    if (!adherent(days) || weeks.some(week => !adherent(week))) return null;
    const minutes = weeks.map((week) =>
      week.reduce((total, day) => total + day.minutes, 0),
    );
    if (
      Math.max(...minutes) - Math.min(...minutes) >
      Math.max(45, mean(minutes) * 0.35)
    )
      return null;
    const weeklyChange = (kilos[3] - kilos[0]) / (3 * kilos[0]);
    const slow = kilos[3] >= kilos[1] * 0.997;
    let delta = 0;
    if (["lose", "cut"].includes(profile.goal)) {
      if (weeklyChange < -0.0075) delta = 100;
      else if (weeklyChange > -0.0015 && slow) delta = -100;
    }
    if (profile.goal === "gain") {
      if (weeklyChange > 0.005) delta = -100;
      else if (weeklyChange < 0.001) delta = 100;
    }
    if (!delta) return null;
    const floor = Math.max(
      base.bmr,
      profile.sex === "m" ? 1500 : 1200,
      base.base * 0.88,
    );
    const ceiling = Math.round(base.base * 1.1);
    const proposed =
      delta < 0
        ? Math.max(Math.ceil(floor), targets.k + delta)
        : Math.min(ceiling, targets.k + delta);
    if ((proposed - targets.k) * delta <= 0) return null;
    const next = macros(profile, proposed);
    if (!next) return null;
    return {
      targets: next,
      weeklyChange,
      observedDays: food.length,
      meanActual: Math.round(mean(food.map(day => day.k))),
      meanGoal: Math.round(mean(food.map(day => day.goal))),
    };
  }

  function workoutCarbs(profile, sessions, baseline) {
    if (!macros(profile) || !baseline?.k || !baseline.c) return null;
    const qualifying = sessions.filter((session) =>
      [
        "hockey",
        "run",
        "bike",
        "swim",
        "football",
        "basketball",
        "rowing",
        "tennis",
      ].includes(session.energy?.type),
    );
    const minutes = qualifying.reduce(
      (sum, session) => sum + session.energy.minutes,
      0,
    );
    // A profile describes habits, not an actual or scheduled session today.
    const effectiveMinutes = minutes;
    if (effectiveMinutes < 45) return null;
    return Math.min(60, Math.round(effectiveMinutes / 15) * 5);
  }

  // Weight-only edits leave historical nutrition and existing recommendation IDs intact.
  function weightTargetHistory(history,from,weight,keys){
    const before=history.filter(e=>e.from<=from).slice().sort((a,b)=>a.from.localeCompare(b.from)).at(-1);
    const patch=targets=>{const next={...targets};if(weight==null)delete next.weight;else next.weight=weight;return next;};
    const result=history.map(e=>e.from<from?e:{...e,targets:patch(e.targets)});
    if(!history.some(e=>e.from===from)&&(before?.targets.weight??null)!==(weight??null)){
      const targets=patch(before?.targets||Object.fromEntries(keys.map(k=>[k,0])));
      result.push({from,targets,source:before?.source||"manual",...(before?.basis!==undefined?{basis:before.basis}:{})});
    }
    return result;
  }
  root.SytoPersonal = {
    weightTargetHistory,
    estimate,
    macros,
    profileValid,
    adaptation,
    workoutCarbs,
  };
})(globalThis);
