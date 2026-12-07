import { createFileRoute, redirect } from "@tanstack/react-router";

// Single-restaurant installation: SAOVIA marketing/signup pages are gone.
export const Route = createFileRoute("/food_/conseils_/$slug")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
