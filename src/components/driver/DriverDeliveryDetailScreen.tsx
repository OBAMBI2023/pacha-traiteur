import { useState } from "react";
import { MapPin, Package, Phone } from "lucide-react";
import { SecondaryScreenHeader } from "@/components/driver/SecondaryScreenHeader";
import { DeliveryStepTimeline } from "@/components/driver/DeliveryStepTimeline";
import { DeliveryActionButton } from "@/components/driver/DeliveryActionButton";
import { CashCollectionSheet } from "@/components/driver/CashCollectionSheet";
import type { DriverActiveDelivery } from "@/lib/delivery";

/**
 * The full step-by-step screen for the active delivery -- everything
 * ActiveDeliveryCard used to render inline (contact details, items,
 * instructions, the full DeliveryStepTimeline and the step action) now lives
 * here, reached via that card's "Voir les détails" CTA. Keeps the home/
 * courses card scannable while the actual multi-step flow gets its own
 * uncluttered screen, same "push" pattern as Gains/Notifications/Readiness.
 */
export function DriverDeliveryDetailScreen({
  activeDelivery,
  onAdvanced,
  onBack,
}: {
  activeDelivery: DriverActiveDelivery | null;
  onAdvanced: () => void | Promise<void>;
  onBack: () => void;
}) {
  const [cashSheetOpen, setCashSheetOpen] = useState(false);

  if (!activeDelivery) {
    return (
      <>
        <SecondaryScreenHeader title="Détails de la livraison" onBack={onBack} />
        <div className="rounded-3xl border border-dashed border-border bg-card py-10 text-center text-sm text-muted-foreground">
          Cette livraison n&apos;est plus disponible.
        </div>
      </>
    );
  }

  const recipientName = activeDelivery.is_for_someone_else
    ? activeDelivery.recipient_name
    : activeDelivery.customer_name;
  const recipientPhone = activeDelivery.is_for_someone_else
    ? activeDelivery.recipient_phone
    : activeDelivery.customer_phone;

  return (
    <>
      <SecondaryScreenHeader title={`Commande #${activeDelivery.order_number}`} onBack={onBack} />

      <div className="space-y-3 rounded-3xl bg-card p-5 text-sm shadow-sm">
        <p className="font-medium">{recipientName}</p>
        {recipientPhone && (
          <a href={`tel:${recipientPhone}`} className="flex items-center gap-1.5 text-primary">
            <Phone className="h-3.5 w-3.5 shrink-0" /> {recipientPhone}
          </a>
        )}
        {activeDelivery.delivery_address && (
          <p className="flex items-start gap-1.5 text-muted-foreground">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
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
        {activeDelivery.delivery_landmark && (
          <p className="pl-5 text-xs text-muted-foreground">Point de repère : {activeDelivery.delivery_landmark}</p>
        )}
        {activeDelivery.delivery_instructions && (
          <p className="text-muted-foreground">Instructions : {activeDelivery.delivery_instructions}</p>
        )}
        {activeDelivery.driver_note && activeDelivery.driver_note !== activeDelivery.delivery_instructions && (
          <p className="text-muted-foreground">Consigne : {activeDelivery.driver_note}</p>
        )}

        {activeDelivery.items.length > 0 && (
          <ul className="space-y-1 border-t border-border pt-3 text-muted-foreground">
            {activeDelivery.items.map((item, i) => (
              <li key={i} className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 shrink-0" />
                {item.quantity} × {item.product_name}
              </li>
            ))}
          </ul>
        )}

        <DeliveryStepTimeline
          status={activeDelivery.driver_delivery_status}
          isCashOrder={
            activeDelivery.driver_delivery_status === "cash_collection" ||
            activeDelivery.driver_delivery_status === "payment_confirmed"
          }
        />
      </div>

      <DeliveryActionButton
        activeDelivery={activeDelivery}
        onAdvanced={onAdvanced}
        onOpenCashCollection={() => setCashSheetOpen(true)}
      />
      <CashCollectionSheet
        open={cashSheetOpen}
        onOpenChange={setCashSheetOpen}
        activeDelivery={activeDelivery}
        onConfirmed={onAdvanced}
      />
    </>
  );
}
