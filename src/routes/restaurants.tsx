import { createFileRoute, redirect } from "@tanstack/react-router";

// Single-restaurant installation: the multi-restaurant marketplace is gone.
export const Route = createFileRoute("/restaurants")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
