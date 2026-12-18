import {
  Beef,
  CupSoda,
  Drumstick,
  Fish,
  Flame,
  IceCreamBowl,
  LayoutGrid,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

export type CategoryTab = { id: string; label: string; image?: string | undefined };

/** Purely decorative: picks a representative icon from the category's own label, so it works for any tenant's real categories without hardcoding a restaurant-specific list. */
function iconForCategory(label: string): LucideIcon {
  const l = label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (l.includes("poulet") || l.includes("chicken")) return Drumstick;
  if (l.includes("poisson") || l.includes("fish") || l.includes("fruits de mer")) return Fish;
  if (l.includes("boisson") || l.includes("jus") || l.includes("drink") || l.includes("soda")) return CupSoda;
  if (l.includes("dessert") || l.includes("sucr")) return IceCreamBowl;
  if (l.includes("grill") || l.includes("braise") || l.includes("brochette")) return Flame;
  if (l.includes("soupe") || l.includes("sauce")) return Soup;
  if (l.includes("pizza")) return Pizza;
  if (l.includes("burger") || l.includes("sandwich")) return Sandwich;
  if (l.includes("salade") || l.includes("legume") || l.includes("accompagnement")) return Salad;
  if (l.includes("viande") || l.includes("boeuf")) return Beef;
  return UtensilsCrossed;
}

export function TenantCategoryNav({
  tabs,
  active,
  onSelect,
  onOpenCategories,
}: {
  tabs: CategoryTab[];
  active: string;
  onSelect: (id: string) => void;
  onOpenCategories?: () => void;
}) {
  return (
    <div className="bg-background pt-3.5">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max gap-3">
            {tabs.map((tab) => {
              const isActive = active === tab.id;
              const Icon = tab.id === "tous" ? LayoutGrid : iconForCategory(tab.label);
              return (
                <button
                  key={tab.id}
                  onClick={() => onSelect(tab.id)}
                  aria-current={isActive ? "true" : undefined}
                  className="flex w-[76px] shrink-0 flex-col items-center gap-1.5"
                >
                  <span
                    className={`grid h-[72px] w-[72px] place-items-center overflow-hidden rounded-[22px] shadow-sm transition-all ${
                      isActive ? "border-0 bg-gradient-to-b from-[#FFB21A] to-[#FE910A] shadow-md shadow-[#FE910A]/40" : "border border-white bg-card"
                    }`}
                  >
                    {tab.image && tab.id !== "tous" ? (
                      <img src={tab.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <Icon className={`h-7 w-7 ${isActive ? "text-white" : "text-foreground"}`} />
                    )}
                  </span>
                  <span className={`line-clamp-2 w-full break-words text-center text-xs leading-tight ${isActive ? "font-semibold text-[#C26A00]" : "font-medium text-foreground"}`}>
                    {tab.label}
                  </span>
                </button>
              );
            })}
            {onOpenCategories && (
              <button onClick={onOpenCategories} className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
                <span className="grid h-[72px] w-[72px] place-items-center rounded-[22px] border border-border bg-card shadow-sm">
                  <LayoutGrid className="h-6 w-6 text-foreground" />
                </span>
                <span className="line-clamp-1 w-full text-center text-xs font-medium text-foreground">Toutes</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
