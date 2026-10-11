// The assistant's replies as Sentry agent traces (Explore → Agents): one
// `gen_ai.invoke_agent` run per reply, with its steps and its model call as
// children, following Sentry's manual instrumentation spec for agents.
//
// Metadata only (owner's decision, 2026-10-10): models, token counts, timings,
// statuses, ids and counts. Never the owner's messages, the pet's context, the
// prompts or the reply: no gen_ai.input/output.messages, no system instructions.

import type { ModelCallInfo } from "./ai/assistant-reply";
import { sentryEnvironment } from "./report-error";
import { hex, sendTransactionEvent } from "./tracing";

export const AGENT_NAME = "PETTO Assistant";

/** Share of replies traced: SENTRY_AGENT_SAMPLE_RATE, all of them when unset (the daily cap bounds it). */
function agentSampleRate(): number {
  const rate = Number(process.env.SENTRY_AGENT_SAMPLE_RATE ?? 1);
  return Number.isFinite(rate) ? Math.min(1, Math.max(0, rate)) : 0;
}

export function shouldTraceAgent(): boolean {
  return Math.random() < agentSampleRate();
}

/** A step of the reply job, timed in seconds since the epoch. */
export type TimedStep = { name: string; started: number; ended: number };

export type AgentRun = {
  /** The pet's chat: PETTO keeps one conversation per pet. */
  conversationId: string;
  replyId: string;
  userId: string;
  language: string;
  /** When the owner's message was sent (the job's event). */
  started: number;
  ended: number;
  steps: TimedStep[];
  /** Missing when the job failed before or without reaching the model. */
  call?: ModelCallInfo;
  /** What went wrong: a low-cardinality code ("refusal", "APIConnectionError"…). */
  errorType?: string;
  /** Messages the model saw (owner's and assistant's). */
  historyLength?: number;
  offered?: { activities: number; healthEntries: number; healthReport: boolean; plusOffer?: boolean };
};

/**
 * Anthropic counts input_tokens without the cached ones; Sentry wants the total
 * input, cache reads and writes included, or its cost goes wrong.
 */
export function usageAttributes(usage: ModelCallInfo["usage"]): Record<string, number> {
  if (!usage) return {};
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const input = usage.input_tokens + cacheRead + cacheWrite;
  return {
    "gen_ai.usage.input_tokens": input,
    "gen_ai.usage.cache_read.input_tokens": cacheRead,
    "gen_ai.usage.cache_creation.input_tokens": cacheWrite,
    "gen_ai.usage.output_tokens": usage.output_tokens,
    "gen_ai.usage.total_tokens": input + usage.output_tokens,
  };
}

/** The transaction event for one reply: the agent run as its root span, its steps and model call as children. */
export function buildAgentTransaction(run: AgentRun, ids = { traceId: hex(16), spanId: hex(8) }) {
  const failed = run.errorType !== undefined;
  const common = {
    "gen_ai.agent.name": AGENT_NAME,
    "gen_ai.conversation.id": run.conversationId,
  };
  const child = (spanId: string, parentId: string, fields: Record<string, unknown>) => ({
    trace_id: ids.traceId,
    parent_span_id: parentId,
    span_id: spanId,
    ...fields,
  });

  const steps = run.steps.map((step) => ({ ...step, spanId: hex(8) }));
  const spans: Record<string, unknown>[] = steps.map((step) =>
    child(step.spanId, ids.spanId, {
      op: "function",
      description: step.name,
      start_timestamp: step.started,
      timestamp: step.ended,
      status: "ok",
    }),
  );

  const call = run.call;
  if (call) {
    // Under the step it ran in ("write reply"), or the run itself.
    const parent = steps.find((step) => step.started <= call.started && call.ended <= step.ended);
    // The model call failed here only when it answered unusably (a refusal, an empty answer).
    const callFailed = failed && (run.errorType === "refusal" || run.errorType === "no_answer");
    spans.push(
      child(hex(8), parent?.spanId ?? ids.spanId, {
        op: "gen_ai.chat",
        description: `chat ${call.requestModel}`,
        start_timestamp: call.started,
        timestamp: call.ended,
        status: callFailed ? "internal_error" : "ok",
        data: {
          ...common,
          "gen_ai.operation.name": "chat",
          "gen_ai.provider.name": "anthropic",
          "gen_ai.request.model": call.requestModel,
          "gen_ai.request.max_tokens": call.maxTokens,
          "gen_ai.request.reasoning.level": call.effort,
          ...(call.responseModel ? { "gen_ai.response.model": call.responseModel } : {}),
          ...(call.responseId ? { "gen_ai.response.id": call.responseId } : {}),
          ...(call.stopReason ? { "gen_ai.response.finish_reasons": JSON.stringify([call.stopReason]) } : {}),
          "gen_ai.response.streaming": false,
          ...usageAttributes(call.usage),
          "petto.photos": call.photos,
          ...(callFailed ? { "error.type": run.errorType } : {}),
        },
      }),
    );
  }

  return {
    transaction: `invoke_agent ${AGENT_NAME}`,
    transaction_info: { source: "task" },
    start_timestamp: run.started,
    timestamp: run.ended,
    platform: "node",
    environment: sentryEnvironment(),
    user: { id: run.userId },
    contexts: {
      trace: {
        trace_id: ids.traceId,
        span_id: ids.spanId,
        op: "gen_ai.invoke_agent",
        status: failed ? "internal_error" : "ok",
        data: {
          ...common,
          "gen_ai.operation.name": "invoke_agent",
          "gen_ai.provider.name": "anthropic",
          ...(call ? { "gen_ai.request.model": call.requestModel } : {}),
          ...(call?.responseModel ? { "gen_ai.response.model": call.responseModel } : {}),
          ...usageAttributes(call?.usage),
          "petto.reply_id": run.replyId,
          "petto.language": run.language,
          ...(run.historyLength !== undefined ? { "petto.history_length": run.historyLength } : {}),
          ...(run.offered
            ? {
                "petto.offered.activities": run.offered.activities,
                "petto.offered.health_entries": run.offered.healthEntries,
                "petto.offered.health_report": run.offered.healthReport,
                "petto.offered.plus": run.offered.plusOffer ?? false,
              }
            : {}),
          ...(failed ? { "error.type": run.errorType } : {}),
        },
      },
    },
    tags: { "gen_ai.agent.name": AGENT_NAME, language: run.language },
    spans,
  };
}

/** Sends one reply's agent trace. Never throws; does nothing without SENTRY_DSN. */
export async function sendAgentRun(run: AgentRun): Promise<void> {
  await sendTransactionEvent(buildAgentTransaction(run));
}
