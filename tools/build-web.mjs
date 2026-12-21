#!/usr/bin/env node
// Builds the rpi Web demo page from the unmodified rpi-web frontend.
//
// The page IS the real frontend (React + Vite), built from a pinned commit of
// pi-rust/rpi-extension. No file under src/ is edited. Two build-time hooks make
// it work as a static demo on GitHub Pages:
//   1. a Vite plugin rewrites the root-absolute "/api/v1…" string literals onto
//      the page's own base path, so the demo Service Worker (same scope) can
//      intercept them;
//   2. index.html gains one inline script that registers that worker, which
//      answers the API with scripted placeholder data.
//
// usage: node tools/build-web.mjs [--ref rpi-web-v0.2.5-preview] [--repo <rpi-extension checkout>]
//                               [--out web/] [--base /rpi-ui-demo]
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const REF = arg("--ref", "rpi-web-v0.2.5-preview");
const REPO = resolve(arg("--repo", process.env.RPI_EXTENSION_REPO ?? join(process.env.HOME, "work-rpi-ext")));
const WORK = resolve(arg("--work", join(here, "..", ".build-web")));
const OUT = resolve(arg("--out", join(here, "..", "web")));
const BASE = "/" + arg("--base", "rpi-ui-demo").replace(/^\/|\/$/g, "");
const PKG = "packages/rpi-web";
const API = `${BASE}/web/api/v1`;

const git = (...a) => execFileSync("git", ["-C", REPO, ...a], { maxBuffer: 96 << 20 });
const commit = git("rev-parse", REF).toString().trim();
const crateToml = git("show", `${commit}:${PKG}/Cargo.toml`).toString();
const version = /^version\s*=\s*"([^"]+)"/m.exec(crateToml)?.[1] ?? "";
console.log(`rpi-extension ${REF} @ ${commit.slice(0, 10)} · rpi-web ${version || "?"}`);

rmSync(WORK, { recursive: true, force: true });
const frontend = join(WORK, "repo", PKG, "frontend");
mkdirSync(dirname(frontend), { recursive: true });
execFileSync("tar", ["-x", "-C", join(WORK, "repo")], { input: git("archive", commit, PKG) });
writeFileSync(join(frontend, "..", "Cargo.toml"), crateToml);
// Exact lockfile deps. Reuse a complete checkout's node_modules when present.
const shared = join(REPO, PKG, "frontend", "node_modules");
if (!existsSync(join(frontend, "node_modules"))) {
  if (existsSync(join(shared, ".bin", "vite"))) cpSync(shared, join(frontend, "node_modules"), { recursive: true });
  else execFileSync("npm", ["ci", "--no-audit", "--no-fund"], { cwd: frontend, stdio: "inherit" });
}

const htmlPath = join(frontend, "index.html");
const html = readFileSync(htmlPath, "utf8");
writeFileSync(htmlPath, html.replace("<head>", `<head><script>(${registerWorker.toString()})(${JSON.stringify(BASE)});</script>`));
// The Vite config is a separate file so no quoting games are needed.
const pluginFile = join(here, "vite-demo-plugin.mjs");
execFileSync("cp", [pluginFile, join(frontend, "vite-demo-plugin.mjs")]);
writeFileSync(join(frontend, "vite.demo.config.mjs"), [
  'import { defineConfig } from "vite";',
  'import react from "@vitejs/plugin-react";',
  'import { apiBase } from "./vite-demo-plugin.mjs";',
  "export default defineConfig({",
  '  base: "./",',
  `  define: { __RPI_WEB_VERSION__: ${JSON.stringify(JSON.stringify(version))} },`,
  `  plugins: [react(), apiBase(${JSON.stringify(API)})],`,
  `  build: { outDir: ${JSON.stringify(OUT)}, emptyOutDir: false, sourcemap: false },`,
  "});",
  "",
].join("\n"));
mkdirSync(OUT, { recursive: true });
execFileSync(join(frontend, "node_modules", ".bin", "vite"), ["build", "--config", join(frontend, "vite.demo.config.mjs")], { cwd: frontend, stdio: "inherit", env: { ...process.env, NODE_PATH: join(frontend, "node_modules") } });
writeFileSync(join(OUT, "BUILD.json"), JSON.stringify({ repository: "https://github.com/pi-rust/rpi-extension", license: "MIT", commit, ref: REF, package: PKG, version, base: BASE, builtAt: new Date().toISOString() }, null, 2) + "\n");
deferEntryUntilWorkerReady(OUT);
console.log(`built → ${OUT}`);

function registerWorker(base) {
  if (!("serviceWorker" in navigator)) { window.__rpiSwReady = Promise.resolve(false); return; }
  // The app must not issue its first API call until this page is controlled by
  // the worker, otherwise that request reaches GitHub Pages and 404s. Register
  // immediately (not on load); on the first visit wait for the worker to claim
  // the page and reload once so the app boots under worker control.
  window.__rpiSwReady = (async () => {
    try {
      await navigator.serviceWorker.register(base + "/web/demo-sw.js", { scope: base + "/web/" });
      if (navigator.serviceWorker.controller) return true;
      const claimed = await Promise.race([
        new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(true), { once: true })),
        new Promise((resolve) => setTimeout(() => resolve(false), 5000)),
      ]);
      if (claimed) { location.reload(); return new Promise(() => {}); }
      return false;
    } catch { return false; }
  })();
}

// The built index.html loads the app with a classic <script type=module src=…>.
// Turn that into an inline module that awaits worker readiness, then imports the
// same entry chunk. The chunk name is produced by Vite, so read it back.
function deferEntryUntilWorkerReady(outDir) {
  const indexPath = join(outDir, "index.html");
  const html = readFileSync(indexPath, "utf8");
  const m = /<script type="module" crossorigin src="(\.\/assets\/[^"]+)"><\/script>/.exec(html);
  if (!m) throw new Error("entry module script not found in " + indexPath);
  const entry = m[1];
  const deferred = `<script type="module">await (window.__rpiSwReady ?? Promise.resolve());await import(${JSON.stringify(entry)});</script>`;
  writeFileSync(indexPath, html.replace(m[0], deferred));
}
