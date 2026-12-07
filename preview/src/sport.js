(function (root) {
  "use strict";
  const E = root.SytoEngine;
  const groups = {
    Силовые: ["strength", "bodyweight"],
    Кардио: ["run", "bike", "swim", "elliptical", "rowing"],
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
    if (
      previous?.energy &&
      previous.energy.type === type &&
      previous.energy.kg === kg &&
      previous.energy.minutes === minutes &&
      Math.abs(
        previous.energy.met -
          E.energy(
            type,
            kg,
            minutes,
            intensity,
            previous.energy.method !== "hockey-compendium-2024",
          )?.met,
      ) < 1e-8
    )
      return previous.energy;
    if (type === "hockey" && (!minutes || minutes > Number(form.minutes)))
      return null;
    return age >= 19 && age <= 59
      ? E.energy(type, kg, minutes, intensity)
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
      (info.rpe === null || E.n(info.rpe, 1, 10))
    );
  }

  root.SytoSport = {
    groups,
    details,
    exercises,
    snapshot,
    activityDetails,
    validDetails,
  };
})(globalThis);
