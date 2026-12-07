/**
 * Live, client-side PWA/Service-Worker health check.
 *
 * This codebase has no server-function convention (no `createServerFn`, no
 * Nitro API routes under src/routes/api/ -- confirmed by search) to run a
 * server-side self-fetch, so this check runs from the Super Admin's own
 * browser when the PWA Health page loads. That is still real, live data --
 * not a mock -- it just reflects what THIS browser session currently
 * observes, exactly the same way a developer manually curling the site would
 * have diagnosed the original bug this check targets (see below).
 *
 * Core diagnostic (asset mismatch): a browser that already installed a
 * Service Worker from a PREVIOUS deployment has that old SW's Workbox
 * precache sitting in Cache Storage, listing asset URLs (e.g.
 * assets/index-BnkRa17K.js) from that old build. If the new deployment no
 * longer ships that file (Vite hashes changed), any attempt to serve it from
 * that stale precache -- or the browser trying to install what looks like a
 * "new" SW referencing chunks that no longer exist -- fails. This function
 * reproduces that exact diagnosis live: it reads whatever this browser's
 * installed Service Worker actually precached (Cache Storage), then asks the
 * server (HEAD request) whether each of those assets still exists. Any 404
 * is the live equivalent of scripts/verify-sw.mjs's build-time check, run
 * against what THIS browser is stuck on instead of the latest build output.
 */
import type { HealthAlert, Metric } from "./types";

export interface ServiceWorkerStatus {
  registered: boolean;
  scriptURL: string | null;
  waiting: boolean;
  state: string | null;
}

export interface ManifestStatus {
  valid: boolean;
  name: string | null;
  iconCount: number;
  issues: string[];
}

export interface AssetMismatchResult {
  checkedCount: number;
  missingAssets: string[];
  cacheNames: string[];
}

export interface PwaHealthResult {
  serviceWorker: Metric<ServiceWorkerStatus>;
  manifest: Metric<ManifestStatus>;
  offlineFallback: Metric<{ available: boolean }>;
  assetMismatch: Metric<AssetMismatchResult>;
  alerts: HealthAlert[];
}

async function checkServiceWorker(): Promise<Metric<ServiceWorkerStatus>> {
  if (!("serviceWorker" in navigator)) {
    return { available: false, reason: "Service Worker API not supported in this browser." };
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    return {
      available: true,
      value: {
        registered: Boolean(registration),
        scriptURL: registration?.active?.scriptURL ?? null,
        waiting: Boolean(registration?.waiting),
        state: registration?.active?.state ?? null,
      },
    };
  } catch (err) {
    return { available: false, reason: `Service Worker lookup failed: ${String(err)}` };
  }
}

async function checkManifest(): Promise<Metric<ManifestStatus>> {
  try {
    const res = await fetch("/manifest.webmanifest", { cache: "no-store" });
    if (!res.ok) return { available: false, reason: `manifest.webmanifest returned HTTP ${res.status}` };
    const manifest = await res.json();
    const issues: string[] = [];
    if (!manifest.name) issues.push("Missing `name`");
    if (!manifest.start_url) issues.push("Missing `start_url`");
    if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
      issues.push("No icons declared");
    }
    if (!manifest.display) issues.push("Missing `display` mode");
    return {
      available: true,
      value: {
        valid: issues.length === 0,
        name: manifest.name ?? null,
        iconCount: Array.isArray(manifest.icons) ? manifest.icons.length : 0,
        issues,
      },
    };
  } catch (err) {
    return { available: false, reason: `manifest.webmanifest fetch failed: ${String(err)}` };
  }
}

async function checkOfflineFallback(): Promise<Metric<{ available: boolean }>> {
  try {
    const res = await fetch("/offline.html", { method: "HEAD", cache: "no-store" });
    return { available: true, value: { available: res.ok } };
  } catch (err) {
    return { available: false, reason: `offline.html fetch failed: ${String(err)}` };
  }
}

async function checkAssetMismatch(): Promise<Metric<AssetMismatchResult>> {
  if (!("caches" in window)) {
    return { available: false, reason: "Cache Storage API not available in this browser." };
  }
  try {
    const allCacheNames = await caches.keys();
    const precacheNames = allCacheNames.filter((name) => /precache/i.test(name));
    if (precacheNames.length === 0) {
      return {
        available: false,
        reason: "No Workbox precache found in this browser — Service Worker not yet installed here.",
      };
    }

    const assetPaths = new Set<string>();
    for (const name of precacheNames) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      for (const request of requests) {
        const { pathname } = new URL(request.url);
        if (pathname.startsWith("/assets/")) assetPaths.add(pathname);
      }
    }

    const missing: string[] = [];
    await Promise.all(
      [...assetPaths].map(async (path) => {
        try {
          const res = await fetch(path, { method: "HEAD", cache: "no-store" });
          if (!res.ok) missing.push(path);
        } catch {
          missing.push(path);
        }
      }),
    );

    return {
      available: true,
      value: { checkedCount: assetPaths.size, missingAssets: missing, cacheNames: precacheNames },
    };
  } catch (err) {
    return { available: false, reason: `Cache Storage inspection failed: ${String(err)}` };
  }
}

export async function runPwaHealthCheck(): Promise<PwaHealthResult> {
  const [serviceWorker, manifest, offlineFallback, assetMismatch] = await Promise.all([
    checkServiceWorker(),
    checkManifest(),
    checkOfflineFallback(),
    checkAssetMismatch(),
  ]);

  const alerts: HealthAlert[] = [];
  if (assetMismatch.available && assetMismatch.value.missingAssets.length > 0) {
    alerts.push({
      id: "pwa-asset-mismatch",
      severity: "critical",
      title: "🔴 SERVICE WORKER ASSET MISMATCH",
      description: `This browser's installed Service Worker references ${assetMismatch.value.missingAssets.length} asset(s) that no longer exist on the server: ${assetMismatch.value.missingAssets.join(", ")}.`,
      section: "pwa",
      to: "/super-admin/system-health/pwa",
    });
  }
  if (manifest.available && !manifest.value.valid) {
    alerts.push({
      id: "pwa-manifest-invalid",
      severity: "medium",
      title: "PWA manifest incomplete",
      description: manifest.value.issues.join("; "),
      section: "pwa",
      to: "/super-admin/system-health/pwa",
    });
  }
  if (offlineFallback.available && !offlineFallback.value.available) {
    alerts.push({
      id: "pwa-offline-missing",
      severity: "medium",
      title: "Offline fallback page unreachable",
      description: "/offline.html did not respond successfully.",
      section: "pwa",
      to: "/super-admin/system-health/pwa",
    });
  }

  return { serviceWorker, manifest, offlineFallback, assetMismatch, alerts };
}

/** Score contribution for this category (see systemHealth.ts). Returns unavailable only when NOTHING could be checked at all. */
export function scorePwaHealth(result: PwaHealthResult): Metric<number> {
  const checks = [result.serviceWorker, result.manifest, result.offlineFallback, result.assetMismatch];
  if (checks.every((c) => !c.available)) {
    return { available: false, reason: "No PWA checks could run in this browser." };
  }
  let score = 100;
  if (result.assetMismatch.available && result.assetMismatch.value.missingAssets.length > 0) score -= 60;
  if (result.manifest.available && !result.manifest.value.valid) score -= 20;
  if (result.offlineFallback.available && !result.offlineFallback.value.available) score -= 15;
  if (result.serviceWorker.available && !result.serviceWorker.value.registered) score -= 5;
  return { available: true, value: Math.max(0, score) };
}
