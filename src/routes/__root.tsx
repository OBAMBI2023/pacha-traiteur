import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { OfflineBanner } from "@/components/pwa/OfflineBanner";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { PwaUpdatePrompt } from "@/components/pwa/PwaUpdatePrompt";
import { SaoviaSplashScreen } from "@/components/SaoviaSplashScreen";
import { initNativePush } from "@/lib/nativePush";
import { useSystemBarsDefault } from "@/lib/systemBars";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Pacha traiteur" },
      { name: "description", content: "Pacha traiteur : commandez en ligne et faites-vous livrer." },
      { name: "author", content: "Pacha traiteur" },
      { property: "og:title", content: "Pacha traiteur" },
      { property: "og:description", content: "Pacha traiteur : commandez en ligne et faites-vous livrer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#32190c" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Pacha traiteur" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        {/* HeadContent already renders <meta property="csp-nonce" content=
            {router.options.ssr.nonce}> whenever ssr.nonce is set -- read by
            the sonner patch (patches/sonner+2.0.8.patch) to nonce the
            <style> it injects outside the React tree/head config system. */}
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    // Supabase/GoTrue always sends signInWithOAuth's own redirectTo ("/auth"
    // here) on a *successful* callback, but falls back to the project's
    // Site URL ("/", not our redirectTo) whenever the callback itself fails
    // to validate -- e.g. bad_oauth_state ("OAuth state has expired", when
    // too much time passed on Google's account/consent screens). That
    // fallback is GoTrue's own behavior and isn't configurable from here.
    // Without this, an OAuth error or a stray code/access_token landing on
    // "/" is silently ignored -- only /auth knows how to read and surface
    // it. Scoped to "/" plus a cheap query/hash check so this is a no-op on
    // every other page load across the whole app (tenant storefronts,
    // admin, delivery, etc.).
    if (window.location.pathname !== "/") return;
    const hasOAuthCallbackParams =
      /[?&](code|error)=/.test(window.location.search) ||
      /[#&](access_token|error)=/.test(window.location.hash);
    if (hasOAuthCallbackParams) {
      window.location.replace(`/auth${window.location.search}${window.location.hash}`);
    }
  }, []);

  useEffect(() => {
    initNativePush();
  }, []);

  // Native app only: dark status/navigation bar icons by default (every
  // page is light), pages with a dark top override it -- see systemBars.ts.
  useSystemBarsDefault();

  return (
    <QueryClientProvider client={queryClient}>
      <SaoviaSplashScreen />
      <OfflineBanner />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <InstallPrompt />
      <PwaUpdatePrompt />
    </QueryClientProvider>
  );
}
