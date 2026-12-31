(function (root) {
  "use strict";
  function checksum(code) {
    if (!/^[0-9]+$/.test(code) || /^0+$/.test(code)) return false;
    const digits = [...code].map(Number);
    const check = digits.pop();
    const sum = digits
      .reverse()
      .reduce((total, digit, index) => total + digit * (index % 2 ? 1 : 3), 0);
    return (10 - (sum % 10)) % 10 === check;
  }

  function expandUPCE(code) {
    if (!/^[01][0-9]{7}$/.test(code)) return null;
    const [system, a, b, c, d, e, type, check] = code;
    const tail =
      type <= "2"
        ? a + b + type + "0000" + c + d + e
        : type === "3"
          ? a + b + c + "00000" + d + e
          : type === "4"
            ? a + b + c + d + "00000" + e
            : a + b + c + d + e + "0000" + type;
    return system + tail + check;
  }

  function canonical(code, format) {
    if (typeof code !== "string") return null;
    code = code.trim();
    if (!/^(?:[0-9]{8}|[0-9]{12,14})$/.test(code)) return null;
    if (format === "upc_e" || (!format && code.length === 8 && !checksum(code))) {
      const expanded = expandUPCE(code);
      return expanded && checksum(expanded) ? expanded : null;
    }
    if (!checksum(code)) return null;
    return code.length === 13 && code.startsWith("0") ? code.slice(1) : code;
  }
  // Only accept a verified GTIN at the start of a GS1 marking. Never store or send serial/crypto data.
  function decodeProductCode(value, format) {
    if (typeof value !== "string") return null;
    const kind = String(format || "").toLowerCase().replace(/[-_ ]/g, "");
    if (kind === "datamatrix") {
      const raw = value.replace(/^(?:\]d2|\u001d)/, "");
      const match = raw.match(/^(?:\(01\)|01)([0-9]{14})(?=$|\u001d|\(21\)|21|\(10\)|10|\(17\)|17|\(11\)|11|\(91\)|91|\(93\)|93)/);
      if (!match || !checksum(match[1])) return null;
      const gtin = match[1];
      return canonical(gtin.startsWith("0") ? gtin.slice(1) : gtin);
    }
    if (kind && !["ean13","ean8","upca","upce","itf","itf14"].includes(kind)) return null;
    const lengths = {ean13:13,ean8:8,upca:12,upce:8,itf:14,itf14:14};
    if (kind === "upce" && value.trim().length === 12) return canonical(value,"upca");
    if (kind && value.trim().length !== lengths[kind]) return null;
    return canonical(value, kind === "upce" ? "upc_e" : kind || undefined);
  }
  function readableName(value) {
    if (typeof value !== "string") return null;
    const name = value.normalize("NFC").replace(/\s+/g," ").trim();
    if (!name || !/\p{L}/u.test(name) || /[\u0000-\u001f\u007f-\u009f\ufffd\u202a-\u202e\u2066-\u2069]/u.test(name)) return null;
    // Common UTF-8/Windows-1251 mojibake: use another supplied name rather than guessing.
    if (/(?:[РС][\u0400-\u045f]){3,}|(?:[ÐÑ][\u0080-\u00bf]){2,}/u.test(name)) return null;
    return name.slice(0,120);
  }
  const validBarcode = (code) => canonical(code) !== null;
  const equivalent = (a, b) =>
    canonical(a)?.padStart(14, "0") === canonical(b)?.padStart(14, "0") &&
    validBarcode(a);

  function fromOpenFoodFacts(code, product) {
    const name = [product?.product_name_ru, product?.product_name, product?.generic_name]
      .map(readableName).find(Boolean);
    if (!name) throw new Error("incomplete");
    if (product.code != null && !equivalent(String(product.code), code)) throw new Error("identity");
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
          ["salt", field("salt", 100)],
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
    code = canonical(code);
    if (!code) throw new Error("barcode");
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

  const formats = ["ean_13", "ean_8", "upc_a", "upc_e", "itf", "data_matrix"];
  let scriptLoad;
  async function loadZXing() {
    scriptLoad ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./vendor/zxing.js";
      script.onload = () => {
        root.ZXingWASM.prepareZXingModule({
          overrides: {
            locateFile: (filename) =>
              new URL("./vendor/" + filename, document.baseURI).href,
          },
        });
        resolve(root.ZXingWASM);
      };
      script.onerror = () => {
        scriptLoad = null;
        script.remove();
        reject(new Error("decoder"));
      };
      document.head.append(script);
    });
    return scriptLoad;
  }
  async function nativeDetector() {
    try {
      if (!root.BarcodeDetector) return null;
      const supported = (
        await root.BarcodeDetector.getSupportedFormats()
      ).filter((format) => formats.includes(format));
      return supported.length
        ? new root.BarcodeDetector({ formats: supported })
        : null;
    } catch {
      return null;
    }
  }

  async function readCanvas(reader, canvas) {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const rows = await reader.readBarcodes(
      context.getImageData(0, 0, canvas.width, canvas.height),
      {
        formats: ["EAN13", "EAN8", "UPCA", "UPCE", "ITF14", "DataMatrix"],
        tryHarder: true,
        maxNumberOfSymbols: 1,
      },
    );
    for (const result of rows) {
      const code = decodeProductCode(result.text, result.format);
      if (code) return code;
    }
    return null;
  }
  async function decodeImage(file) {
    const canvas = await root.SytoImages.canvasFrom(file, { max: 1600 });
    const detector = await nativeDetector();
    if (detector) {
      try {
        for (const result of await detector.detect(canvas)) {
          const code = decodeProductCode(result.rawValue, result.format);
          if (code) return code;
        }
      } catch {
        /* Continue with the bundled decoder. */
      }
    }
    const reader = await loadZXing();
    const code = await readCanvas(reader, canvas);
    if (code) return code;
    throw new Error("barcode");
  }

  function cameraDecoder(video) {
    const detector = nativeDetector();
    let fallback;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    return async function frame() {
      if (!video.videoWidth || video.readyState < 2) return null;
      const scale = Math.min(1, 1000 / video.videoWidth);
      const width=Math.max(1,Math.round(video.videoWidth*scale)),height=Math.max(1,Math.round(video.videoHeight*scale));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const native = await detector;
      if (native) {
        try {
          for (const result of await native.detect(canvas)) {
            const code = decodeProductCode(result.rawValue, result.format);
            if (code) return code;
          }
        } catch {
          /* Continue with the local fallback. */
        }
      }
      fallback ??= loadZXing();
      const reader = await fallback;
      return readCanvas(reader, canvas);
    };
  }

  function cachedLookup(storage, remote = lookup) {
    const key = "syto-scan-cache-v1";
    const pending = new Map();
    function entries() {
      try {
        const data = JSON.parse(storage.getItem(key));
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    }
    return async function resolve(code, local, online = true) {
      if (local) return { product: local, source: "local" };
      const normalized = canonical(code);
      if (!normalized) throw new Error("barcode");
      const lookupKey = normalized.padStart(14, "0");
      const hit = entries().find(
        (x) =>
          canonical(x?.code)?.padStart(14, "0") === lookupKey &&
          Date.now() - x.saved < 30 * 86400000,
      );
      if (hit?.product) return { product: hit.product, source: "cache" };
      if (!online) throw new Error("offline");
      if (!pending.has(lookupKey)) {
        pending.set(
          lookupKey,
          (async () => {
            try {
              const product = await remote(normalized);
              try {
                const next = entries()
                  .filter((x) => x?.code !== normalized)
                  .slice(-79);
                storage.setItem(
                  key,
                  JSON.stringify([
                    ...next,
                    { code: normalized, product, saved: Date.now() },
                  ]),
                );
              } catch {
                /* The current lookup remains usable when storage is full. */
              }
              return { product, source: "remote" };
            } finally {
              pending.delete(lookupKey);
            }
          })(),
        );
      }
      return pending.get(lookupKey);
    };
  }
  root.SytoScan = {
    validBarcode,
    decodeProductCode,
    readableName,
    canonical,
    equivalent,
    fromOpenFoodFacts,
    lookup,
    decodeImage,
    cameraDecoder,
    cachedLookup,
  };
})(globalThis);
