import { useEffect } from "react";

/**
 * Premium red/cream storefront palette. Applied to the document root (not a
 * scoped wrapper element) because TenantProductModal, TenantOrderDrawer's
 * account-lookup modal, and CategoriesSheet all render through a React/Radix
 * portal straight to document.body -- outside any wrapper div's DOM subtree,
 * where a scoped CSS-variable override would never reach them.
 *
 * This mirrors the same document-level technique src/hooks/useRestaurantTheme.ts
 * already uses for the admin panel, so the pattern isn't new to this codebase.
 * It never touches src/lib/theme.ts or styles.css -- only runtime CSS custom
 * properties, reverted on unmount -- so admin, super-admin, the marketplace
 * and the legacy "/" page keep the platform's default theme whenever a
 * /r/$slug page isn't mounted.
 */
const STOREFRONT_VARS: Record<string, string> = {
  "--background": "#fcfcfc",
  "--foreground": "#323931",
  "--card": "oklch(1 0 0)",
  "--card-foreground": "#323931",
  "--popover": "oklch(1 0 0)",
  "--popover-foreground": "#323931",
  "--primary-foreground": "#323931",
  "--secondary": "#f3d7ac",
  "--secondary-foreground": "#323931",
  "--muted": "#f8ecd7",
  "--muted-foreground": "#6a6f67",
  "--accent": "#f3d7ac",
  "--accent-foreground": "#323931",
  "--border": "#ecdcbf",
  "--input": "#ecdcbf",
};

/** #E53935-family red, used whenever a tenant hasn't set their own primary_color. */
const DEFAULT_STOREFRONT_PRIMARY = "#df994e";

/**
 * `primaryColor` is the tenant's own restaurant_settings.primary_color,
 * already returned publicly by the get_public_menu RPC -- real per-tenant
 * branding on top of the shared premium base, no backend changes needed.
 */
export function useStorefrontTheme(primaryColor?: string | null): void {
  useEffect(() => {
    const root = document.documentElement.style;
    const previous: Record<string, string> = {};

    for (const key of [...Object.keys(STOREFRONT_VARS), "--primary", "--ring"]) {
      previous[key] = root.getPropertyValue(key);
    }

    for (const [key, value] of Object.entries(STOREFRONT_VARS)) {
      root.setProperty(key, value);
    }
    const primary = primaryColor || DEFAULT_STOREFRONT_PRIMARY;
    root.setProperty("--primary", primary);
    root.setProperty("--ring", primary);

    return () => {
      for (const [key, value] of Object.entries(previous)) {
        if (value) root.setProperty(key, value);
        else root.removeProperty(key);
      }
    };
  }, [primaryColor]);
}
