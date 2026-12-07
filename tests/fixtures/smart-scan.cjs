const barcode = require("bwip-js");
const addCheck = (digits) => {
  const sum = [...digits]
    .reverse()
    .reduce((n, d, i) => n + Number(d) * (i % 2 ? 1 : 3), 0);
  return digits + ((10 - (sum % 10)) % 10);
};
const eans = [
  "460123456701",
  "590123412345",
  "400638133393",
  "301762042200",
  "501234567890",
  "761234567890",
  "843700000000",
  "800123456781",
];
const eights = [
  "9638507",
  "1234567",
  "7351353",
  "4601234",
  "5512345",
  "7501234",
];
const upcs = [
  "04210000526",
  "03600029145",
  "12345678901",
  "01234567890",
  "72527273070",
];
const codes = [
  ...eans.map((code) => ({ type: "ean13", code: addCheck(code) })),
  ...eights.map((code) => ({ type: "ean8", code: addCheck(code) })),
  ...upcs.map((code) => ({ type: "upca", code: addCheck(code) })),
  { type: "upce", code: "04252614", expected: "042100005264" },
];
function barcodePng(type, code) {
  return barcode.toBuffer({
    bcid: type,
    text: code,
    scale: 3,
    height: 18,
    padding: 12,
  });
}

function escape(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function labelFixture(index) {
  const ru = index % 2 === 0;
  const mode = index % 5;
  const base = mode === 0 ? "serving" : mode === 1 ? "ml" : "g";
  const amount = base === "serving" ? 50 : 100;
  const scale = 100 / amount;
  const kcal = 80 + index,
    protein = 3 + (index % 8) / 2,
    fat = 2 + (index % 5) / 2,
    carbs = 9 + (index % 7);
  const fmt = (value) => (ru ? String(value).replace(".", ",") : String(value));
  const number = (name, value, unit) => `${name}: ${fmt(value)} ${unit}`;
  const name = ru ? "ТЕСТОВЫЙ ЙОГУРТ" : "TEST YOGURT";
  const basis = ru
    ? { g: "На 100 г", ml: "На 100 мл", serving: "На порцию" }[base]
    : { g: "Per 100 g", ml: "Per 100 ml", serving: "Per serving" }[base];
  const gram = ru ? "г" : "g";
  const lines = [
    name,
    basis,
    ...(base === "serving"
      ? [number(ru ? "Размер порции" : "Serving size", 50, gram)]
      : []),
    number(ru ? "Калорийность" : "Energy", kcal, ru ? "ккал" : "kcal"),
    number(ru ? "Белки" : "Protein", protein, gram),
    number(ru ? "Жиры" : "Fat", fat, gram),
    number(ru ? "Углеводы" : "Carbohydrate", carbs, gram),
    number(ru ? "Клетчатка" : "Dietary fiber", 1.5, gram),
    number(ru ? "Сахара" : "Total sugars", 2.5, gram),
    number(ru ? "Соль" : "Salt", 0.15, gram),
    number(ru ? "Насыщенные жиры" : "Saturated fat", 1, gram),
    number(ru ? "Кальций" : "Calcium", 120, ru ? "мг" : "mg"),
    number(ru ? "Витамин D" : "Vitamin D", 2.5, ru ? "мкг" : "mcg"),
    number(ru ? "Масса нетто" : "Net weight", 250, gram),
  ];
  if (index % 7 === 1)
    lines.splice(3, 0, ru ? "Пищевая ценность" : "Nutrition Facts");
  if (index % 7 === 5) lines.reverse();
  const spacing = index % 6 === 3 ? 55 : 48;
  const font = index % 6 === 4 ? 26 : 34;
  const width = 690,
    height = 55 + lines.length * spacing;
  const darker = index % 6 === 2;
  const rotated = index % 6 === 1;
  const turns = rotated ? 3 : 0;
  const text = lines
    .map(
      (line, i) =>
        `<text x="${index % 4 === 0 ? 36 : 20}" y="${40 + i * spacing}" font-size="${i === 0 ? font + 4 : font}">${escape(line)}</text>`,
    )
    .join("");
  const sx = rotated ? height : width,
    sy = rotated ? width : height;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sx}" height="${sy}"><g transform="${rotated ? `translate(${height} 0) rotate(90)` : ""}"><rect width="${width}" height="${height}" fill="${darker ? "#9c978e" : "#fffdf5"}"/><g fill="${darker ? "#302c29" : "#171711"}" font-family="DejaVu Sans,sans-serif">${text}</g></g></svg>`;
  const expected = {
    k: kcal * scale,
    p: protein * scale,
    f: fat * scale,
    c: carbs * scale,
    fib: 1.5 * scale,
    sugar: 2.5 * scale,
    salt: 0.15 * scale,
    sodium: 60 * scale,
    saturated: scale,
    calcium: 120 * scale,
    vitD: 2.5 * scale,
  };
  return {
    svg,
    turns,
    contrast: darker,
    label: lines.join("\n"),
    expected,
    unit: base === "ml" ? "ml" : "g",
  };
}
module.exports = { codes, barcodePng, labelFixture };
