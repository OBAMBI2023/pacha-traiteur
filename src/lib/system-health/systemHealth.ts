/**
 * Central, weighted System Health score engine.
 *
 * Calculation method (documented here because the Overview page cites it
 * verbatim):
 *   1. Each category (security, dependencies, codeQuality, performance, pwa,
 *      deployment) has a fixed weight out of 100:
 *        Security 25, Dependencies 20, Code Quality 15, Performance 15,
 *        PWA 10, Deployment 15.
 *   2. A category whose underlying scan was never run (no npm audit, no
 *      dependency report, code-quality/performance engines not built yet in
 *      v1, ...) is EXCLUDED from the calculation entirely -- it is never
 *      treated as 0 (would unfairly tank the score) nor as 100 (would hide a
 *      real problem behind a fake "perfect" number). This is the module's
 *      non-negotiable rule: an unmeasured metric is N/A, not a guess.
 *   3. The global score is the weighted average of the categories that ARE
 *      available: sum(weight_i * score_i) / sum(weight_i), rounded to the
 *      nearest integer. This keeps the score meaningful and comparable even
 *      while some engines (Code Quality, Performance in v1) don't exist yet,
 *      as long as the UI always discloses how many of the 6 categories fed
 *      the number (see GlobalHealthScore.categories).
 *   4. If ZERO categories are available, the global score is `null` and the
 *      UI must render "N/A" -- never 0, never 100.
 */
import type { CategoryScore, GlobalHealthScore, HealthStatus, Metric } from "./types";

export const CATEGORY_WEIGHTS: Record<CategoryScore["key"], number> = {
  security: 25,
  dependencies: 20,
  codeQuality: 15,
  performance: 15,
  pwa: 10,
  deployment: 15,
};

export const CATEGORY_LABELS: Record<CategoryScore["key"], string> = {
  security: "Sécurité",
  dependencies: "Dépendances",
  codeQuality: "Qualité du code",
  performance: "Performance",
  pwa: "PWA",
  deployment: "Déploiement",
};

export function statusForScore(score: number | null): HealthStatus {
  if (score === null) return "attention";
  if (score >= 90) return "healthy";
  if (score >= 75) return "attention";
  if (score >= 50) return "warning";
  return "critical";
}

export const STATUS_META: Record<HealthStatus, { emoji: string; label: string }> = {
  healthy: { emoji: "🟢", label: "HEALTHY" },
  attention: { emoji: "🟡", label: "ATTENTION" },
  warning: { emoji: "🟠", label: "WARNING" },
  critical: { emoji: "🔴", label: "CRITICAL" },
};

export function computeGlobalHealthScore(
  scores: Partial<Record<CategoryScore["key"], Metric<number>>>,
): GlobalHealthScore {
  const categories: CategoryScore[] = (
    Object.keys(CATEGORY_WEIGHTS) as CategoryScore["key"][]
  ).map((key) => ({
    key,
    label: CATEGORY_LABELS[key],
    weight: CATEGORY_WEIGHTS[key],
    score: scores[key] ?? { available: false, reason: "Scan non exécuté" },
  }));

  let weightedSum = 0;
  let availableWeight = 0;
  for (const category of categories) {
    if (!category.score.available) continue;
    weightedSum += category.score.value * category.weight;
    availableWeight += category.weight;
  }

  const score = availableWeight > 0 ? Math.round(weightedSum / availableWeight) : null;

  return {
    score,
    status: statusForScore(score),
    categories,
    generatedAt: new Date().toISOString(),
  };
}
