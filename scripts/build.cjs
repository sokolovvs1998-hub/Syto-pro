const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist", "preview");
fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(path.join(root, "preview"), output, { recursive: true });
fs.mkdirSync(path.join(output, "vendor"), { recursive: true });

const zxingDir = path.dirname(require.resolve("@zxing/library/package.json"));
for (const [source, dest] of [
  ["umd/index.min.js", "zxing.js"],
  ["LICENSE", "LICENSE-zxing.txt"],
]) {
  fs.copyFileSync(
    path.join(zxingDir, source),
    path.join(output, "vendor", dest),
  );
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
