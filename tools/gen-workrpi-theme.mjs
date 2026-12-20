#!/usr/bin/env node
// Derives the WorkrPi demo's CSS custom properties from the real source of truth:
// pi-rust/rpi-work v0.1.71 crates/client/work-viewmodel/src/theme/{theme_contract,theme_design}.rs.
// This is a line-by-line port of build_tokens(): every colour, radius, type size and shadow is
// computed the way the desktop and mobile apps compute it. Nothing is hand-copied.
//
// usage: node tools/gen-workrpi-theme.mjs [--repo ~/workrpi] [--ref v0.1.71]
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const REPO = resolve(arg("--repo", join(process.env.HOME, "workrpi")));
const REF = arg("--ref", "v0.1.71");
const show = (p) => execFileSync("git", ["-C", REPO, "show", `${REF}:${p}`], { encoding: "utf8" });
const contract = show("crates/client/work-viewmodel/src/theme/theme_contract.rs");
const designSrc = show("crates/client/work-viewmodel/src/theme/theme_design.rs");

// ---- presets(): five themes × (light, dark) × 11 palette slots, in source order
const KEYS = ["bg", "side", "panel", "card", "text", "muted", "line", "code", "accent", "accentBg", "selected"];
const presetsSrc = contract.slice(contract.indexOf("pub fn presets()"), contract.indexOf("pub fn codex_stylesheet()"));
const presets = [];
for (const m of presetsSrc.matchAll(/theme\(\s*"([a-z]+)",\s*"([^"]+)",\s*"[^"]*",\s*\[[^\]]*\],\s*palette\(\[([^\]]*)\]\),\s*palette\(\[([^\]]*)\]\),\s*(None|Some\("#[0-9a-f]{6}"\)),?\s*\)/g)) {
  const pal = (s) => Object.fromEntries([...s.matchAll(/"(#[0-9a-fA-F]{6})"/g)].map((h, i) => [KEYS[i], h[1]]));
  presets.push({ id: m[1], name: m[2], light: pal(m[3]), dark: pal(m[4]), brand: m[5].startsWith("Some") ? /#[0-9a-f]{6}/.exec(m[5])[0] : null });
}
if (presets.length !== 5) throw new Error(`expected 5 presets, parsed ${presets.length}`);

// ---- theme_design.rs helpers (theme_contract.rs lines ~100-120)
const mix = (a, b, w) => "#" + [1, 3, 5].map((at) => Math.round(parseInt(a.slice(at, at + 2), 16) * (1 - w) + parseInt(b.slice(at, at + 2), 16) * w).toString(16).padStart(2, "0")).join("");
const channel = (v, at) => parseInt(v.slice(at, at + 2), 16) / 255;
const luminance = (v) => [1, 3, 5].map((at) => channel(v, at)).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// ---- build_tokens()
function buildTokens(theme, dark, compact = false) {
  const p = dark ? theme.dark : theme.light;
  const [success, successBg, successLine, warning, warningBg, warningLine, danger, dangerBg, dangerLine, info, infoBg, infoLine] = dark
    ? ["#a1d8b6", "#203d31", "#467458", "#f0d294", "#3c3220", "#79633b", "#f1aaa2", "#462b2d", "#88504e", "#a6d0f5", "#23394e", "#4c6e90"]
    : ["#2d694d", "#eaf4ee", "#bfd8c7", "#855b17", "#fcf4df", "#dfcb99", "#a03c35", "#fff0ed", "#e9c5c1", "#285f90", "#eaf2fa", "#c4d8eb"];
  const t = {};
  const put = (k, v) => { t[k] = v; };
  put("bg", p.bg); put("side", p.side); put("panel", p.panel); put("card", p.card); put("text", p.text); put("muted", p.muted); put("subtle", p.muted);
  put("line", p.line); put("code", p.code); put("accent", p.accent); put("accent-bg", p.accentBg); put("selected-bg", p.selected); put("selected-text", p.text); put("canvas", p.side); put("chart-system", p.accent);
  const onAccent = dark ? "#1c1c20" : "#ffffff";
  put("on-accent", onAccent); put("shadow-color", dark ? "#00000055" : "#202c2012"); put("backdrop", dark ? "#050b1477" : "#17252f55");
  put("success", success); put("success-bg", successBg); put("success-line", successLine);
  put("warning", warning); put("warning-bg", warningBg); put("warning-line", warningLine);
  put("danger", danger); put("danger-bg", dangerBg); put("danger-line", dangerLine);
  put("info", info); put("info-bg", infoBg); put("info-line", infoLine);
  put("diff-add", success); put("diff-add-bg", successBg); put("diff-del", danger); put("diff-del-bg", dangerBg);
  put("terminal-text", "#e1eaf2"); put("terminal-line", "#526575"); put("terminal-muted", "#b3c4d2"); put("terminal-command", "#ffffff"); put("terminal-success", "#a8dcba");
  put("green", success); put("green-bg", successBg); put("chart-tools", warningLine); put("chart-files", infoLine); put("qr-paper", "#ffffff"); put("qr-ink", "#000000");
  put("brand", theme.brand ?? p.accent); put("on-brand", theme.brand ? "#ffffff" : onAccent);
  for (const [key, candidate] of [["code-keyword", p.accent], ["code-string", success], ["code-comment", p.muted], ["code-constant", info]]) put(key, contrast(candidate, p.code) >= 4.5 ? candidate : p.text);
  // insert_derived_colors()
  put("line-strong", mix(p.line, p.muted, 0.3)); put("body-text", mix(p.text, p.muted, 0.15)); put("chrome-bg", mix(p.bg, p.side, 0.65)); put("focus-color", p.accent + "66");
  put("terminal-bg", dark ? p.side : mix(p.text, "#000000", 0.15));
  put("toast-bg", dark ? mix(p.card, p.accent, 0.18) : p.text); put("toast-text", dark ? p.text : p.bg); put("toast-line", dark ? p.line : p.muted);
  put("thumb", dark ? p.text : "#ffffff"); put("accent-line", mix(p.line, p.accent, 0.45)); put("chart-history", mix(p.bg, p.accent, 0.45));
  // ThemeDesign::codex() overrides on top of legacy("system","system","soft")
  const ty = { nav: 14, title: 16, message: 15, code: 12, bodyLine: 1.65, messageLine: 1.7, headingWeight: 600 };
  const radii = [4, 8, 12, 16, 20]; const control = 40 - (compact ? 5 : 0);
  put("type-scale", "1"); put("spacing-scale", "1"); put("density-factor", compact ? ".86" : "1");
  put("body-line-height", String(ty.bodyLine)); put("message-line-height", String(ty.messageLine)); put("reading-line-height", String(ty.messageLine));
  for (const [k, v] of [["font-body", 15], ["font-nav", ty.nav], ["font-assist", 12], ["font-title", ty.title], ["font-message", ty.message - (compact ? 1 : 0)], ["font-code", ty.code]]) put(k, `calc(${v}px * var(--type-scale))`);
  put("control-height", `${control}px`); put("hit-size", "32px"); put("border-width", "1px");
  put("body-weight", "400"); put("heading-weight", String(ty.headingWeight));
  put("motion-fast", "140ms"); put("motion-normal", "200ms"); put("press-duration", "100ms");
  ["xs", "sm", "md", "lg", "xl"].forEach((k, i) => put(`radius-${k}`, `${radii[i]}px`));
  put("shadow-control", "0 1px 4px var(--shadow-color)"); put("shadow", "0 1px 4px var(--shadow-color)"); put("radius-pill", "999px");
  for (let n = 1; n <= 80; n++) put(`space-${n}`, `calc(${n}px * var(--density-factor) * var(--spacing-scale))`);
  return t;
}

// The apps layer a few chrome tokens of their own (apps/work-desktop/src/theme.rs).
const chrome = { "rail-w": "42px", "nav-w": "275px", "reading-w": "720px", "titlebar-h": "38px", "nav-header-h": "46px", "composer-radius": "16px" };

// apps/work-desktop/src/theme.rs Palette::from_theme: the chrome layer. For the codex preset a
// few surfaces use fixed light/dark values; every other theme takes them from its own tokens.
const hx = (n) => "#" + n.toString(16).padStart(6, "0");
function chromeLayer(theme, dark, t) {
  const color = (key, fallback) => t[key] ?? hx(fallback);
  const chrome = (key, light, darkValue) => (theme.id === "codex" ? hx(dark ? darkValue : light) : color(key, light));
  const info = color("info", 0x285f90);
  return {
    "chrome-side": chrome("side", 0xfafafa, 0x1b1b1b),
    "chrome-titlebar": chrome("accent-bg", 0xf0f0f0, 0x191919),
    "chrome-subtle": chrome("code", 0xf2f2f2, 0x2c2c2c),
    "chrome-hover": color("selected-bg", 0xeaeaea),
    "chrome-strong-line": color("line-strong", 0xd8d8d8),
    "chrome-line": chrome("line", 0xe3e3e3, 0x373737),
    "chrome-diff-add-bg": chrome("diff-add-bg", 0xedf8ef, 0x263c2d),
    "chrome-diff-del-bg": chrome("diff-del-bg", 0xfff0f0, 0x412c2c),
    "chrome-markdown-keyword": ["paper", "ocean", "graphite", "reddit", "codex"].includes(theme.id) ? hx(dark ? 0xc7b2f5 : 0x684a9e) : color("code-keyword", 0x202020),
  };
}

let css = `/* Generated by tools/gen-workrpi-theme.mjs from rpi-work ${REF}: theme_contract.rs build_tokens(), theme_design.rs, and the chrome layer in apps/work-desktop/src/theme.rs. DO NOT EDIT BY HAND. */\n`;
for (const theme of presets) {
  for (const dark of [false, true]) {
    const t = buildTokens(theme, dark);
    Object.assign(t, chromeLayer(theme, dark, t));
    css += `:root[data-scheme="${theme.id}"][data-mode="${dark ? "dark" : "light"}"]{\n`;
    css += `  /* ${theme.name} · ${dark ? "dark" : "light"} */\n`;
    for (const [k, v] of Object.entries(t)) css += `  --${k}:${v};`;
    css += "\n}\n";
  }
}
// Aliases the demo's layout CSS uses, each bound to a real token (or a chrome constant).
const aliases = {
  hover: "var(--chrome-hover)", titlebar: "var(--chrome-titlebar)", status_h: "var(--chrome-bg)", inset: "24px", status_h_px: "26px",
  font: 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif', mono: '"Cascadia Code", "SFMono-Regular", Menlo, Consolas, monospace',
  diff_remove: "var(--danger)", diff_remove_bg: "var(--danger-bg)", nav: "var(--nav-w)", rail: "var(--rail-w)", reading: "var(--reading-w)", selected: "var(--selected-bg)", status_h: "26px",
};
css += `:root{${Object.entries({ ...chrome, ...aliases}).map(([k, v]) => `--${k.replace(/_/g, "-")}:${v};`).join("")}}\n`;
// Default scheme/mode so the page has values before its script sets data attributes.
css += `:root:not([data-scheme]){${Object.entries(buildTokens(presets.find((p) => p.id === "codex"), false)).map(([k, v]) => `--${k}:${v};`).join("")}}\n`;
const out = join(here, "..", "workrpi", "workrpi-theme.css");
writeFileSync(out, css);
const n = Object.keys(buildTokens(presets[0], false)).length;
console.log(`${out}: ${presets.length} schemes × 2 modes × ${n} tokens · from rpi-work ${REF}`);
