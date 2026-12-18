import { resolve } from 'node:path';

import { logger } from '../common/logger.js';
import { compose, composeConversation } from '../composition.js';
import { loadAgentConfig, loadConfig, loadDotEnv, loadServerConfig } from '../config.js';
import { buildServer } from '../server/http-server.js';
import { SessionGate } from '../server/session-gate.js';

const log = logger.child({ module: 'serve' });

async function main(): Promise<void> {
  loadDotEnv();
  const serverConfig = loadServerConfig();
  const appConfig = loadConfig({ ...process.env, HEADLESS: process.env.HEADLESS ?? 'true' });
  const agentConfig = loadAgentConfig();
  if (process.env.ANTHROPIC_API_KEY === undefined) {
    log.warn('ANTHROPIC_API_KEY is not set: sessions will start, but the agent cannot answer');
  }
  if (serverConfig.accessToken === '') {
    log.warn('ACCESS_TOKEN is not set: anyone who can reach this server can start a session');
  }
  const server = await buildServer({
    config: serverConfig,
    gate: new SessionGate(),
    publicDir: resolve('public'),
    schedule: (ms, task) => {
      const timer = setTimeout(task, ms);
      return () => {
        clearTimeout(timer);
      };
    },
    agents: async (listener) => {
      const app = await compose(appConfig, { say: () => undefined });
      try {
        const conversation = composeConversation(app.agent, agentConfig, listener, new Date());
        return {
          userSaid: (text, interrupted) => conversation.userSaid(text, interrupted),
          startScreencast: (onFrame) => app.screencast.start(onFrame),
          close: () => app.close(),
        };
      } catch (e) {
        await app.close();
        throw e;
      }
    },
  });
  const address = await server.listen({ port: serverConfig.port, host: '0.0.0.0' });
  log.info({ address }, 'Listening');
  // Cloud Run sends SIGTERM before stopping a container; closing the server ends each session,
  // which closes its browser.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      log.info({ signal }, 'Shutting down');
      void server.close().finally(() => process.exit(0));
    });
  }
}

main().catch((e: unknown) => {
  log.fatal({ err: e }, 'Server failed to start');
  process.exitCode = 1;
});
