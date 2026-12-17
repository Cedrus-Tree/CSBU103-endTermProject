const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const src = path.join(__dirname, "..", "public", "game", "index.wasm");
const dst = src + ".br";

if (!fs.existsSync(src)) {
  console.error(`Missing ${src} - export the Godot project for Web first.`);
  process.exit(1);
}

if (fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) {
  console.log("index.wasm.br is up to date.");
  process.exit(0);
}

console.log("Compressing index.wasm with brotli (takes a few minutes)...");
const input = fs.readFileSync(src);
const output = zlib.brotliCompressSync(input, {
  params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: input.length,
  },
});
fs.writeFileSync(dst, output);
console.log(`Done: ${(input.length / 1e6).toFixed(1)} MB -> ${(output.length / 1e6).toFixed(1)} MB`);
