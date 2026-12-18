import type { ToolOutcome } from '../agent/tool-dispatcher.js';
import type { FrameListener } from '../browser/screencast.js';
import { logger } from '../common/logger.js';
import type { ConversationListener } from '../conversation/conversation.js';
import { parseClientMessage, type ServerMessage } from './protocol.js';

const log = logger.child({ module: 'voice-session' });

export interface SessionSocket {
  send(message: ServerMessage): void;
  close(): void;
}

/** One user's browser, CRM tools and conversation. */
export interface LiveAgent {
  userSaid(text: string, interrupted: boolean): Promise<void>;
  startScreencast(onFrame: FrameListener): Promise<void>;
  close(): Promise<void>;
}

export type AgentFactory = (listener: ConversationListener) => Promise<LiveAgent>;

/** Runs `task` after `ms`; returns a function that cancels it. */
export type Scheduler = (ms: number, task: () => void) => () => void;

export interface SessionLimits {
  readonly minutes: number;
  /** Ends a session in which nothing has been said for this long, to free the one slot. */
  readonly idleMinutes: number;
}

/** Bridges one websocket to one agent, until the user leaves, the time is up or it fails. */
export class VoiceSession implements ConversationListener {
  private agent: LiveAgent | undefined;
  private cancelTimer: (() => void) | undefined;
  private cancelIdleTimer: (() => void) | undefined;
  private ended = false;

  constructor(
    private readonly socket: SessionSocket,
    private readonly agents: AgentFactory,
    private readonly schedule: Scheduler,
    private readonly limits: SessionLimits,
    private readonly onEnd: () => void,
  ) {}

  async start(): Promise<void> {
    try {
      this.agent = await this.agents(this);
      await this.agent.startScreencast((jpeg) => {
        this.socket.send({ type: 'frame', jpeg });
      });
    } catch (e) {
      log.error({ err: e }, 'Could not start the agent');
      await this.end('The CRM browser could not be started. Please try again in a minute.');
      return;
    }
    if (this.ended) return;
    this.cancelTimer = this.schedule(this.limits.minutes * 60_000, () => {
      void this.end(`The ${String(this.limits.minutes)}-minute session limit was reached.`);
    });
    this.restartIdleTimer();
    this.socket.send({ type: 'ready', minutes: this.limits.minutes });
  }

  private restartIdleTimer(): void {
    this.cancelIdleTimer?.();
    const minutes = this.limits.idleMinutes;
    this.cancelIdleTimer = this.schedule(minutes * 60_000, () => {
      void this.end(`The session closed after ${String(minutes)} minutes with nothing said.`);
    });
  }

  receive(raw: string): void {
    const message = parseClientMessage(raw);
    if (message === undefined) {
      log.warn('Ignored a malformed message from the page');
      return;
    }
    if (this.agent === undefined || this.ended) return;
    this.restartIdleTimer();
    this.agent.userSaid(message.text, message.interrupted).catch((e: unknown) => {
      log.error({ err: e }, 'Conversation failed');
    });
  }

  /** Idempotent: closes the agent's browser and frees the gate once. */
  async end(reason: string): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.cancelTimer?.();
    this.cancelIdleTimer?.();
    this.socket.send({ type: 'ended', reason });
    this.socket.close();
    try {
      await this.agent?.close();
    } catch (e) {
      log.warn({ err: e }, 'Closing the agent failed');
    } finally {
      this.onEnd();
    }
  }

  heard(text: string): void {
    this.socket.send({ type: 'heard', text });
  }

  said(text: string): void {
    this.socket.send({ type: 'said', text });
  }

  toolStarted(name: string): void {
    this.socket.send({ type: 'tool', name, status: 'started', detail: '' });
  }

  toolFinished(name: string, outcome: ToolOutcome): void {
    this.socket.send(
      outcome.ok
        ? { type: 'tool', name, status: 'ok', detail: '' }
        : { type: 'tool', name, status: 'error', detail: outcome.error },
    );
  }
}
