// Verifies version sync, index.html <-> sw.js APP_SHELL parity, JSON validity, and JS syntax.
// Run locally or in GitHub Actions: node scripts/check-integrity.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const fail = (msg) => errors.push(msg);
// 1. Check APP_VERSION (js/config.js) == CACHE_VERSION (sw.js)
const cfg = readFileSync(path.join(root, "js/config.js"), "utf8");
const sw = readFileSync(path.join(root, "sw.js"), "utf8");
const mCfg = cfg.match(/APP_VERSION\s*=\s*"v(\d+)"/);
const mSw = sw.match(/CACHE_VERSION\s*=\s*'harfs-shell-v(\d+)'/);
if (!mCfg || !mSw) fail("Could not parse APP_VERSION or CACHE_VERSION");
else if (mCfg[1] !== mSw[1]) fail(`Version mismatch: js/config.js is v${mCfg[1]} while sw.js is v${mSw[1]}`);
// 2. Check index.html local assets exist & match sw.js APP_SHELL
const html = readFileSync(path.join(root, "index.html"), "utf8");
const shellMatch = sw.match(/const APP_SHELL\s*=\s*\[([\s\S]*?)\];/);
const shellSet = new Set();
if (!shellMatch) {
  fail("Could not locate APP_SHELL array in sw.js");
} else {
  for (const m of shellMatch[1].matchAll(/['"](\.\/[^'"]+)['"]/g)) {
    const rel = m[1].replace(/^\.\//, "");
    if (!rel) continue;
    shellSet.add(rel);
    if (!existsSync(path.join(root, rel))) fail(`APP_SHELL entry missing on disk: ${rel}`);
  }
}
const htmlAssets = new Set();
for (const m of html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)) {
  const src = m[1].split("?")[0].replace(/^\.\//, "");
  if (!/^https?:\/\//i.test(src)) htmlAssets.add(src);
}
for (const m of html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']/gi)) {
  const href = m[1].split("?")[0].replace(/^\.\//, "");
  if (!/^https?:\/\//i.test(href)) htmlAssets.add(href);
}
for (const asset of htmlAssets) {
  if (!existsSync(path.join(root, asset))) fail(`index.html asset missing on disk: ${asset}`);
  if (!shellSet.has(asset)) fail(`index.html asset missing from sw.js APP_SHELL: ${asset}`);
}
// 3. Validate JSON files
for (const rel of ["data/snapshot.json", "fonts/manifest.json"]) {
  const full = path.join(root, rel);
  if (!existsSync(full)) continue;
  try {
    JSON.parse(readFileSync(full, "utf8"));
  } catch (err) {
    fail(`Invalid JSON in ${rel}: ${err.message}`);
  }
}
// 4. Syntax-check JS / MJS files (excluding vendor minified bundles)
const jsTargets = ["sw.js"];
for (const dir of ["js", "scripts"]) {
  for (const name of readdirSync(path.join(root, dir))) {
    if (name.endsWith(".js") || name.endsWith(".mjs")) jsTargets.push(path.join(dir, name));
  }
}
for (const rel of jsTargets) {
  const res = spawnSync(process.execPath, ["--check", path.join(root, rel)], { encoding: "utf8" });
  if (res.status !== 0) fail(`Syntax error in ${rel}: ${(res.stderr || "").trim()}`);
}
if (errors.length) {
  console.error("HARFS integrity check FAILED:");
  for (const e of errors) console.error(" - " + e);
  process.exit(1);
}
console.log(`HARFS integrity check PASSED (v${mCfg[1]}, ${htmlAssets.size} HTML assets, ${jsTargets.length} JS/MJS files).`);
