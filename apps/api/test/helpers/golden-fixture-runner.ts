import type { ToolRegistry } from "../../src/core/tool-registry";
import { MockLlmGateway, type MockScriptedTurn } from "../../src/core/mock-llm-gateway";
import type { LlmRequest, LlmResponse } from "../../src/core/llm/types";
import {
  type GoldenConversationFixture,
  GoldenConversationFixtureSchema,
} from "../fixtures/golden/schema";

export interface GoldenReplayOutcome {
  scenarioId: string;
  scenario: string;
  title: string;
  totalTurns: number;
  passedTurns: number;
  pendingDependencies: string[];
  success: boolean;
  history: Array<{
    turnId: string;
    request: LlmRequest;
    response: LlmResponse;
  }>;
}

/**
 * Replays a Golden Conversation fixture against a fresh, isolated MockLlmGateway.
 */
export async function runGoldenConversation(
  rawFixture: unknown,
  options?: {
    toolRegistry?: ToolRegistry;
  },
): Promise<GoldenReplayOutcome> {
  // 1. Validate fixture against Zod schema
  const fixture: GoldenConversationFixture =
    GoldenConversationFixtureSchema.parse(rawFixture);

  const pendingDependencies: string[] = [];

  // 2. Map fixture turns to MockScriptedTurn array
  const scriptedTurns: MockScriptedTurn[] = fixture.turns.map((turn) => {
    if (turn.pendingDomainDependency) {
      pendingDependencies.push(`[${turn.id}] ${turn.pendingDomainDependency}`);
    }

    return {
      id: turn.id,
      expectedSlot: turn.expectedRequest.modelSlot,
      expectedUserMessage: turn.expectedRequest.userMessageContains,
      expectedAllowedTools: turn.expectedRequest.allowedTools,
      response: {
        text: turn.mockResponse.text,
        toolCalls: turn.mockResponse.toolCalls?.map((tc, idx) => ({
          id: `call_${turn.id}_${idx}`,
          name: tc.name,
          arguments: tc.arguments,
        })),
        usage: turn.mockResponse.usage
          ? {
              promptTokens: turn.mockResponse.usage.promptTokens,
              completionTokens: turn.mockResponse.usage.completionTokens,
              totalTokens: turn.mockResponse.usage.totalTokens,
              reasoningTokens: turn.mockResponse.usage.reasoningTokens ?? null,
              cachedTokens: null,
              estimatedSpendPaise: null,
            }
          : undefined,
        publicSummary: turn.mockResponse.publicSummary,
        finishReason: turn.mockResponse.finishReason,
      },
    };
  });

  // 3. Construct isolated MockLlmGateway for this replay scenario
  const gateway = new MockLlmGateway({
    scenarioId: fixture.id,
    strictMatching: true,
    turns: scriptedTurns,
    toolRegistry: options?.toolRegistry,
  });

  const history: Array<{
    turnId: string;
    request: LlmRequest;
    response: LlmResponse;
  }> = [];

  let passedTurns = 0;

  // 4. Execute all scripted turns sequentially
  for (const turn of fixture.turns) {
    const userPrompt =
      turn.expectedRequest.userMessageContains || `Proceed with turn ${turn.id}`;

    const request: LlmRequest = {
      slot: turn.expectedRequest.modelSlot,
      messages: [
        {
          role: "user",
          content: userPrompt,
        },
      ],
      tools: turn.expectedRequest.allowedTools?.map((name) => ({
        name,
        description: `Mock schema declaration for ${name}`,
        parameters: { type: "object" },
      })),
      correlationId: `golden-${fixture.id}-${turn.id}`,
    };

    const response = await gateway.generate(request);

    // Verify response integrity
    if (response.text !== turn.mockResponse.text) {
      throw new Error(
        `Turn '${turn.id}' response mismatch: expected text '${turn.mockResponse.text}', got '${response.text}'`,
      );
    }

    if (turn.mockResponse.toolCalls) {
      if (response.toolCalls.length !== turn.mockResponse.toolCalls.length) {
        throw new Error(
          `Turn '${turn.id}' tool call count mismatch: expected ${turn.mockResponse.toolCalls.length}, got ${response.toolCalls.length}`,
        );
      }

      for (let i = 0; i < turn.mockResponse.toolCalls.length; i++) {
        const expectedTc = turn.mockResponse.toolCalls[i]!;
        const actualTc = response.toolCalls[i]!;
        if (actualTc.name !== expectedTc.name) {
          throw new Error(
            `Turn '${turn.id}' tool call #${i} mismatch: expected '${expectedTc.name}', got '${actualTc.name}'`,
          );
        }
      }
    }

    history.push({
      turnId: turn.id,
      request,
      response,
    });
    passedTurns++;
  }

  // 5. Verify all turns consumed
  gateway.assertAllTurnsConsumed();

  return {
    scenarioId: fixture.id,
    scenario: fixture.scenario,
    title: fixture.title,
    totalTurns: fixture.turns.length,
    passedTurns,
    pendingDependencies,
    success: passedTurns === fixture.turns.length,
    history,
  };
}
