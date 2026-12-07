/**
 * Shared types for the Super Admin System Health module
 * (src/routes/super-admin.system-health*.tsx).
 *
 * Core rule enforced by this whole module: a metric that was never measured
 * is `available: false`, never a guessed or default-perfect value. Every
 * service in src/lib/system-health/ returns `Metric<T>` (or a type built on
 * it) instead of a bare `T` so a route can never accidentally render "0
 * vulnerabilities" when the truth is "npm audit has never run here".
 */

export type Severity = "critical" | "high" | "medium" | "low";

export type HealthStatus = "healthy" | "attention" | "warning" | "critical";

/** A value that may genuinely not exist yet -- distinct from zero/empty. */
export type Metric<T> =
  | { available: true; value: T }
  | { available: false; reason: string };

export function metricValue<T>(metric: Metric<T>, fallback: T): T {
  return metric.available ? metric.value : fallback;
}

export interface HealthAlert {
  id: string;
  severity: Severity;
  title: string;
  description: string;
  /** Sub-nav section this alert belongs to, for the Overview "Active Issues" click-through. */
  section: "dependencies" | "security" | "deployments" | "pwa";
  /** Route to navigate to when the alert is clicked. */
  to: string;
}

export interface CategoryScore {
  key: "security" | "dependencies" | "codeQuality" | "performance" | "pwa" | "deployment";
  label: string;
  /** Weight out of 100 -- see scoreEngine.ts's WEIGHTS, kept here only for display. */
  weight: number;
  score: Metric<number>;
}

export interface GlobalHealthScore {
  /** Sum of available categories, re-normalized -- see scoreEngine.ts doc comment. Null only if zero categories are available. */
  score: number | null;
  status: HealthStatus;
  categories: CategoryScore[];
  generatedAt: string;
}
