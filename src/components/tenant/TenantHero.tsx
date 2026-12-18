import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { PublicRestaurant } from "@/lib/menu-db";
import { MENU_BUCKET } from "@/lib/menu-db";
import { supabase } from "@/integrations/supabase/client";
import { fetchTenantOffers, type TenantOffer } from "@/lib/offers";
import { getOrCreateVisitorId } from "@/lib/visitorTracking";
import { formatMoney } from "@/lib/currency";

function publicUrl(path: string | null): string | null {
  return path ? supabase.storage.from(MENU_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

export function useHomeOffers(slug: string) {
  return useQuery({
    queryKey: ["tenant-offers-home", slug],
    queryFn: () => fetchTenantOffers(slug, getOrCreateVisitorId()),
    staleTime: 60_000,
  });
}

/**
 * Carrousel d'accueil : une diapositive de marque (couverture du restaurant ou
 * logo) puis une diapositive par offre reellement active. Aucune donnee fictive.
 */
export function TenantHero({
  restaurant,
  offers,
  currency,
  onOrder,
  onOpenOffer,
}: {
  restaurant: PublicRestaurant;
  offers: TenantOffer[];
  currency: string | null;
  onOrder: () => void;
  onOpenOffer: (offerId: string) => void;
}) {
    const [index, setIndex] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const total = 1 + offers.length;

  useEffect(() => {
    if (total < 2) return;
    const id = window.setInterval(() => {
      const el = scroller.current;
      if (!el) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % total;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 5500);
    return () => window.clearInterval(id);
  }, [total]);

  function onScroll() {
    const el = scroller.current;
    if (!el || el.clientWidth === 0) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  return (
    <section id="accueil" className="bg-background pt-3">
      <div className="relative mx-4 overflow-hidden rounded-[28px] shadow-[0_8px_24px_rgba(0,0,0,0.14)] sm:mx-6">
        <div
          ref={scroller}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="relative aspect-[2.2/1] w-full shrink-0 snap-center bg-[#0B2E0A]">
            <img
              src="/banner-plats-traditionnels.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-y-0 right-0 h-full w-[62%] object-cover [mask-image:linear-gradient(to_right,transparent,#000_35%)]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B2E0A]/95 via-[#0B2E0A]/45 to-transparent" />
            <div className="absolute inset-0 flex flex-col justify-center gap-1.5 p-4 sm:p-8">
              <p className="font-display text-[26px] font-extrabold leading-[1.05] text-white sm:text-5xl">
                Nos plats
                <br />
                <span className="text-[#FFC21A]">traditionnels</span>
              </p>
              <p className="max-w-[55%] text-[13px] italic leading-tight text-white/90 sm:text-lg">
                Le goût du fait maison
                <br />à portée de main !
              </p>
              <button
                type="button"
                onClick={onOrder}
                className="mt-1.5 inline-flex h-10 w-fit items-center gap-2 rounded-full bg-gradient-to-b from-[#FFA31A] to-[#FE910A] px-5 text-sm font-bold text-white shadow-md transition-transform active:scale-95 sm:h-12 sm:px-7 sm:text-base"
              >
                Commander <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {offers.map((offer) => {
            const img = offer.image_url ?? publicUrl(offer.product_image_path);
            return (
              <div key={offer.id} className="relative aspect-[16/9] min-h-[170px] w-full shrink-0 snap-center bg-[#0B2E0A] sm:aspect-[1920/700]">
                {img && <img src={img} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
                <div className="absolute inset-0 flex flex-col justify-center gap-2 bg-gradient-to-r from-[#0B2E0A]/90 via-[#0B2E0A]/60 to-transparent p-5 sm:p-8">
                  <span className="w-fit rounded-full bg-[#D99A4D] px-2.5 py-0.5 text-xs font-bold text-[#30382F]">-{offer.discount_percent}%</span>
                  <p className="max-w-[65%] text-balance font-display text-lg font-extrabold leading-snug text-white sm:text-3xl">{offer.title}</p>
                  <p className="text-sm font-semibold text-white/90">
                    {formatMoney(offer.offer_price, currency)} <span className="text-xs text-white/60 line-through">{formatMoney(offer.original_price, currency)}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenOffer(offer.id)}
                    className="inline-flex h-11 w-fit items-center gap-2 rounded-full bg-[#FE910A] px-5 text-sm font-bold text-white shadow-md transition-transform active:scale-95"
                  >
                    Voir l'offre <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {total > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
            {Array.from({ length: total }).map((_, i) => (
              <span key={i} className={`h-2 rounded-full transition-all ${i === index ? "w-2.5 bg-[#FE910A]" : "w-2 bg-white"}`} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
