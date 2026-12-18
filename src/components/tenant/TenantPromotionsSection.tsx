import { ArrowRight } from "lucide-react";
import { MENU_BUCKET } from "@/lib/menu-db";
import { supabase } from "@/integrations/supabase/client";
import type { TenantOffer } from "@/lib/offers";
import type { MenuItem } from "@/data/menu";
import { formatMoney } from "@/lib/currency";

function publicUrl(path: string | null): string | null {
  return path ? supabase.storage.from(MENU_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

type Promo = {
  key: string;
  title: string;
  badge: string;
  oldPrice: number;
  newPrice: number;
  image: string | null;
  action: () => void;
};

/** Uniquement des promotions reellement actives : offres du restaurant + promotions de produits calculees cote serveur. */
export function TenantPromotionsSection({
  offers,
  items,
  currency,
  onOpenOffer,
  onOpenItem,
}: {
  offers: TenantOffer[];
  items: MenuItem[];
  currency: string | null;
  onOpenOffer: (offerId: string) => void;
  onOpenItem: (item: MenuItem) => void;
}) {
  const offerProductIds = new Set(offers.map((o) => o.product_id));
  const promos: Promo[] = [
    ...offers.map((o) => ({
      key: `offer-${o.id}`,
      title: o.title,
      badge: `-${o.discount_percent} %`,
      oldPrice: o.original_price,
      newPrice: o.offer_price,
      image: o.image_url ?? publicUrl(o.product_image_path),
      action: () => onOpenOffer(o.id),
    })),
    ...items
      .filter((i) => i.available && i.price !== null && i.promotion && i.promotion.type !== "free_delivery" && !offerProductIds.has(i.id))
      .map((i) => ({
        key: `item-${i.id}`,
        title: i.name,
        badge: i.promotion!.type === "percentage" ? `-${i.promotion!.value} %` : "Promo",
        oldPrice: i.price as number,
        newPrice: i.promotion!.final_price,
        image: i.image ?? null,
        action: () => onOpenItem(i),
      })),
  ];
  if (promos.length === 0) return null;

  return (
    <section id="promotions" className="bg-background pt-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="font-display text-xl font-extrabold text-foreground">Promotions du jour 🎁</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {promos.map((p) => (
            <article key={p.key} className="relative flex min-h-[132px] items-stretch overflow-hidden rounded-3xl bg-[#2b1411] text-white shadow-[0_6px_18px_rgba(0,0,0,0.14)]">
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-4">
                <span className="w-fit rounded-full bg-[#F0A81C] px-2.5 py-0.5 text-xs font-extrabold text-[#2b1411]">{p.badge}</span>
                <h3 className="line-clamp-2 text-base font-extrabold leading-tight">{p.title}</h3>
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="text-xs text-white/60 line-through">{formatMoney(p.oldPrice, currency)}</span>
                  <span className="text-lg font-extrabold text-[#F5B656]">{formatMoney(p.newPrice, currency)}</span>
                </p>
                <button
                  type="button"
                  onClick={p.action}
                  className="mt-1 inline-flex h-10 w-fit items-center gap-1.5 rounded-full bg-[#D41E0F] px-4 text-sm font-bold text-white transition-transform active:scale-95"
                >
                  Voir l'offre <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              {p.image && (
                <div className="relative w-[40%] shrink-0">
                  <img src={p.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#2b1411] to-transparent" />
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
