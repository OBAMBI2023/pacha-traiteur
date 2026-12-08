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
}: {
  tabs: CategoryTab[];
  active: string;
  onSelect: (id: string) => void;
  onOpenCategories?: () => void;
}) {
  return (
    <div className="bg-background pt-4">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="-mx-4 snap-x overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max gap-4 px-1 pt-1">
            {tabs.map((tab) => {
              const isActive = active === tab.id;
              const Icon = tab.id === "tous" ? LayoutGrid : iconForCategory(tab.label);
              const hasImage = Boolean(tab.image) && tab.id !== "tous";
              return (
                <button
                  key={tab.id}
                  onClick={() => onSelect(tab.id)}
                  aria-current={isActive ? "true" : undefined}
                  className="group flex w-[88px] shrink-0 snap-start flex-col items-center gap-1.5 active:scale-95"
                >
                  <span
                    className={`grid h-[84px] w-[84px] place-items-center overflow-hidden rounded-full transition-all ${
                      hasImage ? "shadow-[0_4px_12px_rgba(0,0,0,0.15)]" : "bg-[#FCE3B8]"
                    } ${isActive ? "ring-[3px] ring-[#F28C00] ring-offset-2 ring-offset-background" : ""}`}
                  >
                    {hasImage ? (
                      <img src={tab.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <Icon className={`h-9 w-9 ${isActive ? "text-[#C26A00]" : "text-[#30382F]"}`} />
                    )}
                  </span>
                  <span className={`line-clamp-2 w-full break-words text-center text-[13px] leading-tight ${isActive ? "font-extrabold text-[#C26A00]" : "font-medium text-foreground"}`}>
                    {tab.label}
                  </span>
                  <span className={`h-1 w-6 rounded-full ${isActive ? "bg-[#F28C00]" : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
