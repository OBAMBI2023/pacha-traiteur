import { useMemo, useState } from "react";
import { Clock, Search, SlidersHorizontal, X } from "lucide-react";

const HISTORY_KEY = "bongraya-search-history";

function readHistory(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveHistory(term: string) {
  const t = term.trim();
  if (t.length < 2) return;
  try {
    const next = [t, ...readHistory().filter((h) => h.toLowerCase() !== t.toLowerCase())].slice(0, 5);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // stockage indisponible : l'historique est facultatif
  }
}

export function TenantSearchBar({
  value,
  onChange,
  onOpenFilters,
  suggestions,
}: {
  value: string;
  onChange: (value: string) => void;
  onOpenFilters: () => void;
  /** Noms reels de plats et de categories du menu. */
  suggestions: string[];
}) {
  const [focused, setFocused] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  const shown = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return [];
    return suggestions.filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q).slice(0, 5);
  }, [value, suggestions]);

  const showHistory = focused && !value.trim() && history.length > 0;
  const open = focused && (shown.length > 0 || showHistory);

  function pick(term: string) {
    onChange(term);
    saveHistory(term);
    setFocused(false);
  }

  return (
    <div className="relative z-20 mx-4 my-3 flex items-center gap-2 sm:mx-6">
      <div className="relative flex-1">
        <label className="flex h-[54px] items-center gap-2 rounded-full bg-white px-5 shadow-sm ring-1 ring-[#2b1411]/10">
          <Search className="h-5 w-5 shrink-0 text-[#2b1411]" />
          <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => {
              setHistory(readHistory());
              setFocused(true);
            }}
            onBlur={() => {
              saveHistory(value);
              window.setTimeout(() => setFocused(false), 150);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                saveHistory(value);
                setFocused(false);
                e.currentTarget.blur();
              }
            }}
            placeholder="Rechercher un plat, une catégorie…"
            className="w-full bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
          />
          {value && (
            <button type="button" aria-label="Effacer la recherche" onMouseDown={(e) => e.preventDefault()} onClick={() => onChange("")} className="text-muted-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        {open && (
          <ul className="absolute inset-x-0 top-[60px] overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
            {(showHistory ? history : shown).map((term) => (
              <li key={term}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(term)} className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left text-sm">
                  {showHistory ? <Clock className="h-4 w-4 text-muted-foreground" /> : <Search className="h-4 w-4 text-muted-foreground" />}
                  <span className="truncate">{term}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        onClick={onOpenFilters}
        aria-label="Filtres par catégorie"
        className="grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full bg-white text-[#2b1411] shadow-sm ring-1 ring-[#2b1411]/10 transition-colors hover:bg-accent"
      >
        <SlidersHorizontal className="h-5 w-5" />
      </button>
    </div>
  );
}
