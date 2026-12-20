// Build-time hook for the rpi Web demo (see tools/build-web.mjs).
//
// The upstream frontend addresses its API with root-absolute "/api/v1…" string
// literals because the extension serves the app from "/". On GitHub Pages the
// demo lives under "/rpi-ui-demo/web/", where a Service Worker of that scope
// cannot see root-absolute requests. This plugin rewrites that one prefix onto
// the demo's own path. Nothing else in src/ is touched.
export function apiBase(api) {
  return {
    name: "rpi-demo-api-base",
    enforce: "pre",
    apply: "build",
    transform(code, id) {
      if (id.includes("node_modules") || !/\.[jt]sx?$/.test(id)) return null;
      // `"/api/v1…"` keeps its own closing quote; only the prefix moves.
      const next = code.split("/api/v1").join(api);
      return next === code ? null : { code: next, map: null };
    },
  };
}
