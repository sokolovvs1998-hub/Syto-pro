(function (root) {
  "use strict";
  function series(kind, ds, current) {
    if (kind === "food")
      return ds.map((date) => ({
        date,
        value: current.total(date)?.k ?? null,
        goal: current.goal(date).k || null,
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
  root.SytoAnalytics = { series, bounds };
})(globalThis);
