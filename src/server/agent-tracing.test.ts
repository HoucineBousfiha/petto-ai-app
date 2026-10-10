import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ModelCallInfo } from "./ai/assistant-reply";
import { AGENT_NAME, buildAgentTransaction, usageAttributes, type AgentRun } from "./agent-tracing";

const ids = { traceId: "0123456789abcdef0123456789abcdef", spanId: "0123456789abcdef" };

const call: ModelCallInfo = {
  requestModel: "claude-sonnet-5-5",
  responseModel: "claude-sonnet-5-5",
  responseId: "msg_01",
  stopReason: "end_turn",
  usage: { input_tokens: 400, output_tokens: 900, cache_read_input_tokens: 3000, cache_creation_input_tokens: 100 },
  effort: "medium",
  maxTokens: 8000,
  photos: 1,
  started: 1003,
  ended: 1009,
};

const run: AgentRun = {
  conversationId: "pet-1",
  replyId: "reply-1",
  userId: "user_1",
  language: "fr",
  started: 1000,
  ended: 1010,
  historyLength: 7,
  steps: [
    { name: "read pet care", started: 1000.5, ended: 1001 },
    { name: "read conversation", started: 1001.5, ended: 1002 },
    { name: "write reply", started: 1002.5, ended: 1009.5 },
    { name: "save reply", started: 1009.6, ended: 1010 },
  ],
  call,
  offered: { activities: 2, healthEntries: 1, healthReport: false },
};

type Span = { op: string; description: string; span_id: string; parent_span_id: string; status: string; data?: Record<string, unknown> };

describe("usageAttributes", () => {
  it("counts cached tokens into the input total, as Sentry's cost needs", () => {
    assert.deepEqual(usageAttributes(call.usage), {
      "gen_ai.usage.input_tokens": 3500,
      "gen_ai.usage.cache_read.input_tokens": 3000,
      "gen_ai.usage.cache_creation.input_tokens": 100,
      "gen_ai.usage.output_tokens": 900,
      "gen_ai.usage.total_tokens": 4400,
    });
  });

  it("has nothing to say without usage", () => {
    assert.deepEqual(usageAttributes(undefined), {});
  });
});

describe("buildAgentTransaction", () => {
  const event = buildAgentTransaction(run, ids);
  const spans = event.spans as Span[];
  const chat = spans.find((s) => s.op === "gen_ai.chat")!;

  it("makes the reply an invoke_agent run, grouped by the pet's chat and the owner", () => {
    assert.equal(event.transaction, `invoke_agent ${AGENT_NAME}`);
    assert.equal(event.contexts.trace.op, "gen_ai.invoke_agent");
    assert.equal(event.contexts.trace.status, "ok");
    assert.equal(event.contexts.trace.data["gen_ai.operation.name"], "invoke_agent");
    assert.equal(event.contexts.trace.data["gen_ai.agent.name"], AGENT_NAME);
    assert.equal(event.contexts.trace.data["gen_ai.conversation.id"], "pet-1");
    assert.deepEqual(event.user, { id: "user_1" });
    assert.equal(event.start_timestamp, 1000);
    assert.equal(event.timestamp, 1010);
  });

  it("records the model call with its model, effort and tokens", () => {
    assert.equal(chat.description, "chat claude-sonnet-5-5");
    assert.equal(chat.data!["gen_ai.operation.name"], "chat");
    assert.equal(chat.data!["gen_ai.provider.name"], "anthropic");
    assert.equal(chat.data!["gen_ai.request.model"], "claude-sonnet-5-5");
    assert.equal(chat.data!["gen_ai.response.model"], "claude-sonnet-5-5");
    assert.equal(chat.data!["gen_ai.request.reasoning.level"], "medium");
    assert.equal(chat.data!["gen_ai.response.finish_reasons"], '["end_turn"]');
    assert.equal(chat.data!["gen_ai.usage.input_tokens"], 3500);
    assert.equal(chat.data!["gen_ai.conversation.id"], "pet-1");
  });

  it("puts the model call under the step it ran in", () => {
    const writeReply = spans.find((s) => s.description === "write reply")!;
    assert.equal(chat.parent_span_id, writeReply.span_id);
    for (const step of spans.filter((s) => s.op === "function")) assert.equal(step.parent_span_id, ids.spanId);
  });

  it("counts what the reply offered", () => {
    assert.equal(event.contexts.trace.data["petto.offered.activities"], 2);
    assert.equal(event.contexts.trace.data["petto.offered.health_entries"], 1);
    assert.equal(event.contexts.trace.data["petto.history_length"], 7);
  });

  it("never carries the conversation's text", () => {
    const text = JSON.stringify(event);
    for (const key of [
      "gen_ai.input.messages",
      "gen_ai.output.messages",
      "gen_ai.system_instructions",
      "gen_ai.request.messages",
      "gen_ai.response.text",
    ]) {
      assert.ok(!text.includes(key), key);
    }
  });

  it("marks a refusal on the model call and the run", () => {
    const refused = buildAgentTransaction({ ...run, offered: undefined, errorType: "refusal" }, ids);
    const refusedChat = (refused.spans as Span[]).find((s) => s.op === "gen_ai.chat")!;
    assert.equal(refused.contexts.trace.status, "internal_error");
    assert.equal(refused.contexts.trace.data["error.type"], "refusal");
    assert.equal(refusedChat.status, "internal_error");
    assert.equal(refusedChat.data!["error.type"], "refusal");
  });

  it("marks an API failure on the run, with no model call to show", () => {
    const failed = buildAgentTransaction({ ...run, call: undefined, offered: undefined, errorType: "APIConnectionError" }, ids);
    assert.equal(failed.contexts.trace.status, "internal_error");
    assert.equal(failed.contexts.trace.data["error.type"], "APIConnectionError");
    assert.ok(!(failed.spans as Span[]).some((s) => s.op === "gen_ai.chat"));
  });
});
