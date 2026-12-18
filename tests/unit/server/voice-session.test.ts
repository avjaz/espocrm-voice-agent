import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { FrameListener } from '../../../src/browser/screencast.js';
import type { ConversationListener } from '../../../src/conversation/conversation.js';
import {
  type LiveAgent,
  type SessionSocket,
  VoiceSession,
} from '../../../src/server/voice-session.js';
import { somePositiveInteger, someString } from '../../support/data.js';

describe('VoiceSession', () => {
  let socket: MockProxy<SessionSocket>;
  let agent: MockProxy<LiveAgent>;
  let agents: ReturnType<typeof vi.fn<(listener: ConversationListener) => Promise<LiveAgent>>>;
  let schedule: ReturnType<typeof vi.fn<(ms: number, task: () => void) => () => void>>;
  let cancel: ReturnType<typeof vi.fn<() => void>>;
  let onEnd: ReturnType<typeof vi.fn<() => void>>;
  let minutes: number;
  let idleMinutes: number;
  let subject: VoiceSession;

  beforeEach(() => {
    socket = mock<SessionSocket>();
    agent = mock<LiveAgent>();
    agent.userSaid.mockResolvedValue();
    agent.close.mockResolvedValue();
    agents = vi
      .fn<(listener: ConversationListener) => Promise<LiveAgent>>()
      .mockResolvedValue(agent);
    cancel = vi.fn<() => void>();
    schedule = vi.fn<(ms: number, task: () => void) => () => void>().mockReturnValue(cancel);
    onEnd = vi.fn<() => void>();
    minutes = somePositiveInteger(30);
    idleMinutes = somePositiveInteger(5);
    subject = new VoiceSession(socket, agents, schedule, { minutes, idleMinutes }, onEnd);
  });

  it('Can_start_the_agent_stream_frames_and_say_ready', async () => {
    const jpeg = someString();
    agent.startScreencast.mockImplementation((onFrame: FrameListener) => {
      onFrame(jpeg);
      return Promise.resolve();
    });

    // When
    await subject.start();

    // Then
    expect(agents).toHaveBeenCalledExactlyOnceWith(subject);
    expect(socket.send).toHaveBeenNthCalledWith(1, { type: 'frame', jpeg });
    expect(socket.send).toHaveBeenLastCalledWith({ type: 'ready', minutes });
    expect(schedule).toHaveBeenCalledTimes(2);
    expect(schedule).toHaveBeenNthCalledWith(1, minutes * 60_000, expect.any(Function));
    expect(schedule).toHaveBeenNthCalledWith(2, idleMinutes * 60_000, expect.any(Function));
  });

  it('Can_end_the_session_when_the_time_is_up', async () => {
    await subject.start();
    const task = schedule.mock.calls[0]?.[1];

    // When
    task?.();
    await vi.waitFor(() => {
      expect(onEnd).toHaveBeenCalledOnce();
    });

    // Then
    expect(socket.send).toHaveBeenLastCalledWith({
      type: 'ended',
      reason: `The ${String(minutes)}-minute session limit was reached.`,
    });
    expect(socket.close).toHaveBeenCalledOnce();
    expect(agent.close).toHaveBeenCalledOnce();
  });

  it('Can_end_with_an_explanation_when_the_agent_cannot_start', async () => {
    agents.mockRejectedValue(new Error(someString()));

    // When
    await subject.start();

    // Then
    expect(socket.send).toHaveBeenCalledExactlyOnceWith({
      type: 'ended',
      reason: 'The CRM browser could not be started. Please try again in a minute.',
    });
    expect(schedule).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('Can_skip_the_timer_when_the_user_left_while_starting', async () => {
    agents.mockImplementation(async () => {
      await subject.end('closed');
      return agent;
    });

    // When
    await subject.start();

    // Then
    expect(schedule).not.toHaveBeenCalled();
    expect(socket.send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ready' }));
  });

  it.each([
    ['in turn', {}, false],
    ['over the agent', { interrupted: true }, true],
  ])('Can_pass_what_the_user_said_%s_to_the_agent', async (_case, extra, interrupted) => {
    const text = someString();
    await subject.start();

    // When
    subject.receive(JSON.stringify({ type: 'user', text, ...extra }));

    // Then
    expect(agent.userSaid).toHaveBeenCalledExactlyOnceWith(text, interrupted);
  });

  it('Can_log_and_survive_a_conversation_failure', async () => {
    agent.userSaid.mockRejectedValue(new Error(someString()));
    await subject.start();

    // When
    subject.receive(JSON.stringify({ type: 'user', text: someString() }));
    await new Promise((resolve) => setImmediate(resolve));

    // Then
    expect(socket.close).not.toHaveBeenCalled();
  });

  it.each([
    ['a malformed message', '{', true],
    ['words before the agent is ready', JSON.stringify({ type: 'user', text: 'hi' }), false],
  ])('Can_ignore_%s', async (_case, raw, started) => {
    if (started) await subject.start();

    // When
    subject.receive(raw);

    // Then
    expect(agent.userSaid).not.toHaveBeenCalled();
  });

  it('Can_ignore_words_after_the_session_ended', async () => {
    await subject.start();
    await subject.end(someString());

    // When
    subject.receive(JSON.stringify({ type: 'user', text: someString() }));

    // Then
    expect(agent.userSaid).not.toHaveBeenCalled();
  });

  it('Can_end_only_once_and_survive_a_failed_close', async () => {
    agent.close.mockRejectedValue(new Error(someString()));
    await subject.start();

    // When
    await subject.end('closed');
    await subject.end('closed');

    // Then
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(agent.close).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('Can_end_before_any_agent_exists', async () => {
    // When
    await subject.end('closed');

    // Then
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('Can_end_the_session_when_nothing_is_said_for_a_while', async () => {
    await subject.start();
    const idleTask = schedule.mock.calls[1]?.[1];

    // When
    idleTask?.();
    await vi.waitFor(() => {
      expect(onEnd).toHaveBeenCalledOnce();
    });

    // Then
    expect(socket.send).toHaveBeenLastCalledWith({
      type: 'ended',
      reason: `The session closed after ${String(idleMinutes)} minutes with nothing said.`,
    });
  });

  it('Can_restart_the_idle_timer_each_time_the_user_speaks', async () => {
    await subject.start();

    // When
    subject.receive(JSON.stringify({ type: 'user', text: someString() }));

    // Then
    expect(cancel).toHaveBeenCalledOnce();
    expect(schedule).toHaveBeenCalledTimes(3);
    expect(schedule).toHaveBeenLastCalledWith(idleMinutes * 60_000, expect.any(Function));
  });

  it('Can_relay_the_conversation_to_the_page', () => {
    const heard = someString();
    const said = someString();
    const error = someString();

    // When
    subject.heard(heard);
    subject.said(said);
    subject.toolStarted('read_back');
    subject.toolFinished('read_back', { ok: true, result: {} });
    subject.toolFinished('save_call', { ok: false, error });

    // Then
    expect(socket.send.mock.calls.map(([message]) => message)).toEqual([
      { type: 'heard', text: heard },
      { type: 'said', text: said },
      { type: 'tool', name: 'read_back', status: 'started', detail: '' },
      { type: 'tool', name: 'read_back', status: 'ok', detail: '' },
      { type: 'tool', name: 'save_call', status: 'error', detail: error },
    ]);
  });
});
