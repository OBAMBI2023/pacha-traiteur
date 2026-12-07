import { CheckCircle2, Package, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export type DriverStatsData = {
  coursesToday: number;
  coursesCompletedToday: number;
  acceptanceRatePct: number | null;
};

/** Every number here is computed by livreur.tsx from a direct, RLS-scoped query the driver is already allowed to run (orders where assigned_driver_id = auth.uid(), delivery_proposals where driver_id = auth.uid()) -- never a placeholder. acceptanceRatePct is null (not 0) when there's no proposal history yet to compute a rate from, rendered as "--" rather than a fabricated 0%. */
export function DriverStats({ data, loading }: { data: DriverStatsData | null; loading: boolean }) {
  if (loading || !data) {
    return (
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    );
  }

  // Violet reuses --sa-violet (#8b5cf6, styles.css) -- the one other place
  // this app already uses this exact hue -- rather than inventing a new one.
  const items = [
    { label: "Courses aujourd'hui", value: String(data.coursesToday), icon: Package, className: "bg-primary/10 text-primary" },
    { label: "Terminées", value: String(data.coursesCompletedToday), icon: CheckCircle2, className: "bg-[#22A447]/10 text-[#22A447]" },
    {
      label: "Taux d'acceptation",
      value: data.acceptanceRatePct === null ? "--" : `${data.acceptanceRatePct}%`,
      icon: TrendingUp,
      className: "bg-[#8b5cf6]/10 text-[#8b5cf6]",
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-3">
      {items.map((item) => (
        <div key={item.label} className="space-y-1.5 rounded-2xl bg-card p-3 text-center shadow-sm">
          <span className={`mx-auto grid h-8 w-8 place-items-center rounded-full ${item.className}`}>
            <item.icon className="h-4 w-4" />
          </span>
          <p className="font-display text-2xl font-bold text-foreground">{item.value}</p>
          <p className="text-[0.65rem] leading-tight text-muted-foreground">{item.label}</p>
        </div>
      ))}
    </div>
  );
}
