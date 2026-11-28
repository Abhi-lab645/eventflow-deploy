#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX_PATH = path.join(REPO_ROOT, "graphify-out", "schema-index.json");

function usage() {
  return [
    "Usage: node scripts/query-schema-index.mjs <ModelName>",
    "       node scripts/query-schema-index.mjs --search <term>",
    "       node scripts/query-schema-index.mjs --list",
    "       node scripts/query-schema-index.mjs <ModelName> --json",
  ].join("\n");
}

function loadIndex() {
  if (!fs.existsSync(INDEX_PATH)) {
    throw new Error(
      `Missing ${INDEX_PATH}. Run node scripts/generate-schema-index.mjs --update first.`,
    );
  }
  return JSON.parse(fs.readFileSync(INDEX_PATH, "utf8"));
}

function printModel(model, asJson) {
  if (asJson) {
    console.log(JSON.stringify(model, null, 2));
    return;
  }
  console.log(`model ${model.name}`);
  console.log(`module: ${model.module.number ?? "unassigned"} — ${model.module.title}`);
  console.log(`source: ${model.source.start}-${model.source.end}`);
  if (model.mappedName) console.log(`table: ${model.mappedName}`);
  console.log("fields:");
  for (const field of model.fields) {
    console.log(`  - ${field.name}: ${field.type} (line ${field.source.start})`);
  }
  console.log("relationships:");
  for (const relationship of model.relationships) {
    const relationName = relationship.relationName ? ` [${relationship.relationName}]` : "";
    console.log(
      `  - ${relationship.field} -> ${relationship.targetModel}${relationName} (line ${relationship.source.start})`,
    );
  }
  console.log("unique constraints:");
  if (model.uniqueConstraints.length === 0) console.log("  - none");
  for (const constraint of model.uniqueConstraints) {
    console.log(
      `  - (${constraint.fields.join(", ")})${constraint.name ? ` named ${constraint.name}` : ""} (line ${constraint.source.start})`,
    );
  }
}

function main(argv) {
  const asJson = argv.includes("--json");
  const filtered = argv.filter((argument) => argument !== "--json");
  const index = loadIndex();
  if (filtered.includes("--help") || filtered.includes("-h") || filtered.length === 0) {
    console.log(usage());
    return;
  }
  if (filtered[0] === "--list") {
    for (const model of index.models) console.log(model.name);
    return;
  }
  if (filtered[0] === "--search") {
    const term = filtered[1]?.toLowerCase();
    if (!term) throw new Error("--search requires a term.");
    const matches = index.models.filter((model) => model.name.toLowerCase().includes(term));
    if (asJson) console.log(JSON.stringify(matches, null, 2));
    else
      for (const model of matches)
        console.log(`${model.name} (lines ${model.source.start}-${model.source.end})`);
    return;
  }

  const name = filtered[0];
  const model = index.models.find((candidate) => candidate.name === name);
  if (!model) {
    const suggestions = index.models
      .filter((candidate) => candidate.name.toLowerCase().includes(name.toLowerCase()))
      .map((candidate) => candidate.name);
    throw new Error(
      suggestions.length
        ? `Model '${name}' not found. Did you mean: ${suggestions.join(", ")}?`
        : `Model '${name}' not found. Use --search <term> or --list.`,
    );
  }
  printModel(model, asJson);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error(usage());
  process.exitCode = 1;
}
