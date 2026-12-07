import { createFileRoute, redirect } from "@tanstack/react-router";

// Single-restaurant installation: multi-restaurant pages are gone.
export const Route = createFileRoute("/rechercher")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
