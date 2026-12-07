const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist", "preview");
fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(path.join(root, "preview"), output, { recursive: true });
fs.renameSync(path.join(output, "catalog", "sr28.json.gz"), path.join(output, "catalog", "sr28.bin"));
fs.mkdirSync(path.join(output, "vendor"), { recursive: true });

const zxingDir = path.join(root, "node_modules", "zxing-wasm");
for (const [source, dest] of [
  ["dist/iife/reader/index.js", "zxing.js"],
  ["dist/reader/zxing_reader.wasm", "zxing_reader.wasm"],
  ["LICENSE", "LICENSE-zxing.txt"],
]) {
  fs.copyFileSync(
    path.join(zxingDir, source),
    path.join(output, "vendor", dest),
  );
}
const ocrDir = path.join(output, "vendor", "ocr");
fs.mkdirSync(path.join(ocrDir, "lang"), { recursive: true });
const dependencies = path.join(root, "node_modules");
for (const [source, dest] of [
  ["tesseract.js/dist/tesseract.min.js", "tesseract.min.js"],
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["tesseract.js/LICENSE.md", "LICENSE-tesseract.txt"],
  [
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
    "tesseract-core-lstm.wasm.js",
  ],
  ["tesseract.js-core/LICENSE", "LICENSE-core.txt"],
  ...["eng", "rus"].map((lang) => [
    `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
    `lang/${lang}.traineddata`,
  ]),
]) {
  fs.copyFileSync(path.join(dependencies, source), path.join(ocrDir, dest));
}
const pdfDir = path.join(output, "vendor", "report");
fs.mkdirSync(pdfDir, { recursive: true });
for (const [source, dest] of [
  ["build/pdfmake.min.js", "pdfmake.min.js"],
  ["build/vfs_fonts.js", "vfs_fonts.js"],
  ["LICENSE", "LICENSE-pdfmake.txt"],
]) {
  fs.copyFileSync(path.join(dependencies, "pdfmake", source), path.join(pdfDir, dest));
}
const files = fs
  .readdirSync(output, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    path
      .relative(output, path.join(entry.parentPath || entry.path, entry.name))
      .split(path.sep)
      .join("/"),
  )
  .sort();
const digest = crypto.createHash("sha256");
for (const file of files)
  digest.update(file).update(fs.readFileSync(path.join(output, file)));
const template = fs.readFileSync(
  path.join(__dirname, "sw.template.js"),
  "utf8",
);
digest.update(template);
const hash = digest.digest("hex").slice(0, 16);
fs.writeFileSync(
  path.join(output, "sw.js"),
  template
    .replace("__HASH__", hash)
    .replace("__ASSETS__", JSON.stringify(files.map((file) => "./" + file))),
);
console.log(`dist/preview — ${files.length} files, ${hash}`);
