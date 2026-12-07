import { MapPin, Navigation, Phone, Store, User as UserIcon } from "lucide-react";
import type { DriverActiveDelivery } from "@/lib/delivery";

/** Opens the address in the driver's own maps app -- a text search URL works without needing customer lat/lng, which this schema doesn't have. null when there's no address text at all to search for. */
function buildMapsUrl(delivery: DriverActiveDelivery): string | null {
  const parts = [delivery.delivery_address, delivery.delivery_neighborhood, delivery.delivery_commune].filter(
    (v): v is string => Boolean(v),
  );
  if (parts.length === 0) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(", "))}`;
}

/**
 * Compact "journey" summary for the home/courses tabs -- restaurant node,
 * client node (with a tap-to-call), distance + external navigation, and a
 * single CTA into the full step-by-step screen (DriverDeliveryDetailScreen).
 * No "Appeler le restaurant" button: get_driver_active_delivery() curates no
 * restaurant phone/id today, so a call button here would have nothing real
 * to dial -- same reasoning as VehicleCard/EarningsCard's honest omissions.
 */
export function ActiveDeliveryCard({
  activeDelivery,
  onViewDetails,
}: {
  activeDelivery: DriverActiveDelivery;
  onViewDetails: () => void;
}) {
  const recipientName = activeDelivery.is_for_someone_else
    ? activeDelivery.recipient_name
    : activeDelivery.customer_name;
  const recipientPhone = activeDelivery.is_for_someone_else
    ? activeDelivery.recipient_phone
    : activeDelivery.customer_phone;
  const mapsUrl = buildMapsUrl(activeDelivery);

  return (
    <div className="space-y-4 rounded-3xl border border-primary/20 bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
          En cours
        </span>
        <p className="font-display text-2xl font-bold">
          {activeDelivery.total_amount.toLocaleString("fr-FR")}{" "}
          <span className="text-sm font-semibold text-muted-foreground">{activeDelivery.currency}</span>
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-lg font-semibold">Commande #{activeDelivery.order_number}</p>
        {activeDelivery.is_for_someone_else && (
          <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            🎁 Pour une autre personne
          </span>
        )}
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <Store className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <span className="inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-primary">
              Restaurant
            </span>
            <p className="mt-1 truncate text-sm font-semibold">{activeDelivery.restaurant_name}</p>
          </div>
        </div>

        <div className="ml-5 h-3 w-px bg-border" />

        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-500/10 text-blue-600">
            <UserIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-1 pt-1">
            <span className="inline-block rounded-full bg-blue-500/10 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-blue-600">
              Client
            </span>
            <p className="text-sm font-semibold">{recipientName}</p>
            {activeDelivery.delivery_address && (
              <p className="flex items-start gap-1 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  {activeDelivery.delivery_address}
                  {activeDelivery.delivery_neighborhood
                    ? ` · ${activeDelivery.delivery_neighborhood}`
                    : activeDelivery.delivery_commune
                      ? ` · ${activeDelivery.delivery_commune}`
                      : ""}
                </span>
              </p>
            )}
          </div>
          {recipientPhone && (
            <a
              href={`tel:${recipientPhone}`}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-xs font-semibold text-primary"
            >
              <Phone className="h-3.5 w-3.5" /> Appeler
            </a>
          )}
        </div>
      </div>

      {activeDelivery.allergy_information && (
        <p className="rounded-2xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
          ⚠️ Allergies : {activeDelivery.allergy_information}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
        {activeDelivery.delivery_distance_km !== null ? (
          <span className="text-muted-foreground">≈ {activeDelivery.delivery_distance_km.toFixed(1)} km</span>
        ) : (
          <span />
        )}
        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-semibold text-primary"
          >
            <Navigation className="h-3.5 w-3.5" /> Voir sur la carte
          </a>
        )}
      </div>

      <button
        type="button"
        onClick={onViewDetails}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-semibold text-primary-foreground"
      >
        Voir les détails de la livraison
      </button>
    </div>
  );
}
