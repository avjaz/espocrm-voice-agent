import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';
import WebSocket from 'ws';

import { buildServer, rawText, tokenAccepted } from '../../../src/server/http-server.js';
import { SessionGate } from '../../../src/server/session-gate.js';
import type { LiveAgent } from '../../../src/server/voice-session.js';
import { someString } from '../../support/data.js';

describe('tokenAccepted', () => {
  it.each([
    ['no token is configured', '', 'anything', true],
    ['the token matches', 'secret', 'secret', true],
    ['the token differs', 'secret', 'secreT', false],
    ['the length differs', 'secret', 'secrets', false],
  ])('Can_decide_when_%s', (_case, expected, given, accepted) => {
    expect(tokenAccepted(expected, given)).toBe(accepted);
  });
});

describe('rawText', () => {
  it('Can_read_text_in_every_form_ws_delivers', () => {
    const text = someString();
    const bytes = Buffer.from(text);

    expect(rawText(bytes)).toBe(text);
    expect(rawText([bytes.subarray(0, 2), bytes.subarray(2)])).toBe(text);
    expect(rawText(new Uint8Array(bytes).buffer)).toBe(text);
  });
});

describe('buildServer', () => {
  const token = 'k3y';
  let agent: MockProxy<LiveAgent>;
  let gate: SessionGate;
  let app: FastifyInstance;
  let page: string;

  beforeEach(async () => {
    const publicDir = mkdtempSync(join(tmpdir(), 'cedric-public-'));
    page = `<p>${someString()}</p>`;
    writeFileSync(join(publicDir, 'index.html'), page);
    agent = mock<LiveAgent>();
    agent.startScreencast.mockResolvedValue();
    agent.userSaid.mockResolvedValue();
    agent.close.mockResolvedValue();
    gate = new SessionGate();
    app = await buildServer({
      config: { port: 0, accessToken: token, sessionMinutes: 15, idleMinutes: 3 },
      gate,
      agents: () => Promise.resolve(agent),
      schedule: () => () => undefined,
      publicDir,
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  async function connect(path: string): Promise<{ ws: WebSocket; received: unknown[] }> {
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const ws = new WebSocket(`${address.replace('http', 'ws')}${path}`);
    const received: unknown[] = [];
    ws.on('message', (data: Buffer) => {
      const parsed: unknown = JSON.parse(data.toString('utf8'));
      received.push(parsed);
    });
    await new Promise((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });
    return { ws, received };
  }

  it('Can_serve_the_page_and_a_health_check', async () => {
    const home = await app.inject({ url: '/' });
    const health = await app.inject({ url: '/health' });

    expect(home.body).toBe(page);
    expect(health.json()).toEqual({ ok: true, busy: false });
  });

  it('Can_start_a_session_for_a_valid_token', async () => {
    // When
    const { ws, received } = await connect(`/session?k=${token}`);
    await vi.waitFor(() => {
      expect(received).toContainEqual({ type: 'ready', minutes: 15 });
    });
    ws.send(JSON.stringify({ type: 'user', text: 'hello' }));

    // Then
    await vi.waitFor(() => {
      expect(agent.userSaid).toHaveBeenCalledExactlyOnceWith('hello', false);
    });
    expect(gate.busy).toBe(true);
    ws.close();
    await vi.waitFor(() => {
      expect(gate.busy).toBe(false);
    });
    expect(agent.close).toHaveBeenCalledOnce();
  });

  it('Can_turn_away_a_missing_token', async () => {
    // When
    const { received } = await connect('/session');

    // Then
    await vi.waitFor(() => {
      expect(received).toEqual([{ type: 'ended', reason: 'This link is missing its access key.' }]);
    });
    expect(gate.busy).toBe(false);
  });

  it('Can_say_busy_while_another_session_runs', async () => {
    gate.tryEnter();

    // When
    const { received } = await connect(`/session?k=${token}`);

    // Then
    await vi.waitFor(() => {
      expect(received).toEqual([{ type: 'busy' }]);
    });
  });
});
