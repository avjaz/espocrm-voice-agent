import type Anthropic from '@anthropic-ai/sdk';

import { someId, someString } from './data.js';

export function textBlock(text: string = someString()): Anthropic.TextBlock {
  return { type: 'text', text, citations: null };
}

export function toolUseBlock(name: string, input: unknown): Anthropic.ToolUseBlock {
  return { type: 'tool_use', id: `toolu_${someId()}`, name, input, caller: { type: 'direct' } };
}

export function thinkingBlock(): Anthropic.ThinkingBlock {
  return { type: 'thinking', thinking: '', signature: someString() };
}

/** A model reply with the given content and stop reason. */
export function reply(
  content: Anthropic.ContentBlock[],
  stopReason: Anthropic.StopReason = 'end_turn',
): Anthropic.Message {
  return {
    id: `msg_${someId()}`,
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: {
      input_tokens: 1,
      output_tokens: 1,
      cache_creation: null,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
      inference_geo: null,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: null,
      speed: null,
    },
  };
}
