import { compose } from '../composition.js';
import { loadConfig } from '../config.js';
import { toUserMessage } from '../flows/failure-messages.js';
import type { Narrator } from '../flows/narrator.js';
import { CliUsageError, parseCliArgs } from './cli-args.js';

const narrator: Narrator = {
  say: (text) => {
    console.log(`agent> ${text}`);
  },
};

async function main(): Promise<number> {
  const request = parseCliArgs(process.argv.slice(2), new Date());
  const app = await compose(loadConfig(), narrator);
  try {
    const outcome = await app.scheduleCall.run(request);
    console.log(JSON.stringify(outcome, null, 2));
    return 0;
  } catch (e) {
    const message = toUserMessage(e);
    if (message === undefined) throw e;
    narrator.say(message);
    return 1;
  } finally {
    if (request.keepOpen) {
      console.log('Browser left open; press Ctrl+C to close it.');
      await new Promise<void>((resolve) => {
        process.once('SIGINT', () => {
          resolve();
        });
      });
    }
    await app.close();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    console.error(e instanceof CliUsageError ? `Usage: ${e.message}` : e);
    process.exitCode = 2;
  },
);
