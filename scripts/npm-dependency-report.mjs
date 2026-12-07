// Real npm package-dependency analysis engine for the Super Admin System
// Health module (src/routes/super-admin.system-health.dependencies.tsx).
//
// NOT to be confused with scripts/dependency-health.mjs, which is an
// unrelated, already-shipped, pipeline-wired check that only validates
// Nitro's own build-output path resolution (see that file's header comment).
// This script analyzes the actual npm package tree -- outdated packages,
// `npm audit` vulnerabilities, duplicate resolved versions, peer-dependency
// warnings, and a best-effort "unused dependency" heuristic -- and writes a
// single JSON report that src/lib/system-health/dependencyHealth.ts fetches
// at runtime. The React dashboard NEVER re-runs npm audit/outdated/ls itself
// (see the module spec: these are backend/CLI/build-time only) -- it only
// reads whatever this script last produced.
//
// Deliberately NOT wired into `npm run build`'s postbuild chain: npm
// audit/outdated need registry access and can take several seconds, which is
// wasted cost on every single build (including ones Vercel runs per preview
// deploy) for data that only needs to be fresh on a manual/CI/pre-commit
// cadence (see the module spec, section 18). Run explicitly via
// `npm run system-health:dependencies`.
//
// Every network-dependent step is individually try/caught: if `npm audit` or
// `npm outdated` can't reach the registry (offline dev machine, sandboxed
// CI), that section of the report is marked unavailable rather than crashing
// the whole script or silently reporting a fake "0 vulnerabilities" -- see
// FUNDAMENTAL RULE in the module spec: no data is presented as real unless
// it was actually measured.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, dirname, join } from "node:path";
import { resolveNitroPublicDir } from "./lib/nitro-output.mjs";

const execFileAsync = promisify(execFile);
const ROOT_DIR = resolve(fileURLToPath(import.meta.url), "../..");
const NPM_CMD = process.platform === "win32" ? "npm.cmd" : "npm";

// A source-reference scan across these roots backs the "unused dependency"
// heuristic below -- see analyzeUnused()'s own doc comment for exactly what
// it can and can't prove.
const SOURCE_ROOTS = ["src", "scripts"];

async function runJson(args, { allowNonZeroExit = true } = {}) {
  try {
    const { stdout } = await execFileAsync(NPM_CMD, args, {
      cwd: ROOT_DIR,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { ok: true, data: JSON.parse(stdout) };
  } catch (err) {
    // npm exits non-zero for `outdated`/`audit`/`ls` whenever they find
    // *anything* to report -- that's the normal, successful case here, not a
    // failure. err.stdout still carries the JSON in that case.
    if (allowNonZeroExit && typeof err.stdout === "string" && err.stdout.trim().length > 0) {
      try {
        return { ok: true, data: JSON.parse(err.stdout) };
      } catch {
        // fall through to the failure branch below
      }
    }
    return { ok: false, reason: err.shortMessage || err.message || String(err) };
  }
}

function parseVersion(v) {
  if (typeof v !== "string") return null;
  const match = /^\D*(\d+)\.(\d+)\.(\d+)/.exec(v);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

/** Simplified semver bump classifier -- exact for well-formed x.y.z versions, which covers this project's npm registry dependencies. Not a full semver-range resolver. */
function classifyBump(installed, latest) {
  const a = parseVersion(installed);
  const b = parseVersion(latest);
  if (!a || !b) return "unknown";
  if (b.major > a.major) return "major";
  if (b.major === a.major && b.minor > a.minor) return "minor";
  if (b.major === a.major && b.minor === a.minor && b.patch > a.patch) return "patch";
  return "none";
}

async function analyzeOutdated() {
  const result = await runJson(["outdated", "--json", "--long"]);
  if (!result.ok) return { available: false, reason: result.reason, byPackage: {} };
  // `npm outdated --json` returns `{}` (not an error) when nothing is outdated.
  return { available: true, byPackage: result.data ?? {} };
}

async function analyzeAudit() {
  const result = await runJson(["audit", "--json"]);
  if (!result.ok) return { available: false, reason: result.reason };
  const data = result.data ?? {};
  const counts = data.metadata?.vulnerabilities ?? null;
  return {
    available: true,
    counts: counts
      ? {
          critical: counts.critical ?? 0,
          high: counts.high ?? 0,
          medium: counts.moderate ?? 0,
          low: counts.low ?? 0,
        }
      : { critical: 0, high: 0, medium: 0, low: 0 },
    byPackage: data.vulnerabilities ?? {},
  };
}

/** Walks `npm ls --all --json`'s dependency tree to find every distinct resolved version of each package name, and collects npm's own reported tree `problems` (peer-dependency conflicts/missing peers, invalid resolutions). */
async function analyzeTree() {
  const result = await runJson(["ls", "--all", "--json"]);
  if (!result.ok) return { available: false, reason: result.reason };
  const data = result.data ?? {};
  const versionsByName = new Map();
  const seen = new Set();

  function walk(node) {
    if (!node || typeof node !== "object") return;
    for (const [name, dep] of Object.entries(node.dependencies ?? {})) {
      const version = dep.version;
      if (version) {
        if (!versionsByName.has(name)) versionsByName.set(name, new Set());
        versionsByName.get(name).add(version);
      }
      const key = `${name}@${version ?? "?"}`;
      if (!seen.has(key)) {
        seen.add(key);
        walk(dep);
      }
    }
  }
  walk(data);

  const duplicates = new Map();
  for (const [name, versions] of versionsByName) {
    if (versions.size > 1) duplicates.set(name, [...versions]);
  }

  const peerWarnings = (Array.isArray(data.problems) ? data.problems : []).filter((p) =>
    /peer dep|peer dependency/i.test(p),
  );

  return { available: true, duplicates, peerWarnings, versionsByName };
}

/**
 * Best-effort "possibly unused" heuristic: a direct dependency is flagged
 * only if its name never appears in any `import`/`require` specifier under
 * src/ or scripts/, AND it isn't one of the well-known categories that are
 * legitimately never imported by name (CSS/build tooling driven purely by
 * config file presence, type-only packages, etc.).
 *
 * This can produce false positives (e.g. a package only referenced from a
 * config file this scan doesn't parse) -- it is reported as a heuristic
 * signal for manual review, never as a confirmed fact, per the module's
 * "never present fabricated certainty" rule.
 */
async function analyzeUnused(pkgJson) {
  const directDeps = [
    ...Object.keys(pkgJson.dependencies ?? {}),
    ...Object.keys(pkgJson.devDependencies ?? {}),
  ];
  const NEVER_FLAG = new Set([
    "typescript",
    "eslint",
    "prettier",
    "vite",
    "tailwindcss",
    "@tailwindcss/vite",
    "postcss",
    "autoprefixer",
    "patch-package",
    "@types/node",
    "@types/react",
    "@types/react-dom",
    "@vitejs/plugin-react",
    "eslint-config-prettier",
    "eslint-plugin-prettier",
    "eslint-plugin-react-hooks",
    "eslint-plugin-react-refresh",
    "typescript-eslint",
    "globals",
    "@eslint/js",
    "vite-tsconfig-paths",
    "vite-plugin-pwa",
    "workbox-build",
    "nitro",
    "canvas",
    "rollup",
  ]);

  const files = [];
  async function collect(dir) {
    let entries;
    try {
      entries = await import("node:fs/promises").then((fs) =>
        fs.readdir(dir, { withFileTypes: true }),
      );
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        await collect(full);
      } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
        files.push(full);
      }
    }
  }
  for (const root of SOURCE_ROOTS) await collect(join(ROOT_DIR, root));

  const sourceText = (
    await Promise.all(files.map((f) => readFile(f, "utf8").catch(() => "")))
  ).join("\n");

  const unused = directDeps.filter((name) => {
    if (NEVER_FLAG.has(name)) return false;
    const pattern = new RegExp(
      `from\\s+["']${escapeRegExp(name)}(?:/[^"']*)?["']|require\\(\\s*["']${escapeRegExp(name)}(?:/[^"']*)?["']\\s*\\)`,
    );
    return !pattern.test(sourceText);
  });

  return { available: true, unused };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPackages({ pkgJson, outdated, audit, tree }) {
  const directDeps = new Map([
    ...Object.entries(pkgJson.dependencies ?? {}).map(([n, v]) => [n, { type: "dependency", range: v }]),
    ...Object.entries(pkgJson.devDependencies ?? {}).map(([n, v]) => [
      n,
      { type: "devDependency", range: v },
    ]),
  ]);

  const names = new Set([
    ...directDeps.keys(),
    ...(outdated.available ? Object.keys(outdated.byPackage) : []),
    ...(audit.available ? Object.keys(audit.byPackage) : []),
  ]);

  const packages = [];
  for (const name of names) {
    const direct = directDeps.get(name);
    const outdatedInfo = outdated.available ? outdated.byPackage[name] : undefined;
    const auditInfo = audit.available ? audit.byPackage[name] : undefined;
    const resolvedVersions = tree.available ? tree.versionsByName?.get(name) : undefined;
    const installed =
      outdatedInfo?.current ?? [...(resolvedVersions ?? [])][0] ?? direct?.range?.replace(/^[\^~]/, "") ?? "?";
    const latest = outdatedInfo?.latest ?? installed;
    const updateType = outdatedInfo ? classifyBump(installed, latest) : "none";
    const isDuplicate = tree.available && tree.duplicates.has(name);

    let severity = "none";
    let vulnerability;
    if (auditInfo) {
      const worst = Array.isArray(auditInfo.severity) ? auditInfo.severity[0] : auditInfo.severity;
      severity = worst ?? "low";
      vulnerability = {
        severity,
        via: (auditInfo.via ?? [])
          .map((v) => (typeof v === "string" ? v : v.title))
          .filter(Boolean),
        minPatchedVersion:
          auditInfo.fixAvailable && typeof auditInfo.fixAvailable === "object"
            ? auditInfo.fixAvailable.version
            : null,
        fixIsBreaking:
          auditInfo.fixAvailable && typeof auditInfo.fixAvailable === "object"
            ? Boolean(auditInfo.fixAvailable.isSemVerMajor)
            : null,
      };
    }

    let recommendation;
    if (vulnerability && updateType === "major") {
      recommendation = "⚠️ BREAKING CHANGE POSSIBLE — Manual review required";
    } else if (vulnerability?.minPatchedVersion) {
      recommendation = `Apply security patch → ${vulnerability.minPatchedVersion}`;
    } else if (updateType === "major") {
      recommendation = "⚠️ BREAKING CHANGE POSSIBLE — Manual review required";
    } else if (updateType === "minor" || updateType === "patch") {
      recommendation = `Safe to update → ${latest}`;
    } else if (isDuplicate) {
      recommendation = "Duplicate resolved versions in the tree — review with npm dedupe";
    } else {
      recommendation = "Up to date";
    }

    packages.push({
      name,
      installed,
      latest,
      type: direct?.type ?? "transitive",
      directness: direct ? "direct" : "transitive",
      updateType,
      isOutdated: Boolean(outdatedInfo),
      severity,
      vulnerability: vulnerability ?? null,
      isDuplicate,
      duplicateVersions: isDuplicate ? [...tree.duplicates.get(name)] : [],
      recommendation,
    });
  }

  return packages.sort((a, b) => a.name.localeCompare(b.name));
}

function scoreFromCounts({ total, outdatedCount, vulnerable, duplicates, peerWarnings }) {
  if (total === 0) return 100;
  let score = 100;
  score -= Math.min(40, vulnerable * 4);
  score -= Math.min(25, outdatedCount * 1.5);
  score -= Math.min(15, duplicates * 3);
  score -= Math.min(10, peerWarnings * 2);
  return Math.max(0, Math.round(score));
}

async function main() {
  const pkgJson = JSON.parse(await readFile(join(ROOT_DIR, "package.json"), "utf8"));

  console.log("[npm-dependency-report] running npm outdated / npm audit / npm ls ...");
  const [outdated, audit, tree] = await Promise.all([
    analyzeOutdated(),
    analyzeAudit(),
    analyzeTree(),
  ]);
  const unused = await analyzeUnused(pkgJson);

  const packages = buildPackages({ pkgJson, outdated, audit, tree });
  const outdatedCount = packages.filter((p) => p.isOutdated).length;
  const vulnerableCount = packages.filter((p) => p.severity !== "none").length;
  const duplicateCount = tree.available ? tree.duplicates.size : 0;

  const score =
    outdated.available || audit.available || tree.available
      ? scoreFromCounts({
          total: packages.length,
          outdatedCount,
          vulnerable: vulnerableCount,
          duplicates: duplicateCount,
          peerWarnings: tree.available ? tree.peerWarnings.length : 0,
        })
      : null;

  const report = {
    generatedAt: new Date().toISOString(),
    score,
    scans: {
      outdated: outdated.available,
      audit: audit.available,
      tree: tree.available,
      unused: unused.available,
    },
    dependencies: {
      total: packages.length,
      outdated: outdated.available ? outdatedCount : null,
      vulnerable: audit.available ? vulnerableCount : null,
      unused: unused.available ? unused.unused.length : null,
      duplicates: tree.available ? duplicateCount : null,
      peerWarnings: tree.available ? tree.peerWarnings.length : null,
    },
    security: audit.available
      ? { available: true, ...audit.counts }
      : { available: false, reason: audit.reason ?? "npm audit not run" },
    unusedHeuristic: unused.available
      ? { packages: unused.unused, note: "Heuristic (source-import scan) — verify manually before removing." }
      : { packages: [], note: "Not scanned" },
    peerWarnings: tree.available ? tree.peerWarnings : [],
    packages,
  };

  const { publicDir } = await resolveNitroPublicDir(ROOT_DIR).catch(() => ({ publicDir: null }));
  const targets = [join(ROOT_DIR, "public", "reports", "dependency-health.json")];
  if (publicDir) targets.push(join(publicDir, "reports", "dependency-health.json"));

  for (const target of targets) {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(report, null, 2), "utf8");
  }

  console.log(
    `[npm-dependency-report] wrote report (score: ${score ?? "N/A"}, ${packages.length} packages) to:`,
  );
  for (const target of targets) console.log(`  - ${target}`);
}

main().catch((err) => {
  console.error("[npm-dependency-report] FAILED --", err);
  process.exit(1);
});
