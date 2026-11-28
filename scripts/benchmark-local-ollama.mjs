#!/usr/bin/env node
import { performance } from "node:perf_hooks";

const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";
const models = ["qwen3.5:4b", "qwen3.5:9b-q4_K_M"];
const profiles = [
  { name: "local-balanced", fast: models[1], reasoning: models[1] },
  { name: "local-lightweight", fast: models[0], reasoning: models[0] },
  { name: "local-dual-model", fast: models[0], reasoning: models[1] },
];
const timeoutMs = Number(process.env.OLLAMA_BENCHMARK_TIMEOUT_MS ?? 180_000);
const tool = {
  type: "function",
  function: {
    name: "list_clubs",
    description: "List clubs in one department.",
    parameters: {
      type: "object",
      properties: { departmentCode: { type: "string" } },
      required: ["departmentCode"],
    },
  },
};
const structuredSchema = {
  type: "object",
  properties: { answer: { type: "string" }, confidence: { type: "number" } },
  required: ["answer", "confidence"],
};

async function post(path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Ollama ${path} failed with HTTP ${response.status}.`);
  return response.json();
}

function sample(label, started, data, checks = {}) {
  const generated = Number(data.eval_count ?? 0);
  const generationSeconds = Number(data.eval_duration ?? 0) / 1e9;
  return {
    label,
    wallMs: Math.round(performance.now() - started),
    modelLoadMs: Math.round(Number(data.load_duration ?? 0) / 1e6),
    promptEvalMs: Math.round(Number(data.prompt_eval_duration ?? 0) / 1e6),
    generationMs: Math.round(generationSeconds * 1000),
    promptTokens: data.prompt_eval_count ?? null,
    generatedTokens: data.eval_count ?? null,
    tokensPerSecond: generationSeconds > 0 ? Number((generated / generationSeconds).toFixed(2)) : null,
    ...checks,
  };
}

const results = [];
for (const model of models) {
  const firstStarted = performance.now();
  const first = await post("/api/chat", {
    model,
    messages: [{ role: "user", content: "What is 2 plus 2? Reply with only the number." }],
    stream: false,
    think: false,
    keep_alive: "10m",
    options: { num_ctx: 4096, num_predict: 24, temperature: 0 },
  });
  results.push({ model, ...sample("cold_text", firstStarted, first, { correct: first.message?.content?.trim() === "4" }) });

  const toolStarted = performance.now();
  const withTool = await post("/api/chat", {
    model,
    messages: [{ role: "user", content: "Call list_clubs exactly once with departmentCode CSE. Do not answer in text." }],
    tools: [tool],
    stream: false,
    think: false,
    keep_alive: "10m",
    options: { num_ctx: 4096, num_predict: 96, temperature: 0 },
  });
  const proposed = withTool.message?.tool_calls?.[0];
  const proposedArgs = proposed?.function?.arguments;
  results.push({
    model,
    ...sample("native_tool_call", toolStarted, withTool, {
      toolName: proposed?.function?.name ?? null,
      departmentCode: proposedArgs?.departmentCode ?? null,
      correctToolCall: proposed?.function?.name === "list_clubs" && proposedArgs?.departmentCode === "CSE",
    }),
  });

  const jsonStarted = performance.now();
  const structured = await post("/api/chat", {
    model,
    messages: [{ role: "user", content: "Return the answer 4 and confidence 1." }],
    format: structuredSchema,
    stream: false,
    think: false,
    keep_alive: "10m",
    options: { num_ctx: 4096, num_predict: 64, temperature: 0 },
  });
  let parsed;
  try { parsed = JSON.parse(structured.message?.content ?? ""); } catch { parsed = undefined; }
  results.push({
    model,
    ...sample("structured_output", jsonStarted, structured, {
      validSchema: typeof parsed?.answer === "string" && typeof parsed?.confidence === "number",
      answerCorrect: parsed?.answer === "4",
    }),
  });

  await post("/api/generate", { model, prompt: "", stream: false, keep_alive: 0, options: { num_predict: 0 } });
}

const profileResults = [];
for (const profile of profiles) {
  const fastStarted = performance.now();
  const fast = await post("/api/chat", {
    model: profile.fast,
    messages: [{ role: "user", content: "What is 2 plus 2? Reply with only the number." }],
    stream: false,
    think: false,
    keep_alive: "10m",
    options: { num_ctx: 4096, num_predict: 24, temperature: 0 },
  });
  const reasoningStarted = performance.now();
  const reasoning = await post("/api/chat", {
    model: profile.reasoning,
    messages: [{ role: "user", content: "Call list_clubs exactly once with departmentCode CSE. Do not answer in text." }],
    tools: [tool],
    stream: false,
    think: false,
    keep_alive: "10m",
    options: { num_ctx: 4096, num_predict: 96, temperature: 0 },
  });
  const proposal = reasoning.message?.tool_calls?.[0];
  profileResults.push({
    profile: profile.name,
    fastModel: profile.fast,
    fast: sample("fast_slot_text", fastStarted, fast, { correct: fast.message?.content?.trim() === "4" }),
    reasoningModel: profile.reasoning,
    reasoning: sample("reasoning_slot_tool_call", reasoningStarted, reasoning, {
      toolName: proposal?.function?.name ?? null,
      departmentCode: proposal?.function?.arguments?.departmentCode ?? null,
      correctToolCall: proposal?.function?.name === "list_clubs" && proposal?.function?.arguments?.departmentCode === "CSE",
    }),
  });
  await post("/api/generate", { model: profile.reasoning, prompt: "", stream: false, keep_alive: 0, options: { num_predict: 0 } });
}

console.log(JSON.stringify({ baseUrl, models, profiles, context: 4096, maxParallel: 1, modelResults: results, profileResults }, null, 2));
