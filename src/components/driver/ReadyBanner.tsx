import { Bike } from "lucide-react";

/** Shown only while online with nothing to act on (no active delivery, no pending proposal) -- a nudge to stay online, not a status readout, so it never appears once there's a real course to work. */
export function ReadyBanner() {
  return (
    <div className="flex items-center gap-4 rounded-3xl bg-accent p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
        <Bike className="h-6 w-6" />
      </span>
      <div>
        <p className="text-sm font-semibold text-foreground">Prêt pour une nouvelle livraison ?</p>
        <p className="text-xs text-muted-foreground">Restez en ligne pour recevoir plus de courses.</p>
      </div>
    </div>
  );
}
