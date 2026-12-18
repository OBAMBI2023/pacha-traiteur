import { Minus, Plus } from "lucide-react";
import { useCart, computeLineKey } from "@/lib/cart";
import { formatPrepTime, getPromotionBadgeLabel, type MenuItem } from "@/data/menu";
import { formatMoney } from "@/lib/currency";
import { FavoriteButton } from "@/components/tenant/TenantPopularSection";

export function TenantProductCard({
  item,
  currency,
  onOpen,
}: {
  item: MenuItem;
  currency: string | null;
  onOpen: (item: MenuItem) => void;
}) {
  const { lines, add, increment, decrement } = useCart();

  function open() {
    if (item.available) onOpen(item);
  }

  const promotion = item.promotion;
  const hasPriceDiscount = promotion && promotion.type !== "free_delivery" && item.price !== null;

  // Products with option groups must go through the modal to choose them --
  // the card can only quick-add (skip straight to the cart) when there is
  // nothing to configure. `computeLineKey` with an empty array is exactly
  // the key that line would have, so it's a safe, single-source-of-truth
  // way to find an existing quantity for it.
  const prepTimeLabel = formatPrepTime(item.prepTimeMinutes);
  const hasOptions = (item.optionGroups ?? []).length > 0;
  const lineKey = computeLineKey(item.id, []);
  const qty = !hasOptions ? (lines.find((l) => l.key === lineKey)?.qty ?? 0) : 0;

  function handleQuickAdd(e: React.MouseEvent) {
    e.stopPropagation();
    if (!item.available) return;
    if (hasOptions) {
      onOpen(item);
      return;
    }
    add(item, 1);
  }

  function handleIncrement(e: React.MouseEvent) {
    e.stopPropagation();
    increment(lineKey);
  }

  function handleDecrement(e: React.MouseEvent) {
    e.stopPropagation();
    decrement(lineKey);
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
      className={`group overflow-hidden rounded-3xl border border-[#E8B04A]/60 bg-card shadow-sm transition-transform duration-300 ${
        item.available ? "cursor-pointer hover:-translate-y-1" : "cursor-not-allowed opacity-90"
      }`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        {item.image ? (
          <img src={item.image} alt={item.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-stone-200 to-stone-300" />
        )}
        <FavoriteButton itemId={item.id} className="absolute right-2 top-2 sm:right-3 sm:top-3" />
        <div className="absolute left-2 top-2 flex flex-col sm:left-3 sm:top-3 items-start gap-1.5">
          {item.featured && (
            <span className="rounded-full bg-gold px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-gold-foreground shadow-sm">
              Populaire
            </span>
          )}
          {promotion && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-primary-foreground shadow-sm">
              {getPromotionBadgeLabel(promotion, currency)}
            </span>
          )}
        </div>
      </div>
      <div className="space-y-1 p-2.5 sm:space-y-1.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="line-clamp-1 text-base font-bold">{item.name}</h3>
          {prepTimeLabel && <span className="hidden shrink-0 text-[0.7rem] font-medium text-muted-foreground sm:inline">{prepTimeLabel}</span>}
        </div>
        <p className="hidden line-clamp-2 text-xs text-muted-foreground sm:block sm:text-sm">{item.description}</p>
        <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
          {item.available ? (
            hasPriceDiscount ? (
              <span className="flex flex-col">
                <span className="text-lg font-extrabold text-[#1F5D12]">{formatMoney(promotion!.final_price, currency)}</span>
                <span className="text-xs font-medium text-muted-foreground line-through">{formatMoney(item.price!, currency)}</span>
              </span>
            ) : (
              <span className="text-lg font-extrabold text-[#1F5D12]">{item.price === null ? "À confirmer" : formatMoney(item.price, currency)}</span>
            )
          ) : (
            <span className="rounded-full bg-muted px-2 py-1 text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">Indisponible</span>
          )}

          {item.available &&
            (qty > 0 ? (
              <div className="flex items-center gap-2.5 rounded-full border border-border bg-background px-1 py-1 transition-all">
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label="Retirer un article"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-accent"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-3 text-center text-sm font-bold">{qty}</span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  aria-label="Ajouter un article"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-colors hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleQuickAdd}
                aria-label={`Ajouter ${item.name} au panier`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#FFA31A] to-[#FE910A] text-white shadow-md transition-transform hover:scale-105"
              >
                <Plus className="h-5 w-5" />
              </button>
            ))}
        </div>
      </div>
    </article>
  );
}
