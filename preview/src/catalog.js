(function (root) {
  "use strict";
  const keys = ["k", "p", "f", "c", "fib"];
  const normalize = (value) =>
    String(value || "")
      .toLowerCase()
      .replaceAll("ё", "е")
      .replace(/[^а-яa-z0-9]+/g, " ")
      .trim();
  const products = root.SytoCatalogRows.map(
    ([
      code,
      name,
      category23,
      diet,
      portion,
      k,
      p,
      f,
      c,
      fib,
      extras,
      portions,
    ]) => ({
      id: "sr28-" + code,
      source: "USDA SR28",
      sourceId: code,
      unit: "g",
      name,
      category23,
      diet,
      portion,
      k,
      p,
      f,
      c,
      fib,
      extras,
      portions,
    }),
  );

  function snapshot(product) {
    return structuredClone(
      Object.fromEntries(
        [
          "id",
          "name",
          ...keys,
          "source",
          "sourceId",
          "sourceKey",
          "sourceUrl",
          "brand",
          "manufacturer",
          "market",
          "license",
          "permissionEvidence",
          "updatedAt",
          "snapshotRevision",
          "package",
          "subcategory",
          "unit",
          "portion",
          "diet",
          "barcode",
          "category23",
          "extras",
          "portions",
        ]
          .filter((field) => product[field] !== undefined)
          .map((field) => [field, product[field]]),
      ),
    );
  }

  function saferDiet(product, preference) {
    if (!preference || preference === "any") return true;
    if (preference === "vegan") return product.diet === "vegan";
    return ["vegan", "vegetarian"].includes(product.diet);
  }

  function frequent(entries) {
    const counts = new Map();
    for (const { product } of entries) {
      const key = product.id || normalize(product.name);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }

  root.SytoCatalog = {
    products,
    keys,
    normalize,
    snapshot,
    saferDiet,
    frequent,
  };
})(globalThis);
