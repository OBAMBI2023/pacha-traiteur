import { createFileRoute, redirect } from "@tanstack/react-router";

// Single-restaurant installation: per-tenant plan/commission management is gone.
export const Route = createFileRoute("/super-admin/restaurants/$restaurantId")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", replace: true });
  },
});
