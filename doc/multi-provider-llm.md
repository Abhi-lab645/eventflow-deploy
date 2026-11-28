# Multi-provider LLM configuration

The existing `LlmGateway` selects an adapter at process startup. AgentRuntime,
ToolRegistry, PolicyEngine, domain services, scoped database execution, quota
accounting, and confirmation handling remain provider independent.

## Providers and profiles

| `LLM_PROFILE` | Provider | Fast slot | Reasoning slot |
| --- | --- | --- | --- |
| `local-balanced` (default) | Ollama | `qwen3.5:9b-q4_K_M` | `qwen3.5:9b-q4_K_M` |
| `local-lightweight` | Ollama | `qwen3.5:4b` | `qwen3.5:4b` |
| `local-dual-model` | Ollama | `qwen3.5:4b` | `qwen3.5:9b-q4_K_M` |
| `remote-gemini` | Gemini | configurable | configurable |
| `remote-openrouter` | OpenRouter | configurable | configurable |
| `mock` | Mock | deterministic | deterministic |

Set `LLM_PROFILE` and its matching `LLM_PROVIDER` together. The profile selects
provider defaults; an explicit programmatic provider override selects that
provider's inferred profile. `LLM_FAST_MODEL` and `LLM_REASONING_MODEL` override the
selected slots, followed by provider-specific model variables and profile
defaults. Remote credentials are optional in local mode. The application does
not silently fall back between providers.

Ollama accepts only loopback HTTP URLs. Its adapter serializes inference, bounds
the wait queue, keeps one model resident, uses native tool calls and structured
output, and reports provider timing/usage. Ollama service settings for this
Mac were set for the current login session with `launchctl`: loopback listener,
one parallel request, one loaded model, 4096-token context, and a 10-minute
keep-alive. These session settings are not a persistent system LaunchAgent.
Existing Ollama models were left installed; no additional weights were fetched.

Example profile selection:

```env
LLM_PROFILE=remote-openrouter
LLM_PROVIDER=openrouter
OPENROUTER_FAST_MODEL=google/gemini-2.5-flash
OPENROUTER_REASONING_MODEL=google/gemini-2.5-pro
OPENROUTER_API_KEY=                 # configure locally; never commit it
```

Use `remote-gemini` and `GEMINI_API_KEY` to select Gemini. Do not add provider
keys to source control or ordinary logs.

## Local benchmark notes

`scripts/benchmark-local-ollama.mjs` makes one cold text request, one native
tool-call request, and one structured-output request per installed model. It
then exercises a fast text request and reasoning tool request for each local
profile. These are small synthetic samples, not a statistically controlled
benchmark.

On the 16 GiB Apple Silicon development Mac, the recorded sample showed Qwen
3.5 4B at roughly 27 generated tokens/s and Qwen 3.5 9B Q4_K_M at roughly 18.5
tokens/s after load. Cold arithmetic requests took roughly 2.2–5.4 seconds for
4B and 3.9–5.2 seconds for 9B; a 4B-to-9B switch sample took about 7.3 seconds.
Both produced the requested native `list_clubs(departmentCode=CSE)` call in the
benchmark sample. Structured output met the tested schema; one 9B sample did
not return the requested exact answer value. Do not infer general accuracy
from these few cases.

The 4B model completed the local browser arithmetic, identity, membership,
club, and calendar requests in the recorded session. A 9B balanced-profile
calendar request previously reached the hardcoded 45-second wall-clock limit
after the calendar plan step due to prompt evaluation latency across two
iterations (~3,200 to 4,000 prompt tokens per step).

To stabilize local inference without weakening production guarantees:
- `AgentRuntime.resolveExecutionDeadlineMs(providerId, requestedMs)` enforces
  a strict 45,000ms deadline for remote and production providers (`gemini`,
  `openrouter`, `mock`).
- For the local `ollama` provider, developers can configure `OLLAMA_RUN_TIMEOUT_MS`
  (bounded between 45,000ms and 120,000ms; recommended: 90,000ms).
- This allows local models such as Qwen 9B to complete multi-step tool iterations
  and response synthesis cleanly without false timeouts on unified RAM laptops.
- `local-lightweight` (`qwen3.5:4b` / `qwen3.5:4b`) remains the recommended default
  profile in development `.env` for rapid interactive iterations (~26 tok/s),
  while preserving full compatibility with `local-balanced` (9B/9B) and
  `local-dual-model` (4B/9B).

The direct benchmark script and model-specific timing fields are observational
tools. Production request time remains bounded by the existing AgentRuntime
deadline. A local inference timeout is reported as an error; it is never
replaced with a fabricated response.

## Model context privacy and token masking (Prompt 54.1)

All model context fed through `ContextBuilder` and `IntentRouter` undergoes strict sanitization
before dispatch to local or remote LLMs:
- Hex confirmation tokens and temporary security tokens are masked as `[CONFIRMATION_TOKEN_REDACTED]`.
- API keys and authorization headers are masked as `[API_KEY_REDACTED]`.
- Agent, tool, and summary history has PII (emails, phone numbers, UUIDs) masked to prevent
  accidental data leakage to model context windows or local logs.
- All acceptance scripts and reporting tools mask sensitive tokens using `token.slice(0, 8) + '...[REDACTED]'`.
