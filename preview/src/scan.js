(function (root) {
  "use strict";
  function validBarcode(code) {
    if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return false;
    const digits = [...code].map(Number);
    const check = digits.pop();
    const sum = digits
      .reverse()
      .reduce((total, digit, index) => total + digit * (index % 2 ? 1 : 3), 0);
    return (10 - (sum % 10)) % 10 === check;
  }

  function fromOpenFoodFacts(code, product) {
    const name =
      product?.product_name_ru ||
      product?.product_name ||
      product?.generic_name;
    if (typeof name !== "string" || !name.trim()) throw new Error("incomplete");
    const data = product.nutriments || {};
    const field = (key, max) => {
      const value = data[key + "_100g"];
      return typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= max
        ? value
        : null;
    };
    const sourceUnit = product.nutrition_data_per;
    if (
      product.nutrition_data_prepared_per &&
      !sourceUnit &&
      !product.nutriments
    )
      throw new Error("incomplete");
    const unit = sourceUnit === "100ml" ? "ml" : "g";
    const result = {
      id: "barcode-" + code,
      source: "Open Food Facts",
      sourceId: code,
      barcode: code,
      name: name.trim().slice(0, 120),
      unit,
      category23: "custom",
      k:
        field("energy-kcal", 1000) ??
        (field("energy-kj", 4184) === null
          ? null
          : Math.round(field("energy-kj", 4184) / 4.184)),
      p: field("proteins", 100),
      f: field("fat", 100),
      c: field("carbohydrates", 100),
      fib: field("fiber", 100),
      extras: Object.fromEntries(
        [
          ["sugar", field("sugars", 100)],
          ["saturated", field("saturated-fat", 100)],
          [
            "sodium",
            field("sodium", 100) === null ? null : field("sodium", 100) * 1000,
          ],
        ].filter(([, value]) => value !== null),
      ),
    };
    if (root.SytoCatalog.keys.every((key) => result[key] === null))
      throw new Error("incomplete");
    return result;
  }

  async function lookup(code, request = fetch) {
    if (!validBarcode(code)) throw new Error("barcode");
    const fields =
      "code,product_name_ru,product_name,generic_name,nutriments,nutrition_data_per,nutrition_data_prepared_per";
    const url = new URL(
      "https://world.openfoodfacts.org/api/v2/product/" + code,
    );
    url.searchParams.set("fields", fields);
    let response;
    const stopper = new AbortController();
    const timer = setTimeout(() => stopper.abort(), 8000);
    try {
      response = await request(url, {
        signal: stopper.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (response.status === 404) throw new Error("missing");
      if (!response.ok) throw new Error("network");
      const body = await response.json();
      if (body.status !== 1 || !body.product) throw new Error("missing");
      return fromOpenFoodFacts(code, body.product);
    } finally {
      clearTimeout(timer);
    }
  }

  let scriptLoad;
  async function decodeImage(file) {
    if (root.BarcodeDetector) {
      try {
        const bitmap = await createImageBitmap(file);
        try {
          const formats = await BarcodeDetector.getSupportedFormats();
          const supported = ["ean_13", "ean_8", "upc_a", "itf"].filter(
            (format) => formats.includes(format),
          );
          if (supported.length) {
            const result = await new BarcodeDetector({
              formats: supported,
            }).detect(bitmap);
            const first = result.find((item) => validBarcode(item.rawValue));
            if (first) return first.rawValue;
          }
        } finally {
          bitmap.close();
        }
      } catch {
        // Try the same image with the local decoder if the native API is unavailable.
      }
    }
    scriptLoad ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./vendor/zxing.js";
      script.onload = resolve;
      script.onerror = () => {
        scriptLoad = null;
        reject(new Error("decoder"));
      };
      document.head.append(script);
    });
    await scriptLoad;
    const hints = new Map();
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [
      ZXing.BarcodeFormat.EAN_13,
      ZXing.BarcodeFormat.EAN_8,
      ZXing.BarcodeFormat.UPC_A,
      ZXing.BarcodeFormat.ITF,
    ]);
    const reader = new ZXing.BrowserMultiFormatReader(hints);
    const url = URL.createObjectURL(file);
    try {
      const result = await reader.decodeFromImageUrl(url);
      const code = result.getText();
      if (validBarcode(code)) return code;
      throw new Error("barcode");
    } finally {
      reader.reset();
      URL.revokeObjectURL(url);
    }
  }

  root.SytoScan = { validBarcode, fromOpenFoodFacts, lookup, decodeImage };
})(globalThis);
