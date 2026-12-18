import { timingSafeEqual } from 'node:crypto';

import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import type { RawData } from 'ws';
import { z } from 'zod';

import type { ServerConfig } from '../config.js';
import type { ServerMessage } from './protocol.js';
import type { SessionGate } from './session-gate.js';
import { type AgentFactory, type Scheduler, VoiceSession } from './voice-session.js';

export interface ServerDeps {
  readonly config: ServerConfig;
  readonly gate: SessionGate;
  readonly agents: AgentFactory;
  readonly schedule: Scheduler;
  readonly publicDir: string;
}

const sessionQuery = z.object({ k: z.string().default('') });

/** A websocket message as text, whichever form `ws` delivered it in. */
export function rawText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  return Buffer.from(new Uint8Array(data)).toString('utf8');
}

/** True when no token is configured, or `given` matches it. */
export function tokenAccepted(expected: string, given: string): boolean {
  if (expected === '') return true;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The page, a health check, and `/session`: one websocket per voice session. */
export async function buildServer(deps: ServerDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(fastifyWebsocket);
  await app.register(fastifyStatic, { root: deps.publicDir });

  // Not /healthz: Cloud Run reserves paths ending in z.
  app.get('/health', () => ({ ok: true, busy: deps.gate.busy }));

  app.get('/session', { websocket: true }, (socket, request) => {
    const send = (message: ServerMessage): void => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
    };
    const { k } = sessionQuery.parse(request.query);
    if (!tokenAccepted(deps.config.accessToken, k)) {
      send({ type: 'ended', reason: 'This link is missing its access key.' });
      socket.close();
      return;
    }
    const release = deps.gate.tryEnter();
    if (release === undefined) {
      send({ type: 'busy' });
      socket.close();
      return;
    }
    const session = new VoiceSession(
      {
        send,
        close: () => {
          socket.close();
        },
      },
      deps.agents,
      deps.schedule,
      { minutes: deps.config.sessionMinutes, idleMinutes: deps.config.idleMinutes },
      release,
    );
    socket.on('message', (data) => {
      session.receive(rawText(data));
    });
    socket.on('close', () => {
      void session.end('closed');
    });
    void session.start();
  });

  return app;
}
