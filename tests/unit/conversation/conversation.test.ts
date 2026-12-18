import type Anthropic from '@anthropic-ai/sdk';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import {
  Conversation,
  type ConversationListener,
  HELD_BACK,
  INTERRUPTION_NOTE,
  type ConversationSettings,
  LINES,
  type ToolRunner,
  type TurnRecorder,
} from '../../../src/conversation/conversation.js';
import type { ModelClient } from '../../../src/conversation/model-client.js';
import { someString } from '../../support/data.js';
import { reply, textBlock, thinkingBlock, toolUseBlock } from '../../support/messages.js';

describe('Conversation', () => {
  let model: MockProxy<ModelClient>;
  let tools: MockProxy<ToolRunner>;
  let turns: MockProxy<TurnRecorder>;
  let listener: MockProxy<ConversationListener>;
  let settings: ConversationSettings;
  let subject: Conversation;

  beforeEach(() => {
    model = mock<ModelClient>();
    tools = mock<ToolRunner>();
    turns = mock<TurnRecorder>();
    listener = mock<ConversationListener>();
    settings = {
      model: 'claude-haiku-5-5',
      systemPrompt: someString(),
      tools: [{ name: someString(), input_schema: { type: 'object' } }],
      maxSteps: 4,
    };
    subject = new Conversation(model, tools, turns, listener, settings);
  });

  const sent = (call: number): Anthropic.MessageCreateParamsNonStreaming => {
    const params = model.create.mock.calls[call]?.[0];
    if (params === undefined) throw new Error(`No model call ${String(call)}`);
    return params;
  };

  it('Can_answer_without_tools_and_send_a_cached_request', async () => {
    const question = someString();
    const answer = someString();
    model.create.mockResolvedValue(reply([thinkingBlock(), textBlock(answer)]));

    // When
    await subject.userSaid(`  ${question} `);

    // Then
    expect(turns.recordUserTurn).toHaveBeenCalledExactlyOnceWith(question);
    expect(listener.heard).toHaveBeenCalledExactlyOnceWith(question);
    expect(listener.said).toHaveBeenCalledExactlyOnceWith(answer);
    expect(sent(0)).toEqual({
      model: settings.model,
      max_tokens: 16_000,
      system: settings.systemPrompt,
      tools: settings.tools,
      messages: [{ role: 'user', content: [{ type: 'text', text: question }] }],
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'medium' },
    });
  });

  it('Can_run_a_tool_and_send_its_result_back_before_answering', async () => {
    const input = { query: someString() };
    const call = toolUseBlock('find_accounts', input);
    const first = reply([thinkingBlock(), call], 'tool_use');
    const result = { matches: [] };
    model.create.mockResolvedValueOnce(first).mockResolvedValueOnce(reply([textBlock('None.')]));
    tools.run.mockResolvedValue({ ok: true, result });

    // When
    await subject.userSaid(someString());

    // Then
    expect(tools.run).toHaveBeenCalledExactlyOnceWith('find_accounts', input);
    expect(listener.toolStarted).toHaveBeenCalledExactlyOnceWith('find_accounts', input);
    expect(listener.toolFinished).toHaveBeenCalledExactlyOnceWith('find_accounts', {
      ok: true,
      result,
    });
    expect(sent(1).messages.slice(1)).toEqual([
      { role: 'assistant', content: first.content },
      {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(result) }],
      },
    ]);
    expect(listener.said).toHaveBeenCalledExactlyOnceWith('None.');
  });

  it('Can_mark_a_failed_tool_as_an_error_result', async () => {
    const call = toolUseBlock('save_call', {});
    const error = someString();
    model.create
      .mockResolvedValueOnce(reply([call], 'tool_use'))
      .mockResolvedValueOnce(reply([textBlock()]));
    tools.run.mockResolvedValue({ ok: false, error });

    // When
    await subject.userSaid(someString());

    // Then
    expect(sent(1).messages.at(-1)).toEqual({
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: call.id, content: error, is_error: true }],
    });
  });

  it('Can_add_words_said_during_a_tool_to_the_next_request', async () => {
    const correction = someString();
    const call = toolUseBlock('set_start', {});
    model.create
      .mockResolvedValueOnce(reply([call], 'tool_use'))
      .mockResolvedValueOnce(reply([textBlock()]));
    let interrupted: Promise<void> = Promise.resolve();
    tools.run.mockImplementation(() => {
      interrupted = subject.userSaid(correction);
      return Promise.resolve({ ok: true, result: {} });
    });

    // When
    const first = subject.userSaid(someString());
    await first;

    // Then
    expect(interrupted).toBe(first);
    expect(model.create).toHaveBeenCalledTimes(2);
    expect(sent(1).messages.at(-1)).toEqual({
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: call.id, content: '{}' },
        { type: 'text', text: correction },
      ],
    });
    expect(turns.recordUserTurn).toHaveBeenLastCalledWith(correction);
  });

  it('Can_hold_back_queued_tools_once_the_user_speaks', async () => {
    const correction = someString();
    const running = toolUseBlock('set_start', {});
    const queued = toolUseBlock('save_call', {});
    model.create
      .mockResolvedValueOnce(reply([running, queued], 'tool_use'))
      .mockResolvedValueOnce(reply([textBlock()]));
    tools.run.mockImplementation(() => {
      void subject.userSaid(correction);
      return Promise.resolve({ ok: true, result: {} });
    });

    // When
    await subject.userSaid(someString());

    // Then
    expect(tools.run).toHaveBeenCalledExactlyOnceWith('set_start', {});
    expect(listener.toolStarted).not.toHaveBeenCalledWith('save_call', expect.anything());
    expect(sent(1).messages.at(-1)).toEqual({
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: running.id, content: '{}' },
        { type: 'tool_result', tool_use_id: queued.id, content: HELD_BACK, is_error: true },
        { type: 'text', text: correction },
      ],
    });
  });

  it('Can_tell_the_model_the_user_spoke_over_it', async () => {
    const words = someString();
    model.create.mockResolvedValue(reply([textBlock()]));

    // When
    await subject.userSaid(words, true);

    // Then
    expect(sent(0).messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: INTERRUPTION_NOTE },
          { type: 'text', text: words },
        ],
      },
    ]);
    expect(turns.recordUserTurn).toHaveBeenCalledExactlyOnceWith(words);
    expect(listener.heard).toHaveBeenCalledExactlyOnceWith(words);
  });

  it('Can_take_words_said_during_a_reply_as_the_next_turn', async () => {
    const later = someString();
    model.create
      .mockImplementationOnce(() => {
        void subject.userSaid(later);
        return Promise.resolve(reply([textBlock()]));
      })
      .mockResolvedValueOnce(reply([textBlock()]));

    // When
    await subject.userSaid(someString());

    // Then
    expect(model.create).toHaveBeenCalledTimes(2);
    expect(sent(1).messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user']);
  });

  it('Can_apologise_for_a_refusal_and_keep_it_out_of_the_history', async () => {
    model.create
      .mockResolvedValueOnce(reply([textBlock()], 'refusal'))
      .mockResolvedValueOnce(reply([textBlock()]));

    // When
    await subject.userSaid(someString());
    await subject.userSaid(someString());

    // Then
    expect(listener.said).toHaveBeenNthCalledWith(1, LINES.refusal);
    expect(sent(1).messages.map((message) => message.role)).toEqual(['user', 'user']);
  });

  it('Can_give_up_after_too_many_steps', async () => {
    model.create.mockImplementation(() =>
      Promise.resolve(reply([toolUseBlock('read_back', {})], 'tool_use')),
    );
    tools.run.mockResolvedValue({ ok: true, result: {} });

    // When
    await subject.userSaid(someString());

    // Then
    expect(model.create).toHaveBeenCalledTimes(settings.maxSteps);
    expect(listener.said).toHaveBeenLastCalledWith(LINES.stuck);
  });

  it('Can_apologise_when_the_model_cannot_be_reached_and_carry_on', async () => {
    const answer = someString();
    model.create
      .mockRejectedValueOnce(new Error(someString()))
      .mockResolvedValueOnce(reply([textBlock(answer)]));

    // When
    await subject.userSaid(someString());
    await subject.userSaid(someString());

    // Then
    expect(listener.said).toHaveBeenNthCalledWith(1, LINES.failed);
    expect(listener.said).toHaveBeenNthCalledWith(2, answer);
  });

  it('Can_ignore_blank_words_and_blank_replies', async () => {
    model.create.mockResolvedValue(reply([textBlock('   ')]));

    // When
    await subject.userSaid('   ');
    await subject.userSaid(someString());

    // Then
    expect(model.create).toHaveBeenCalledOnce();
    expect(listener.said).not.toHaveBeenCalled();
  });
});
