/**
 * Single-restaurant installation: the restaurant served by this site is fixed
 * by an environment variable (build-time VITE_RESTAURANT_SLUG, or
 * RESTAURANT_SLUG on the server). No multi-tenant resolution anywhere.
 */
const fromVite = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_RESTAURANT_SLUG;
const fromProcess = typeof process !== "undefined" ? process.env?.["RESTAURANT_SLUG"] : undefined;

export const RESTAURANT_SLUG: string = (fromVite || fromProcess || "pacha-traiteur").trim();
