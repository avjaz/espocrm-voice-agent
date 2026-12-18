import type { PageDriver } from '../browser/page-driver.js';
import { logger } from '../common/logger.js';
import { LOGIN, ROUTES } from './selectors.js';

const log = logger.child({ module: 'demo-login' });

/** Gets past the public demo's one-click login screen, if the browser is shown it. */
export class DemoLogin {
  constructor(private readonly driver: PageDriver) {}

  async ensure(): Promise<void> {
    await this.driver.goto(ROUTES.home);
    await this.driver.waitFor(`${LOGIN.button}, ${LOGIN.appShell}`);
    if ((await this.driver.count(LOGIN.button)) === 0) {
      log.info('Already logged in');
      return;
    }
    await this.driver.click(LOGIN.button);
    await this.driver.waitFor(LOGIN.appShell);
    log.info('Logged in to the demo');
  }
}
