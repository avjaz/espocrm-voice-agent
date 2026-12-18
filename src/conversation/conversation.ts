import type Anthropic from '@anthropic-ai/sdk';

import type { ToolOutcome } from '../agent/tool-dispatcher.js';
import { logger } from '../common/logger.js';
import type { ModelClient } from './model-client.js';

const log = logger.child({ module: 'conversation' });

export const LINES = {
  refusal: "Sorry, I can't help with that.",
  stuck: 'Sorry, I lost my way there. Could you say that again?',
  failed: "Sorry, I couldn't reach my language model just then. Please try again.",
} as const;

/** What the outside world sees of a conversation: words both ways and each tool's progress. */
export interface ConversationListener {
  heard(text: string): void;
  said(text: string): void;
  toolStarted(name: string, input: unknown): void;
  toolFinished(name: string, outcome: ToolOutcome): void;
}

export interface ToolRunner {
  run(name: string, input: unknown): Promise<ToolOutcome>;
}

export interface TurnRecorder {
  recordUserTurn(text: string): void;
}

export interface ConversationSettings {
  readonly model: Anthropic.Model;
  readonly systemPrompt: string;
  readonly tools: readonly Anthropic.Tool[];
  readonly maxSteps: number;
}

/** Added after words the user spoke while the agent was still talking. */
export const INTERRUPTION_NOTE =
  '[The user cut you off: they heard nothing you said after they started speaking, so do not assume they know it. Answer their new words; repeat anything still needed briefly.]';

/** The result for a tool the model asked for but that was held back because the user spoke. */
export const HELD_BACK =
  'Not run: the user spoke before this step started. Their new words follow; act on them first, and run this step again only if it still makes sense.';

interface Utterance {
  readonly text: string;
  readonly interrupted: boolean;
}

function toolResult(id: string, outcome: ToolOutcome): Anthropic.ToolResultBlockParam {
  return outcome.ok
    ? { type: 'tool_result', tool_use_id: id, content: JSON.stringify(outcome.result) }
    : { type: 'tool_result', tool_use_id: id, content: outcome.error, is_error: true };
}

/**
 * One spoken conversation with Claude driving the CRM tools. Words that arrive while it is busy
 * let the running tool finish, hold back the tools still queued in that reply, and join the very
 * next model request.
 */
export class Conversation {
  private readonly history: Anthropic.MessageParam[] = [];
  private readonly pending: Utterance[] = [];
  private active: Promise<void> | undefined;

  constructor(
    private readonly model: ModelClient,
    private readonly tools: ToolRunner,
    private readonly turns: TurnRecorder,
    private readonly listener: ConversationListener,
    private readonly settings: ConversationSettings,
  ) {}

  /**
   * Takes what the user said; resolves once the agent has nothing more to do. `interrupted` means
   * they spoke over the agent's reply.
   */
  userSaid(text: string, interrupted = false): Promise<void> {
    const words = text.trim();
    if (words !== '') this.pending.push({ text: words, interrupted });
    // Started a microtask later, so `active` is set before anything inside the drain can call back.
    this.active ??= Promise.resolve()
      .then(() => this.drain())
      .finally(() => {
        this.active = undefined;
      });
    return this.active;
  }

  private async drain(): Promise<void> {
    while (this.pending.length > 0) {
      this.history.push({ role: 'user', content: this.takePending() });
      try {
        await this.respond();
      } catch (e) {
        log.error({ err: e }, 'Model call failed');
        this.listener.said(LINES.failed);
      }
    }
  }

  private takePending(): Anthropic.TextBlockParam[] {
    return this.pending.splice(0).flatMap(({ text, interrupted }) => {
      this.turns.recordUserTurn(text);
      this.listener.heard(text);
      const words: Anthropic.TextBlockParam = { type: 'text', text };
      return interrupted ? [{ type: 'text', text: INTERRUPTION_NOTE }, words] : [words];
    });
  }

  private async respond(): Promise<void> {
    for (let step = 0; step < this.settings.maxSteps; step++) {
      const message = await this.model.create(this.request());
      if (message.stop_reason === 'refusal') {
        this.listener.said(LINES.refusal);
        return;
      }
      this.history.push({ role: 'assistant', content: message.content });
      for (const block of message.content) {
        if (block.type === 'text' && block.text.trim() !== '') this.listener.said(block.text);
      }
      if (message.stop_reason !== 'tool_use') return;
      const results = await this.runTools(message.content);
      this.history.push({ role: 'user', content: [...results, ...this.takePending()] });
    }
    log.warn({ maxSteps: this.settings.maxSteps }, 'Gave up after too many steps');
    this.listener.said(LINES.stuck);
  }

  private request(): Anthropic.MessageCreateParamsNonStreaming {
    return {
      model: this.settings.model,
      max_tokens: 16_000,
      system: this.settings.systemPrompt,
      tools: [...this.settings.tools],
      messages: [...this.history],
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'medium' },
    };
  }

  private async runTools(
    content: readonly Anthropic.ContentBlock[],
  ): Promise<Anthropic.ToolResultBlockParam[]> {
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of content) {
      if (block.type !== 'tool_use') continue;
      if (this.pending.length > 0) {
        log.info({ tool: block.name }, 'Held back a tool because the user spoke');
        results.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: HELD_BACK,
          is_error: true,
        });
        continue;
      }
      this.listener.toolStarted(block.name, block.input);
      const outcome = await this.tools.run(block.name, block.input);
      this.listener.toolFinished(block.name, outcome);
      results.push(toolResult(block.id, outcome));
    }
    return results;
  }
}
