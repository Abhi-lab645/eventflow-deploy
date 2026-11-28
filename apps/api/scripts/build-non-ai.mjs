import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(apiRoot, "../..");
const require = createRequire(import.meta.url);

// Resolve esbuild bundled alongside tsx without modifying pnpm-lock.yaml.
const tsxPkgDir = path.dirname(require.resolve("tsx/package.json"));
const pnpmModulesDir = path.resolve(tsxPkgDir, "..");
const esbuildEntry = fs.existsSync(path.join(pnpmModulesDir, "esbuild", "lib", "main.js"))
  ? path.join(pnpmModulesDir, "esbuild", "lib", "main.js")
  : require.resolve("esbuild");
const esbuild = require(esbuildEntry);

const apiPkg = JSON.parse(fs.readFileSync(path.join(apiRoot, "package.json"), "utf8"));
const externalPackages = [
  ...Object.keys(apiPkg.dependencies || {}).filter((dep) => dep !== "@eventflow/shared"),
  "@prisma/client",
  "prisma",
];

const outfile = path.join(apiRoot, "dist", "server.non-ai.mjs");

const result = await esbuild.build({
  entryPoints: [path.join(apiRoot, "src", "server.non-ai.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  metafile: true,
  external: externalPackages,
  banner: {
    js: 'import { createRequire as __efCreateRequire } from "node:module"; const require = __efCreateRequire(import.meta.url);',
  },
  logLevel: "info",
});

// Verify zero frozen AI implementation files were pulled into the non-AI artifact.
const forbiddenAiPatterns = [
  "src/core/agent-runtime",
  "src/core/llm-gateway",
  "src/core/mock-llm-gateway",
  "src/core/intent-router",
  "src/core/context-builder",
  "src/core/tool-registry",
  "src/core/llm/",
  "src/specialists/",
  "src/modules/13-agent/",
];

const inputs = Object.keys(result.metafile?.inputs || {});
const leaked = inputs.filter((inputPath) =>
  forbiddenAiPatterns.some((pattern) => inputPath.replace(/\\/g, "/").includes(pattern)),
);

if (leaked.length > 0) {
  console.error("ERROR: Frozen AI modules leaked into non-AI production bundle:", leaked);
  process.exit(1);
}

console.log(`Built non-AI production server cleanly (${inputs.length} input files bundled into ${path.relative(repoRoot, outfile)}).`);
