#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const DEFAULT_SCHEMA_PATH = path.join(REPO_ROOT, "packages/db/prisma/schema.prisma");
const DEFAULT_OUTPUT_DIR = path.join(REPO_ROOT, "graphify-out");
const INDEX_FILENAME = "schema-index.json";
const SUMMARY_FILENAME = "SCHEMA_SUMMARY.md";
const FORMAT_VERSION = 1;

function lineRange(startLine, endLine = startLine) {
  return { start: startLine, end: endLine };
}

function stripInlineComment(value) {
  let quote = null;
  for (let index = 0; index < value.length - 1; index += 1) {
    const character = value[index];
    if (character === '"' && value[index - 1] !== "\\") {
      quote = quote === null ? '"' : null;
    }
    if (quote === null && character === "/" && value[index + 1] === "/") {
      return value.slice(0, index);
    }
  }
  return value;
}

function splitAttributes(value) {
  const attributes = [];
  let start = -1;
  let depth = 0;
  let quote = null;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === '"' && value[index - 1] !== "\\") {
      quote = quote === null ? '"' : null;
      continue;
    }
    if (quote !== null) continue;
    if (character === "@" && value[index + 1] === "@") {
      index += 1;
      continue;
    }
    if (character === "@" && depth === 0) {
      if (start >= 0) attributes.push(value.slice(start, index).trim());
      start = index;
      continue;
    }
    if (character === "(") depth += 1;
    if (character === ")") depth = Math.max(0, depth - 1);
  }
  if (start >= 0) attributes.push(value.slice(start).trim());
  return attributes.filter(Boolean);
}

function parseAttribute(raw) {
  const match = raw.match(/^@([A-Za-z_][A-Za-z0-9_]*)(?:\((.*)\))?$/s);
  if (!match) return { name: raw.replace(/^@/, ""), args: null, raw };
  return { name: match[1], args: match[2] ?? null, raw };
}

function parseListArgument(args, key) {
  if (!args) return [];
  const match = args.match(new RegExp(`${key}\\s*:\\s*\\[([^\\]]*)\\]`, "s"));
  if (!match) return [];
  return match[1]
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function parseFirstListArgument(args) {
  if (!args) return [];
  const match = args.match(/\[([^\]]*)\]/s);
  if (!match) return [];
  return match[1]
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function parseStringArgument(args) {
  const match = args?.match(/^\s*"((?:\\.|[^"\\])*)"/s);
  return match ? match[1] : null;
}

function parseNamedStringArgument(args, key) {
  const match = args?.match(new RegExp(`${key}\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, "s"));
  return match ? match[1] : null;
}

function parseField(trimmed, sourceLine) {
  const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([^\s]+)(?:\s+(.*))?$/s);
  if (!match) return null;
  const [, name, declaredType, attributeText = ""] = match;
  const isList = declaredType.endsWith("[]");
  const withoutList = isList ? declaredType.slice(0, -2) : declaredType;
  const isOptional = withoutList.endsWith("?");
  const baseType = isOptional ? withoutList.slice(0, -1) : withoutList;
  const attributes = splitAttributes(attributeText).map(parseAttribute);
  return {
    name,
    type: declaredType,
    baseType,
    isList,
    isOptional,
    attributes,
    source: lineRange(sourceLine),
  };
}

function parseConstraint(trimmed, sourceLine) {
  const attribute = parseAttribute(trimmed.replace(/^@@/, "@"));
  return {
    kind: attribute.name,
    fields: parseListArgument(attribute.args, "fields").length
      ? parseListArgument(attribute.args, "fields")
      : parseFirstListArgument(attribute.args),
    name:
      parseNamedStringArgument(attribute.args, "name") ??
      (attribute.name === "map" ? parseStringArgument(attribute.args) : null),
    attributes: attribute,
    source: lineRange(sourceLine),
  };
}

function moduleKey(moduleInfo) {
  return moduleInfo?.number ?? "unassigned";
}

function cloneModule(moduleInfo) {
  return moduleInfo
    ? { number: moduleInfo.number, title: moduleInfo.title, sourceLine: moduleInfo.sourceLine }
    : { number: null, title: "Unassigned", sourceLine: null };
}

function parsePrismaSchema(sourceText) {
  const lines = sourceText.split(/\r?\n/);
  const models = [];
  const enums = [];
  const modules = new Map();
  let currentModule = null;
  let active = null;

  const ensureModule = (moduleInfo) => {
    const key = moduleKey(moduleInfo);
    if (!modules.has(key)) {
      modules.set(key, {
        ...cloneModule(moduleInfo),
        key,
        models: [],
        enums: [],
        source: lineRange(moduleInfo?.sourceLine ?? 1),
      });
    }
    return modules.get(key);
  };

  const finishBlock = (endLine) => {
    if (!active) return;
    const module = ensureModule(active.module);
    const block = {
      name: active.name,
      module: cloneModule(active.module),
      source: lineRange(active.startLine, endLine),
    };
    if (active.kind === "model") {
      const model = {
        ...block,
        fields: active.fields,
        relationships: [],
        uniqueConstraints: [],
        indexes: [],
        primaryKey: null,
        mappedName: null,
      };
      for (const field of model.fields) {
        for (const attribute of field.attributes) {
          if (attribute.name === "unique") {
            model.uniqueConstraints.push({
              kind: "field",
              fields: [field.name],
              name: parseStringArgument(attribute.args),
              attributes: attribute,
              source: field.source,
            });
          }
          if (attribute.name === "id") {
            model.primaryKey = {
              kind: "field",
              fields: [field.name],
              source: field.source,
            };
          }
        }
      }
      for (const constraint of active.constraints) {
        if (constraint.kind === "unique") model.uniqueConstraints.push(constraint);
        else if (constraint.kind === "index") model.indexes.push(constraint);
        else if (constraint.kind === "id") model.primaryKey = constraint;
        else if (constraint.kind === "map") model.mappedName = constraint.name;
      }
      models.push(model);
      module.models.push(model.name);
    } else {
      const enumBlock = { ...block, values: active.values };
      enums.push(enumBlock);
      module.enums.push(enumBlock.name);
    }
    module.source.end = Math.max(module.source.end, endLine);
    active = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const sourceLine = index + 1;
    const rawLine = lines[index];
    const trimmed = stripInlineComment(rawLine).trim();
    const moduleMatch = rawLine.match(/^\s*\/\/\s*MODULE\s+([0-9]+)\s*:\s*(.+?)\s*$/i);

    if (!active) {
      if (moduleMatch) {
        currentModule = {
          number: moduleMatch[1],
          title: moduleMatch[2],
          sourceLine,
        };
        ensureModule(currentModule);
        continue;
      }
      const blockMatch = trimmed.match(/^(model|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{$/);
      if (blockMatch) {
        active = {
          kind: blockMatch[1],
          name: blockMatch[2],
          startLine: sourceLine,
          module: currentModule,
          fields: [],
          values: [],
          constraints: [],
        };
      }
      continue;
    }

    if (trimmed === "}") {
      finishBlock(sourceLine);
      continue;
    }
    if (!trimmed || trimmed.startsWith("//")) continue;

    if (active.kind === "enum") {
      const valueMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/s);
      if (valueMatch) {
        active.values.push({
          name: valueMatch[1],
          attributes: splitAttributes(valueMatch[2] ?? "").map(parseAttribute),
          source: lineRange(sourceLine),
        });
      }
      continue;
    }

    if (trimmed.startsWith("@@")) {
      active.constraints.push(parseConstraint(trimmed, sourceLine));
      continue;
    }
    const field = parseField(trimmed, sourceLine);
    if (field) active.fields.push(field);
  }
  if (active) finishBlock(lines.length);

  const modelNames = new Set(models.map((model) => model.name));
  for (const model of models) {
    for (const field of model.fields) {
      const relation = field.attributes.find((attribute) => attribute.name === "relation");
      if (!relation && !modelNames.has(field.baseType)) continue;
      if (!modelNames.has(field.baseType)) continue;
      model.relationships.push({
        field: field.name,
        targetModel: field.baseType,
        relationName: parseStringArgument(relation?.args),
        fields: parseListArgument(relation?.args, "fields"),
        references: parseListArgument(relation?.args, "references"),
        onDelete: relation?.args?.match(/onDelete\s*:\s*([A-Za-z_]+)/)?.[1] ?? null,
        onUpdate: relation?.args?.match(/onUpdate\s*:\s*([A-Za-z_]+)/)?.[1] ?? null,
        source: field.source,
      });
    }
  }

  const orderedModules = [...modules.values()]
    .sort((left, right) => (left.source.start ?? 0) - (right.source.start ?? 0))
    .map((module) => ({
      ...module,
      models: [...module.models],
      enums: [...module.enums],
    }));

  const modelIndex = Object.fromEntries(
    models.map((model) => [
      model.name,
      {
        name: model.name,
        module: model.module,
        source: model.source,
        mappedName: model.mappedName,
        fieldCount: model.fields.length,
        relationshipCount: model.relationships.length,
        uniqueConstraintCount: model.uniqueConstraints.length,
      },
    ]),
  );

  return {
    formatVersion: FORMAT_VERSION,
    models,
    enums,
    modules: orderedModules,
    modelIndex,
  };
}

function formatFields(model) {
  return model.fields
    .filter(
      (field) => !model.relationships.some((relationship) => relationship.field === field.name),
    )
    .map((field) => `${field.name}: ${field.type}`)
    .join(", ");
}

function formatRelationships(model) {
  const labels = model.relationships.map((relationship) => {
    const relationName = relationship.relationName ? ` [${relationship.relationName}]` : "";
    return `${relationship.field} → ${relationship.targetModel}${relationName}`;
  });
  if (labels.length <= 8) return labels.join(", ");
  return `${labels.slice(0, 8).join(", ")}, … (+${labels.length - 8})`;
}

function formatConstraints(model) {
  const constraints = model.uniqueConstraints.map((constraint) => {
    const name = constraint.name ? ` named ${constraint.name}` : "";
    return `(${constraint.fields.join(", ")})${name}`;
  });
  return constraints.length ? constraints.join(", ") : "none";
}

function renderSchemaSummary(index) {
  const lines = [
    "# Prisma schema summary",
    "",
    `Source: \`${index.schemaPath}\``,
    `Schema SHA-256: \`${index.schemaSha256}\``,
    `Models: ${index.models.length} · Enums: ${index.enums.length}`,
    "",
    "This file is generated locally. Use `node scripts/query-schema-index.mjs <Model>` for a focused lookup.",
    "",
  ];
  const modelMap = new Map(index.models.map((model) => [model.name, model]));
  const enumMap = new Map(index.enums.map((enumBlock) => [enumBlock.name, enumBlock]));

  for (const module of index.modules) {
    lines.push(`## Module ${module.number ?? "—"} — ${module.title}`);
    lines.push("");
    for (const modelName of module.models) {
      const model = modelMap.get(modelName);
      if (!model) continue;
      const table = model.mappedName ? `, table \`${model.mappedName}\`` : "";
      lines.push(
        `- **${model.name}** (lines ${model.source.start}–${model.source.end}${table}) — fields: ${formatFields(model)}; relations: ${formatRelationships(model) || "none"}; unique: ${formatConstraints(model)}`,
      );
    }
    for (const enumName of module.enums) {
      const enumBlock = enumMap.get(enumName);
      if (!enumBlock) continue;
      lines.push(
        `- **enum ${enumBlock.name}** (lines ${enumBlock.source.start}–${enumBlock.source.end}) — values: ${enumBlock.values.map((value) => value.name).join(", ")}`,
      );
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

function readExistingIndex(indexPath) {
  try {
    return JSON.parse(fs.readFileSync(indexPath, "utf8"));
  } catch {
    return null;
  }
}

function writeAtomic(targetPath, content) {
  const temporaryPath = `${targetPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporaryPath, content, "utf8");
  fs.renameSync(temporaryPath, targetPath);
}

export function buildSchemaIndex(sourceText, { schemaPath, schemaSha256 }) {
  return {
    generatedBy: "scripts/generate-schema-index.mjs",
    formatVersion: FORMAT_VERSION,
    schemaPath,
    schemaSha256,
    ...parsePrismaSchema(sourceText),
  };
}

export function generateSchemaIndex({
  schemaPath = DEFAULT_SCHEMA_PATH,
  outputDir = DEFAULT_OUTPUT_DIR,
  force = false,
  checkOnly = false,
} = {}) {
  const resolvedSchemaPath = path.resolve(schemaPath);
  const resolvedOutputDir = path.resolve(outputDir);
  const indexPath = path.join(resolvedOutputDir, INDEX_FILENAME);
  const summaryPath = path.join(resolvedOutputDir, SUMMARY_FILENAME);
  const sourceText = fs.readFileSync(resolvedSchemaPath, "utf8");
  const schemaSha256 = crypto.createHash("sha256").update(sourceText).digest("hex");
  const existing = readExistingIndex(indexPath);
  const unchanged =
    !force &&
    existing?.formatVersion === FORMAT_VERSION &&
    existing?.schemaSha256 === schemaSha256 &&
    fs.existsSync(summaryPath);

  if (unchanged) {
    return { status: "unchanged", indexPath, summaryPath, schemaSha256 };
  }
  if (checkOnly) {
    return { status: "stale", indexPath, summaryPath, schemaSha256 };
  }

  const relativeSchemaPath =
    path.relative(REPO_ROOT, resolvedSchemaPath) || path.basename(resolvedSchemaPath);
  const index = buildSchemaIndex(sourceText, {
    schemaPath: relativeSchemaPath,
    schemaSha256,
  });
  const summary = renderSchemaSummary(index);
  fs.mkdirSync(resolvedOutputDir, { recursive: true });
  writeAtomic(indexPath, `${JSON.stringify(index, null, 2)}\n`);
  writeAtomic(summaryPath, summary);
  return {
    status: "updated",
    indexPath,
    summaryPath,
    schemaSha256,
    modelCount: index.models.length,
    enumCount: index.enums.length,
  };
}

function usage() {
  return [
    "Usage: node scripts/generate-schema-index.mjs [--check|--update|--force]",
    "       [--schema <path>] [--out-dir <path>]",
    "",
    "The default mode is --update. It writes only when schema.prisma's SHA-256 changes.",
  ].join("\n");
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--check") options.checkOnly = true;
    else if (argument === "--update") options.checkOnly = false;
    else if (argument === "--force") options.force = true;
    else if (argument === "--schema") options.schemaPath = argv[++index];
    else if (argument === "--out-dir") options.outputDir = argv[++index];
    else if (argument === "--help" || argument === "-h") options.help = true;
    else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      console.log(usage());
      return;
    }
    const result = generateSchemaIndex(options);
    if (result.status === "unchanged") {
      console.log(`Schema unchanged; index is current (${result.schemaSha256.slice(0, 12)}…).`);
      return;
    }
    if (result.status === "stale") {
      console.error(`Schema index is stale or missing (${result.schemaSha256.slice(0, 12)}…).`);
      process.exitCode = 1;
      return;
    }
    console.log(`Schema index updated: ${result.modelCount} models, ${result.enumCount} enums.`);
    console.log(`  ${result.indexPath}`);
    console.log(`  ${result.summaryPath}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    console.error(usage());
    process.exitCode = 1;
  }
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) main();
