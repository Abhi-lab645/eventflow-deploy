import { PrismaClient } from "../packages/db/dist/index.js";

const BASE_URL = process.env.API_URL || "http://localhost:4000";
const prisma = new PrismaClient({
  datasources: { db: { url: "postgresql://postgres:password@localhost:5432/eventflow?schema=public" } },
});

function maskToken(token) {
  if (!token) return "[NONE]";
  if (typeof token !== "string") return "[REDACTED]";
  if (token.length <= 12) return "[REDACTED]";
  return `${token.slice(0, 8)}...${token.slice(-6)} [REDACTED]`;
}

async function login(email, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(`Login failed for ${email}: ${res.status} ${await res.text()}`);
  }
  const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get("set-cookie")].filter(Boolean);
  const data = await res.json();
  const token = data.token || (data.data && data.data.token);
  return { email, token, cookies };
}

async function createConversation(cookieHeader, bearerToken, title) {
  const headers = { "Content-Type": "application/json" };
  if (cookieHeader) headers["Cookie"] = cookieHeader;
  if (bearerToken) headers["Authorization"] = `Bearer ${bearerToken}`;

  const res = await fetch(`${BASE_URL}/api/conversations`, {
    method: "POST",
    headers,
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error(`Create conversation failed: ${res.status} ${await res.text()}`);
  const json = await res.json();
  return json.conversation?.id || json.data?.id || json.id;
}

async function streamMessage(conversationId, message, cookieHeader, bearerToken) {
  const headers = {
    "Content-Type": "application/json",
    "Accept": "text/event-stream",
  };
  if (cookieHeader) headers["Cookie"] = cookieHeader;
  if (bearerToken) headers["Authorization"] = `Bearer ${bearerToken}`;

  const startTime = Date.now();
  const res = await fetch(`${BASE_URL}/api/conversations/${conversationId}/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify({ content: message }),
  });

  if (!res.ok) throw new Error(`Stream request failed: ${res.status} ${await res.text()}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const events = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() || "";

    for (const block of blocks) {
      if (!block.trim()) continue;
      const eventMatch = block.match(/^event:\s*(.+)$/m);
      const dataMatch = block.match(/^data:\s*(.+)$/m);
      if (eventMatch && dataMatch) {
        try {
          const parsed = {
            event: eventMatch[1].trim(),
            data: JSON.parse(dataMatch[1].trim()),
          };
          events.push(parsed);
          if (parsed.event === "tool_call") {
            console.log(`   [SSE tool_call] ${parsed.data.toolName}`);
          } else if (parsed.event === "delta") {
            process.stdout.write(parsed.data.text || "");
          }
        } catch (e) {
          console.error("Failed to parse SSE JSON:", dataMatch[1], e);
        }
      }
    }
  }

  const durationMs = Date.now() - startTime;
  return { events, durationMs };
}

export async function runTest(label, profileName) {
  console.log(`\n======================================================`);
  console.log(`Executing Verification: ${label} [Profile: ${profileName}]`);
  console.log(`======================================================`);

  const user = await login("organizer.aarav@iitb.ac.in", "DemoPass123!");
  const cookieHeader = user.cookies.join("; ");
  const convId = await createConversation(cookieHeader, user.token, `9B Verification ${profileName}`);
  console.log(`Conversation created: ${convId}`);

  console.log(`\nPrompt: "Are there any exams or holidays in December?"`);
  process.stdout.write("Agent Stream: ");

  const { events, durationMs } = await streamMessage(
    convId,
    "Are there any exams or holidays in December?",
    cookieHeader,
    user.token,
  );

  console.log(`\n\nStream finished in ${durationMs}ms (${(durationMs / 1000).toFixed(1)}s)`);

  const toolCalls = events.filter((e) => e.event === "tool_call").map((e) => e.data.toolName);
  const doneEvent = events.find((e) => e.event === "done");
  const finalResponse = doneEvent?.data?.finalResponse || doneEvent?.data?.finalContent || "";

  console.log(`- Tool calls observed: [${toolCalls.join(", ")}]`);
  console.log(`- check_academic_calendar executed: ${toolCalls.includes("check_academic_calendar") ? "YES [PASS]" : "NO [FAIL]"}`);
  console.log(`- Final response length: ${finalResponse.length} chars`);
  console.log(`- Response preview: ${finalResponse.slice(0, 160).replace(/\n/g, " ")}...`);

  // Inspect database persisted AgentRun
  const run = await prisma.agentRun.findFirst({
    where: { conversationId: convId },
    orderBy: { createdAt: "desc" },
    include: { toolExecutions: true },
  });

  if (!run) {
    console.error("   [FAIL] No AgentRun persisted in database!");
    return false;
  }

  console.log(`\nPersisted AgentRun Details:`);
  console.log(`- ID: ${run.id}`);
  console.log(`- Status: ${run.status} [${run.status === "COMPLETED" ? "PASS" : "FAIL"}]`);
  console.log(`- Total Execution Time: ${run.totalExecutionTimeMs}ms`);
  console.log(`- Step Count: ${run.stepCount} (limit: 8) [${run.stepCount <= 8 ? "PASS" : "FAIL"}]`);
  console.log(`- Tool Executions recorded: ${run.toolExecutions.length}`);
  for (const te of run.toolExecutions) {
    console.log(`  * Tool: ${te.toolName}, Status: ${te.status}, Duration: ${te.executionDurationMs}ms`);
  }
  console.log(`- Prompt Tokens: ${run.promptTokens}, Completion Tokens: ${run.completionTokens}, Total: ${run.totalTokens}`);

  return {
    success: run.status === "COMPLETED" && toolCalls.includes("check_academic_calendar"),
    durationMs,
    runId: run.id,
    tokens: run.totalTokens,
  };
}

async function main() {
  const profile = process.argv[2] || process.env.LLM_PROFILE || "local-balanced";
  const result = await runTest("December Academic Calendar", profile);
  await prisma.$disconnect();
  if (!result || !result.success) {
    console.error("Verification failed.");
    process.exit(1);
  }
  console.log("\n[SUCCESS] Verification passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
