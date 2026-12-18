import { createInterface } from 'node:readline/promises';

import { compose, composeConversation } from '../composition.js';
import { loadAgentConfig, loadConfig, loadDotEnv } from '../config.js';

// Type to the agent instead of talking to it: the cheapest way to try the prompt and tools.
// Needs ANTHROPIC_API_KEY (in .env or the environment).

async function main(): Promise<void> {
  loadDotEnv();
  const app = await compose(loadConfig(), { say: () => undefined });
  const conversation = composeConversation(
    app.agent,
    loadAgentConfig(),
    {
      heard: () => undefined,
      said: (text) => {
        console.log(`agent> ${text}`);
      },
      toolStarted: (name, input) => {
        console.log(`  [${name}] ${JSON.stringify(input)}`);
      },
      toolFinished: (name, outcome) => {
        console.log(`  [${name}] ${outcome.ok ? 'ok' : `error: ${outcome.error}`}`);
      },
    },
    new Date(),
  );
  const input = createInterface({ input: process.stdin, output: process.stdout });
  console.log(
    '\nReady. Type to the agent here; the browser window shows what it does.\n' +
      'Try: I want to call someone from Irving. Press Ctrl+D to quit.\n',
  );
  try {
    for (;;) {
      const line = await input.question('you> ');
      await conversation.userSaid(line);
    }
  } catch (e) {
    if (!(e instanceof Error && e.name === 'AbortError')) throw e;
  } finally {
    input.close();
    await app.close();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
