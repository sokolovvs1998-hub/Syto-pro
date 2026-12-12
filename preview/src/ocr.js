(function (root) {
  "use strict";
  let library;
  function load() {
    library ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./vendor/ocr/tesseract.min.js";
      script.onload = () => resolve(root.Tesseract);
      script.onerror = () => {
        library = null;
        script.remove();
        reject(new Error("ocr-assets"));
      };
      document.head.append(script);
    });
    return library;
  }
  async function create(language, progress) {
    const tesseract = await load();
    const asset = (path) =>
      new URL("./vendor/ocr/" + path, document.baseURI).href;
    const worker = await tesseract.createWorker(
      language === "both"
        ? ["rus", "eng"]
        : [language === "rus" ? "rus" : "eng"],
      1,
      {
        workerPath: asset("worker.min.js"),
        gzip: false, // The packaged model keeps its gzip bytes without a .gz suffix.
        corePath: asset("tesseract-core-lstm.wasm.js"),
        langPath: asset("lang"),
        workerBlobURL: false,
        cacheMethod: "none",
        logger: progress,
      },
    );
    try {
      await worker.setParameters({ tessedit_pageseg_mode: "6" });
      return worker;
    } catch(error) {
      await worker.terminate();
      throw error;
    }
  }
  async function recognize(file, options = {}) {
    if(options.signal?.aborted)throw new Error("cancelled");
    const canvas = await SytoImages.canvasFrom(file, {
      quarterTurns: options.turns || 0,
      contrast: options.contrast,
    });
    if(options.signal?.aborted)throw new Error("cancelled");
    let worker;
    try {
      worker = await create(options.language || "both", options.progress);
      if (options.signal?.aborted) throw new Error("cancelled");
      let cancel;
      const cancellation = new Promise((_, reject) => {
        cancel = () => reject(new Error("cancelled"));
      });
      options.signal?.addEventListener("abort", cancel, { once: true });
      try {
        const result = await Promise.race([
          worker.recognize(canvas),
          cancellation,
        ]);
        return { text: result.data.text, confidence: result.data.confidence };
      } finally {
        options.signal?.removeEventListener("abort", cancel);
      }
    } finally {
      await worker?.terminate();
    }
  }
  root.SytoOCR = { create, recognize };
})(globalThis);
