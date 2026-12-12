(function (root) {
  "use strict";
  function series(kind, ds, current) {
    const nutrient={food:"k",protein:"p",fatIntake:"f",carbs:"c",fiber:"fib"}[kind];
    if (nutrient)
      return ds.map((date) => ({
        date,
        value: current.total(date)?.[nutrient] ?? null,
        goal: current.goal(date)?.[nutrient] || null,
        confirmed:current.closed(date),
        detail: current.closed(date)
          ? "Дневник подтверждён"
          : "Дневник не подтверждён",
      }));
    if (kind === "workout")
      return ds.map((date) => {
        const log = current.workouts(date);
        return {
          date,
          value: log.length ? log.reduce((sum, w) => sum + w.minutes, 0) : null,
        };
      });
    if(kind==="sleep"&&typeof current.sleep==="function")
      return ds.map(date=>{const r=current.sleep(date);return {date,value:r.sleep??null,detail:r.sleepSource||""};});
    const [collection, key] = {
      weight: ["weights", "kg"],
      fat: ["measurements", "bodyFat"],
      waist: ["measurements", "waist"],
      sleep: ["wellbeing", "sleep"],
      mood: ["wellbeing", "mood"],
      energy: ["wellbeing", "energy"],
    }[kind];
    const lookup = new Map(
      current.state[collection]?.map((entry) => [entry.date, entry[key]]),
    );
    return ds.map((date) => ({
      date,
      value: lookup.get(date) ?? null,
      goal:
        kind === "weight" && lookup.has(date)
          ? (current.goal(date).weight ?? null)
          : null,
    }));
  }

  function bounds(points) {
    const values = points
      .flatMap(({ value, goal }) => [value, goal])
      .filter(Number.isFinite);
    if (!values.length) return null;
    const min = Math.min(...values),
      max = Math.max(...values);
    const padding = Math.max((max - min) * 0.12, 0.25);
    return [Math.max(0, min - padding), max + padding];
  }
  function summarize(points,kind){
    const actual=points.filter(p=>Number.isFinite(p.value)).slice().sort((a,b)=>a.date.localeCompare(b.date));
    const nutrition=["food","protein","fatIntake","carbs","fiber"].includes(kind);
    const samples=nutrition?actual.filter(p=>p.confirmed===true):actual;
    const first=actual[0]??null,last=actual.at(-1)??null;
    const measurement=["weight","fat","waist"].includes(kind);
    return {count:actual.length,sampleCount:samples.length,first,last,
      mean:samples.length?samples.reduce((n,p)=>n+p.value,0)/samples.length:null,
      delta:measurement&&actual.length>=2&&first.date!==last.date?last.value-first.value:null,
      nutrition,measurement};
  }
  root.SytoAnalytics = { series, bounds, summarize };
})(globalThis);
