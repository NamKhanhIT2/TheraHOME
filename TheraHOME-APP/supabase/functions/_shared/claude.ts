// One door to the Claude API for every Edge Function that writes with it:
// the assistant chat, the weekly report, the win-back pushes and the neck
// check commentary.
//
// `ANTHROPIC_API_KEY` is a Supabase Edge Function secret the owner set in
// the dashboard (2026-12-03). Without it every caller gets `null` back and
// falls back to the fixed copy it had before Claude, so a missing or revoked
// key degrades the wording, never the feature.
//
// The owner's API account carries a monthly credit (100 USD). What keeps the
// spend inside it is the callers, not this file: the chat keeps its daily
// allowance, and the batch writers ask for many customers in one request.
// Every call logs its token usage so the bill can be read off the function
// logs.
import Anthropic from "npm:@anthropic-ai/sdk@1.16.0";

// Sonnet, not Opus, by the owner's choice (2026-12-03): half the price per
// token ($2 / $10 per MTok against Opus 5.5's $4 / $20). Every caller passes
// an explicit effort and never forces a tool, so nothing else changes.
export const CLAUDE_MODEL = "claude-sonnet-5-5";

let cached: Anthropic | null | undefined;

function client(): Anthropic | null {
  if (cached !== undefined) return cached;
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  cached = apiKey ? new Anthropic({ apiKey, maxRetries: 2, timeout: 90_000 }) : null;
  if (!cached) console.error("ANTHROPIC_API_KEY is not set; using fixed copy");
  return cached;
}

export interface AskClaude {
  /** Who is asking, for the usage log line. */
  label: string;
  system: Anthropic.Beta.BetaTextBlockParam[];
  messages: Anthropic.Beta.BetaMessageParam[];
  maxTokens: number;
  effort?: "low" | "medium" | "high";
  /** JSON Schema the answer must match. The caller still parses it. */
  schema?: Record<string, unknown>;
  /** Model for this call; CLAUDE_MODEL when absent. */
  model?: string;
  /** Re-run a declined request on Anthropic's recommended fallback model.
   * Used by the chat, where a refusal would otherwise leave the customer
   * with no answer at all. */
  fallback?: boolean;
}

/** The answer's text, or null when there is no key, the request failed, or
 * the model declined. Never throws: every caller has a fixed-copy fallback. */
export async function askClaude(options: AskClaude): Promise<string | null> {
  const anthropic = client();
  if (!anthropic) return null;
  try {
    const params = {
      model: options.model ?? CLAUDE_MODEL,
      max_tokens: options.maxTokens,
      system: options.system,
      messages: options.messages,
      output_config: {
        effort: options.effort ?? "low",
        ...(options.schema ? { format: { type: "json_schema", schema: options.schema } } : {}),
      },
      ...(options.fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
    };
    // deno-lint-ignore no-explicit-any
    const response = await anthropic.beta.messages.create(params as any);
    const usage = response.usage;
    console.log(
      `claude ${options.label}: stop=${response.stop_reason} in=${usage.input_tokens} cache_read=${usage.cache_read_input_tokens ?? 0} cache_write=${usage.cache_creation_input_tokens ?? 0} out=${usage.output_tokens}`,
    );
    if (response.stop_reason === "refusal") {
      console.error(`claude ${options.label}: declined`, JSON.stringify(response.stop_details ?? null));
      return null;
    }
    if (response.stop_reason === "max_tokens") {
      console.error(`claude ${options.label}: hit max_tokens (${options.maxTokens})`);
      // A cut-off JSON answer cannot be parsed; a cut-off chat reply is
      // still better than nothing, so only the schema case gives up here.
      if (options.schema) return null;
    }
    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    return text || null;
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.error(`claude ${options.label}: API error ${error.status}`, error.message);
    } else {
      console.error(`claude ${options.label}: call failed`, error);
    }
    return null;
  }
}

/** Parses a structured answer, or null. */
export function parseJson<T>(text: string | null): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    console.error("claude answer was not JSON:", text.slice(0, 300));
    return null;
  }
}

/** Runs `work` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

/** A tool the model may call, and what running it returns to the model. */
export interface ClaudeTool {
  definition: Anthropic.Beta.BetaTool;
  // deno-lint-ignore no-explicit-any
  run: (input: any) => Promise<string>;
}

/**
 * `askClaude` with tools: runs the request, executes every tool call the
 * model makes, sends the results back, and repeats until the model answers
 * (at most `maxRounds` tool rounds; the last round forbids tools so there is
 * always an answer). The assistant's turns, thinking blocks included, are
 * appended unchanged, as the API requires. Returns the final text or null.
 */
export async function askClaudeWithTools(options: AskClaude & { tools: ClaudeTool[]; maxRounds?: number }): Promise<string | null> {
  const anthropic = client();
  if (!anthropic) return null;
  const maxRounds = options.maxRounds ?? 3;
  const byName = new Map(options.tools.map((tool) => [tool.definition.name, tool]));
  const messages: Anthropic.Beta.BetaMessageParam[] = [...options.messages];
  const totals = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
  try {
    for (let round = 0; round <= maxRounds; round++) {
      const lastRound = round === maxRounds;
      const params = {
        model: options.model ?? CLAUDE_MODEL,
        max_tokens: options.maxTokens,
        system: options.system,
        messages,
        tools: options.tools.map((tool) => tool.definition),
        tool_choice: lastRound ? { type: "none" } : { type: "auto" },
        output_config: { effort: options.effort ?? "low" },
        ...(options.fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
      };
      // deno-lint-ignore no-explicit-any
      const response = await anthropic.beta.messages.create(params as any);
      totals.input += response.usage.input_tokens;
      totals.cacheRead += response.usage.cache_read_input_tokens ?? 0;
      totals.cacheWrite += response.usage.cache_creation_input_tokens ?? 0;
      totals.output += response.usage.output_tokens;

      if (response.stop_reason === "refusal") {
        console.error(`claude ${options.label}: declined`, JSON.stringify(response.stop_details ?? null));
        return null;
      }
      const calls = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use");
      if (response.stop_reason !== "tool_use" || calls.length === 0) {
        console.log(
          `claude ${options.label}: rounds=${round} stop=${response.stop_reason} in=${totals.input} cache_read=${totals.cacheRead} cache_write=${totals.cacheWrite} out=${totals.output}`,
        );
        const text = response.content
          .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
          .map((block) => block.text)
          .join("")
          .trim();
        return text || null;
      }

      messages.push({ role: "assistant", content: response.content as Anthropic.Beta.BetaContentBlockParam[] });
      const results = await Promise.all(calls.map(async (call) => {
        const tool = byName.get(call.name);
        let content: string;
        let isError = false;
        try {
          content = tool ? await tool.run(call.input) : `Unknown tool ${call.name}`;
          isError = !tool;
        } catch (error) {
          console.error(`claude ${options.label}: tool ${call.name} failed`, error);
          content = "Tool failed; answer without it.";
          isError = true;
        }
        return { type: "tool_result" as const, tool_use_id: call.id, content, is_error: isError };
      }));
      messages.push({ role: "user", content: results });
    }
    return null;
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.error(`claude ${options.label}: API error ${error.status}`, error.message);
    } else {
      console.error(`claude ${options.label}: call failed`, error);
    }
    return null;
  }
}
