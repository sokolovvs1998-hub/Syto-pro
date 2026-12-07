(function (root) {
  "use strict";
  const E = root.SytoEngine;
  const groups = {
    Силовые: ["strength", "bodyweight"],
    Кардио: ["run", "bike", "swim", "elliptical", "rowing", "ski"],
    Игровые: [
      "hockey",
      "football",
      "basketball",
      "volleyball",
      "tennis",
      "badminton",
    ],
    Функциональные: ["circuit", "yoga", "boxing", "martial"],
    Повседневные: ["walk", "other"],
  };
  const details = {
    hockey: ["ice", "Время на льду, мин", 1, 1440, 1],
    run: ["distance", "Дистанция, км", 0.01, 500, 0.01],
    bike: ["distance", "Дистанция, км", 0.01, 1000, 0.01],
    swim: ["distance", "Дистанция, км", 0.01, 100, 0.01],
    rowing: ["distance", "Дистанция, км", 0.01, 500, 0.01],
    walk: ["distance", "Дистанция, км", 0.01, 500, 0.01],
    ski: ["distance", "Дистанция, км", 0.01, 500, 0.01],
  };
  const discipline = {
    hockey: {
      kind: { training: "Тренировка", match: "Матч" },
      goals: ["Голы", 0, 100, 1],
      assists: ["Передачи", 0, 100, 1],
    },
    run: {
      ascent: ["Набор высоты, м", 0, 20000, 1],
      pulse: ["Средний пульс, уд/мин", 25, 250, 1],
      intervals: ["Интервалы", 1, 500, 1],
    },
    bike: {
      ascent: ["Набор высоты, м", 0, 20000, 1],
      power: ["Средняя мощность, Вт", 0, 2500, 1],
    },
    swim: {
      pool: ["Длина бассейна, м", 10, 200, 1],
      lengths: ["Отрезки", 1, 5000, 1],
      stroke: {
        freestyle: "Кроль",
        breast: "Брасс",
        back: "На спине",
        butterfly: "Баттерфляй",
        mixed: "Смешанный",
      },
    },
    ski: { ascent: ["Набор высоты, м", 0, 20000, 1] },
    walk: { ascent: ["Набор высоты, м", 0, 20000, 1] },
  };
  const exercises = {
    "Жим лёжа": "Грудь",
    "Жим гантелей": "Грудь",
    Подтягивания: "Спина",
    "Тяга штанги в наклоне": "Спина",
    "Становая тяга": "Всё тело",
    "Приседания со штангой": "Ноги",
    "Жим ногами": "Ноги",
    Выпады: "Ноги",
    "Жим гантелей стоя": "Плечи",
    "Подъём гантелей в стороны": "Плечи",
    "Сгибание рук с гантелями": "Руки",
    "Разгибание рук на блоке": "Руки",
    Планка: "Корпус",
  };

  function snapshot(previous, form, age) {
    const { type } = form;
    const kg = Number(form.kg);
    const minutes = type === "hockey" ? Number(form.ice) : Number(form.minutes);
    const intensity = Number(form.intensity);
    const previousEnergy = previous?.energy;
    const previousIntensity =
      previous?.details?.intensity ?? previousEnergy?.intensity;
    if (
      previousEnergy &&
      previousEnergy.type === type &&
      previousEnergy.kg === kg &&
      previousEnergy.minutes === minutes &&
      (previousIntensity === undefined
        ? Math.abs(
            previousEnergy.met -
              E.energy(
                type,
                kg,
                minutes,
                intensity,
                previousEnergy.method !== "hockey-compendium-2024",
              )?.met,
          ) < 1e-8
        : previousIntensity === intensity) &&
      (type !== "hockey" ||
        !previous?.details?.special?.kind ||
        previous.details.special.kind === (form.kind || "training"))
    )
      return previousEnergy;
    if (type === "hockey" && (!minutes || minutes > Number(form.minutes)))
      return null;
    return age >= 19 && age <= 59
      ? E.athleteEnergy(type, kg, minutes, intensity, form.kind === "match")
      : null;
  }

  function activityDetails(form) {
    return {
      type: form.type,
      ice: form.type === "hockey" && form.ice ? Number(form.ice) : null,
      distance:
        details[form.type]?.[0] === "distance" && form.distance
          ? Number(form.distance)
          : null,
      rpe: form.rpe ? Number(form.rpe) : null,
      intensity: Number(form.intensity),
      source: "manual",
      special: Object.fromEntries(
        Object.entries(discipline[form.type] || {}).flatMap(([key, field]) =>
          form[key] == null || form[key] === ""
            ? []
            : [[key, Array.isArray(field) ? Number(form[key]) : form[key]]],
        ),
      ),
    };
  }

  function validDetails(workout) {
    const info = workout.details;
    if (info === undefined) return true;
    return (
      info &&
      Object.hasOwn(E.A, info.type) &&
      E.n(info.intensity, 0, 2) &&
      (info.ice === null ||
        (info.type === "hockey" && E.n(info.ice, 1, workout.minutes))) &&
      (info.distance === null ||
        (details[info.type]?.[0] === "distance" &&
          E.n(info.distance, 0.01, details[info.type][3]))) &&
      (info.rpe === null || E.n(info.rpe, 1, 10)) &&
      (info.source === undefined || info.source === "manual") &&
      (info.special === undefined ||
        (info.special &&
          typeof info.special === "object" &&
          !Array.isArray(info.special) &&
          Object.entries(info.special).every(([key, value]) => {
            const field = discipline[info.type]?.[key];
            return (
              field &&
              (Array.isArray(field)
                ? E.n(value, field[1], field[2]) && Number.isInteger(value)
                : Object.hasOwn(field, value))
            );
          })))
    );
  }

  root.SytoSport = {
    groups,
    details,
    discipline,
    exercises,
    snapshot,
    activityDetails,
    validDetails,
    performance(workout) {
      const d = workout.details;
      if (!d?.distance || !workout.minutes) return null;
      return {
        speed: (d.distance * 60) / workout.minutes,
        pace: workout.minutes / d.distance,
      };
    },
  };
})(globalThis);
