import type { CapacitorConfig } from "@capacitor/cli";

// `webDir` points at an empty placeholder (`www/`), not a real build output.
// This app is server-rendered (TanStack Start on Nitro's `node-server`
// preset -- confirmed: `.output/public` has no index.html, and `dist/` only
// contains vite-plugin-pwa's own leftover sw.js/workbox files, neither is a
// self-contained static site Capacitor could bundle offline). Instead, the
// WebView loads the real production site directly via `server.url` below --
// the standard Capacitor pattern for wrapping an existing server-rendered
// web app, and the only option that requires zero changes to the existing
// Vite/Nitro build pipeline.
const config: CapacitorConfig = {
  appId: "com.pachatraiteur.app",
  appName: "Pacha traiteur",
  webDir: "www",
  server: {
    url: "https://pacha-traiteur.mahamabadridine.workers.dev",
    // Site is served over HTTPS already; no cleartext traffic needed.
    cleartext: false,
  },
};

export default config;
