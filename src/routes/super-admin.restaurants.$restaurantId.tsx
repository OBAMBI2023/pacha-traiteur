import { createFileRoute, redirect } from "@tanstack/react-router";

// Single-restaurant installation: multi-restaurant pages are gone.
export const Route = createFileRoute("/super-admin/restaurants/$restaurantId")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", replace: true });
  },
});
