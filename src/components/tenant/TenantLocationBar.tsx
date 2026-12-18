import { Bike, ChevronDown, MapPin } from "lucide-react";
import { useDeliveryLocation } from "@/lib/deliveryLocation";

export function TenantLocationBar() {
  const { location, openModal } = useDeliveryLocation();
  const shortAddress = location ? [location.neighborhood, location.commune, location.city].filter(Boolean).join(", ") || location.address : null;

  return (
    <button
      type="button"
      onClick={() => openModal()}
      aria-label="Adresse de livraison"
      className="relative z-40 mx-4 -mt-8 flex w-[calc(100%-2rem)] items-center gap-3 rounded-full bg-card py-3 pl-5 pr-6 text-left shadow-[0_6px_20px_rgba(0,0,0,0.12)] transition-colors hover:bg-accent sm:mx-6 sm:w-[calc(100%-3rem)] lg:-mt-0 lg:mt-2"
    >
      <MapPin className="h-6 w-6 shrink-0 text-[#FE910A]" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted-foreground">{shortAddress ? "Livrer à" : "Où livrer ?"}</p>
        <p className="flex min-w-0 items-center gap-1 text-base font-extrabold text-foreground">
          <span className="truncate">{shortAddress ?? "Choisir une adresse"}</span>
          <ChevronDown className="h-4 w-4 shrink-0" />
        </p>
      </div>
      <span className="h-10 w-px shrink-0 bg-border" aria-hidden="true" />
      <Bike className="h-8 w-8 shrink-0 text-[#FE910A]" aria-hidden="true" />
    </button>
  );
}
