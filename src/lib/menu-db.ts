import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FALLBACK_IMAGES, type MenuItem, type ProductOptionGroup, type ProductPromotion } from "@/data/menu";
import type { RestaurantAvailability } from "@/lib/businessHours";

export type DbCategory = {
  id: string;
  label: string;
  position: number;
  image_path?: string | null;
};

export type DbMenuItem = {
  id: string;
  slug: string;
  category_id: string | null;
  name: string;
  subtitle: string | null;
  description: string;
  price: number | null;
  image_path: string | null;
  available: boolean;
  daily: boolean;
  featured?: boolean;
  position: number;
  prep_time_minutes: number | null;
  promotion?: ProductPromotion | null;
  option_groups?: ProductOptionGroup[];
};

export type PublicRestaurant = {
  id: string;
  name: string;
  /** Registered/legal business name, distinct from the tenant's display `name` -- used by SEO structured data when present, never shown in the UI. */
  legal_name: string | null;
  slug: string;
  phone: string | null;
  whatsapp_phone: string | null;
  email: string | null;
  address: string | null;
  commune: string | null;
  city: string | null;
  country_code: string | null;
  currency: string | null;
  timezone: string | null;
  logo_url: string | null;
  cover_url: string | null;
  favicon_url: string | null;
  /** Used client-side only for a live delivery-distance preview (see deliveryPricing.ts) -- create_order independently re-reads these same columns server-side, so a tampered client value can never change what's billed. Null when the tenant hasn't configured a position yet. */
  lat: number | null;
  lng: number | null;
  /** Used as the sitemap/structured-data lastmod signal -- never shown in the UI. */
  updated_at: string | null;
  /** Explicit, human-set test/diagnostic flag (never inferred from slug/name) -- already excluded from get_public_sitemap_index(), and used by src/lib/seo.ts's buildTenantHeadMeta to render `noindex` on the tenant's own page as defense in depth. */
  is_test: boolean;
};

export type OpeningHoursSpec = Record<string, { open: string; close: string; closed?: boolean } | null>;

export type AboutHighlight = {
  icon: string;
  title: string;
  description: string;
};

/**
 * "Notre histoire" storefront section -- 100% tenant-authored, stored as
 * one jsonb blob on restaurant_settings (see the tenant_about_section
 * migration). Every field is optional: a tenant who hasn't configured this
 * yet gets back `{}` from get_public_menu, and the public section (see
 * TenantAboutSection) renders nothing at all rather than inventing content.
 */
export type AboutSection = {
  enabled?: boolean;
  eyebrow?: string;
  title?: string;
  description?: string;
  secondary_description?: string;
  signature?: string;
  cta_label?: string;
  chef_name?: string;
  chef_role?: string;
  chef_message?: string;
  main_image_url?: string | null;
  highlights?: AboutHighlight[];
};

export type PublicRestaurantSettings = {
  description: string | null;
  /** Short marketing tagline/slogan -- optional, distinct from `description`. Used by the SEO module in the schema.org `slogan` property and, when set, prepended to the default title. */
  tagline: string | null;
  opening_hours: OpeningHoursSpec | null;
  delivery_enabled: boolean | null;
  pickup_enabled: boolean | null;
  dine_in_enabled: boolean | null;
  reservation_enabled: boolean | null;
  whatsapp_message_template: string | null;
  social_links: Record<string, string> | null;
  /** Already returned by get_public_menu; lets the storefront apply the tenant's own brand color. */
  primary_color: string | null;
  /** Flat citywide fee (already in get_public_menu's payload) -- shown as a preview in the cart; the authoritative charge is still always computed server-side by create_order. */
  delivery_fee: number | null;
  /** Applied instead of the distance-based fee (never 0) when either endpoint's GPS coordinates are unavailable -- see create_order's fallback branch. Defaults to 1500 FCFA per tenant, but is stored per-restaurant so it can be tuned later without a code change. */
  delivery_fee_fallback: number | null;
  minimum_order: number | null;
  /** SEO overrides -- all optional, the SEO module (@/lib/seo) falls back to name/description/logo_url when null. */
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
  seo_og_image_url: string | null;
  google_site_verification: string | null;
  bing_site_verification: string | null;
  /** Architecture placeholder for a future custom-domain feature -- not yet wired to any request routing. When set, the SEO module treats it as the tenant's canonical origin. */
  custom_domain: string | null;
  /** Only ever present when the tenant has enabled Meta Pixel (get_public_menu omits it entirely otherwise) -- see useMetaPixel. */
  meta_pixel_id: string | null;
  /** "Notre histoire" section -- see AboutSection. Always present as at least `{}` (the column's own default), never null. */
  about_section: AboutSection;
};

/** Public weekly opening-hours row -- day_of_week follows JS Date.getDay() (0 = Sunday). */
export type PublicBusinessHoursEntry = {
  day_of_week: number;
  is_open: boolean;
  opening_time: string | null;
  closing_time: string | null;
};

export type MenuData = {
  restaurant: PublicRestaurant | null;
  settings: PublicRestaurantSettings | null;
  availability: RestaurantAvailability | null;
  businessHours: PublicBusinessHoursEntry[];
  categories: DbCategory[];
  rows: DbMenuItem[];
  items: MenuItem[];
};

export const MENU_BUCKET = "menu-images";

export function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

type PublicMenuRow = {
  restaurant: PublicRestaurant | null;
  settings: PublicRestaurantSettings | null;
  availability?: RestaurantAvailability | null;
  business_hours?: PublicBusinessHoursEntry[];
  categories: Array<{
    id: string;
    name: string;
    label: string;
    image_path?: string | null;
    sort_order: number | null;
    position?: number | null;
  }>;
  products: Array<{
    id: string;
    slug: string;
    category_id: string | null;
    name: string;
    subtitle: string | null;
    description: string;
    price: number | null;
    image_path: string | null;
    is_available: boolean;
    available?: boolean | null;
    is_daily_menu: boolean;
    daily?: boolean | null;
    is_featured?: boolean | null;
    sort_order: number | null;
    position?: number | null;
    prep_time_minutes?: number | null;
    promotion?: ProductPromotion | null;
    option_groups?: ProductOptionGroup[];
  }>;
};

/**
 * Fetches the public menu for a single restaurant, identified by its slug.
 * `slug` is required on purpose: this is shared multi-tenant logic and must
 * never silently fall back to a specific tenant (e.g. "le-restaurant").
 */
export async function fetchMenuData(slug: string): Promise<MenuData> {
  const { data, error } = await supabase.rpc("get_public_menu", { p_slug: slug });
  if (error) throw error;
  const payload = data as PublicMenuRow | null;
  const cats = (payload?.categories ?? []).map((cat) => ({
    id: cat.id,
    label: cat.label ?? cat.name,
    position: cat.position ?? cat.sort_order ?? 0,
    image_path: cat.image_path ?? null,
  }));
  const list = (payload?.products ?? []).map((row) => ({
    ...row,
    available: row.available ?? row.is_available,
    daily: row.daily ?? row.is_daily_menu,
    featured: row.is_featured ?? false,
    position: row.position ?? row.sort_order ?? 0,
    prep_time_minutes: row.prep_time_minutes ?? null,
  })) as DbMenuItem[];

  const items: MenuItem[] = list.map((row) => ({
    id: row.id,
    name: row.name,
    subtitle: row.subtitle ?? undefined,
    description: row.description,
    price: row.price === null ? null : Number(row.price),
    image: row.image_path ? supabase.storage.from(MENU_BUCKET).getPublicUrl(row.image_path).data.publicUrl : FALLBACK_IMAGES[row.slug],
    category: slugify(cats.find((c) => c.id === row.category_id)?.label ?? "plats"),
    available: row.available,
    daily: row.daily,
    featured: row.featured ?? false,
    promotion: row.promotion ?? null,
    optionGroups: row.option_groups ?? [],
    prepTimeMinutes: row.prep_time_minutes,
  }));

  return {
    restaurant: payload?.restaurant ?? null,
    settings: payload?.settings ?? null,
    availability: payload?.availability ?? null,
    businessHours: payload?.business_hours ?? [],
    categories: cats,
    rows: list,
    items,
  };
}

export function useMenuData(slug: string) {
  return useQuery({
    queryKey: ["menu-data", slug],
    queryFn: () => fetchMenuData(slug),
    staleTime: 60_000,
    enabled: Boolean(slug),
  });
}

export type DbRestaurant = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  cover_url: string | null;
  address: string | null;
  commune: string | null;
  city: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  email: string | null;
  is_public: boolean;
  timezone: string;
  currency: string;
};

export type AdminMenuData = {
  restaurant: DbRestaurant | null;
  categories: DbCategory[];
  rows: DbMenuItem[];
};

export async function fetchAdminMenuData(restaurantId: string): Promise<AdminMenuData> {
  const [{ data: restaurant, error: restaurantError }, { data: categoriesData, error: categoriesError }, { data: productsData, error: productsError }] =
    await Promise.all([
      supabase
        .from("restaurants")
        .select("id,name,slug,logo_url,cover_url,address,commune,city,phone,whatsapp_phone,email,is_public,timezone,currency")
        .eq("id", restaurantId)
        .maybeSingle(),
      supabase
        .from("restaurant_categories")
        .select("id,name,sort_order,image_path")
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("restaurant_products")
        .select("id,slug,category_id,name,subtitle,description,price,image_path,is_available,is_daily_menu,sort_order,prep_time_minutes")
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true }),
    ]);

  if (restaurantError) throw restaurantError;
  if (categoriesError) throw categoriesError;
  if (productsError) throw productsError;

  const categories: DbCategory[] = (categoriesData ?? []).map((cat) => ({
    id: cat.id,
    label: cat.name,
    position: cat.sort_order ?? 0,
    image_path: (cat as { image_path?: string | null }).image_path ?? null,
  }));

  const rows: DbMenuItem[] = (productsData ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    category_id: row.category_id,
    name: row.name,
    subtitle: row.subtitle,
    description: row.description ?? "",
    price: row.price === null ? null : Number(row.price),
    image_path: row.image_path,
    available: row.is_available,
    daily: row.is_daily_menu,
    position: row.sort_order ?? 0,
    prep_time_minutes: row.prep_time_minutes,
  }));

  return {
    restaurant: (restaurant as DbRestaurant | null) ?? null,
    categories,
    rows,
  };
}

export function useAdminMenuData(restaurantId: string | null) {
  return useQuery({
    queryKey: ["admin-menu-data", restaurantId],
    queryFn: () => fetchAdminMenuData(restaurantId as string),
    enabled: Boolean(restaurantId),
  });
}
