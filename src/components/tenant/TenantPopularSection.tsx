import { ArrowRight, Heart, Plus, Clock } from "lucide-react";
import { useCart, computeLineKey } from "@/lib/cart";
import { formatPrepTime, type MenuItem } from "@/data/menu";
import { formatMoney } from "@/lib/currency";
import { useMenuFavorites } from "@/lib/menu-favorites";

function scrollToMenu() {
  document.getElementById("carte")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function FavoriteButton({ itemId, className = "" }: { itemId: string; className?: string }) {
  const { favorites, toggle } = useMenuFavorites();
  const active = favorites.includes(itemId);
  return (
    <button
      type="button"
      aria-label={active ? "Retirer des favoris" : "Ajouter aux favoris"}
      aria-pressed={active}
      onClick={(e) => {
        e.stopPropagation();
        toggle(itemId);
      }}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition-transform active:scale-90 ${className}`}
    >
      <Heart className={`h-5 w-5 ${active ? "fill-[#E5484D] text-[#E5484D]" : "text-[#30382F]"}`} />
    </button>
  );
}

function PopularCard({ item, currency, onOpen }: { item: MenuItem; currency: string | null; onOpen: (item: MenuItem) => void }) {
  const { add } = useCart();
  const hasOptions = (item.optionGroups ?? []).length > 0;
  const prep = formatPrepTime(item.prepTimeMinutes)?.replace("⏱️ ", "");
  const promo = item.promotion && item.promotion.type !== "free_delivery" && item.price !== null ? item.promotion : null;

  function open() {
    if (item.available) onOpen(item);
  }

  function quickAdd(e: React.MouseEvent) {
    e.stopPropagation();
    if (!item.available) return;
    if (hasOptions) {
      onOpen(item);
      return;
    }
    add(item, 1);
  }

  return (
    <article
      role="button"
      tabIndex={item.available ? 0 : -1}
      aria-disabled={!item.available}
      aria-label={item.available ? `Voir ${item.name}` : `${item.name} indisponible`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
      className={`flex w-[44vw] min-w-[165px] max-w-[230px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-[0_6px_18px_rgba(0,0,0,0.08)] ${item.available ? "cursor-pointer" : "cursor-not-allowed opacity-90"}`}
    >
      <div className="relative aspect-[4/3] bg-muted">
        {item.image ? (
          <img src={item.image} alt={item.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#F8ECD8] to-[#EBD3A8]" />
        )}
        <FavoriteButton itemId={item.id} className="absolute right-2 top-2" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-1 text-[15px] font-extrabold text-foreground">{item.name}</h3>
        {item.description && <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">{item.description}</p>}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
          <span className="flex flex-col leading-tight">
            <span className="text-base font-extrabold text-[#C26A00]">
              {promo ? formatMoney(promo.final_price, currency) : item.price === null ? "À confirmer" : formatMoney(item.price, currency)}
            </span>
            {promo && <span className="text-[11px] text-muted-foreground line-through">{formatMoney(item.price!, currency)}</span>}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${item.available ? "bg-[#DDF3D5] text-[#2B6A1E]" : "bg-muted text-muted-foreground"}`}
          >
            {item.available ? "● Disponible" : "Indisponible"}
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          {prep ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" /> {prep}
            </span>
          ) : (
            <span />
          )}
          {item.available && (
            <button
              type="button"
              onClick={quickAdd}
              aria-label={`Ajouter ${item.name} au panier`}
              className="inline-flex h-10 items-center gap-1 rounded-full bg-[#F28C00] px-3.5 text-sm font-bold text-white shadow-sm transition-transform active:scale-95"
            >
              <Plus className="h-4 w-4" /> Ajouter
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function TenantPopularSection({
  items,
  currency,
  onOpen,
}: {
  items: MenuItem[];
  currency: string | null;
  onOpen: (item: MenuItem) => void;
}) {
  const featured = items.filter((item) => item.featured);
  if (featured.length === 0) return null;

  return (
    <section id="populaires" className="bg-background pt-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold text-foreground">Nos incontournables 🔥</h2>
          <button onClick={scrollToMenu} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#C26A00]">
            Voir tout <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="-mx-4 mt-1 snap-x overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max gap-3">
            {featured.map((item) => (
              <PopularCard key={item.id} item={item} currency={currency} onOpen={onOpen} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
