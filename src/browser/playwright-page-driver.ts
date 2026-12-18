import { errors, type Page } from 'playwright';

import { logger } from '../common/logger.js';
import { isApiResponse } from './api-response.js';
import type { HttpMethod, PageDriver } from './page-driver.js';

const log = logger.child({ module: 'playwright-page-driver' });

const HIGHLIGHT_ATTRIBUTE = 'data-agent-highlight';

/**
 * Styles the highlight tag: a bold outline, and a calendar entry squeezed beside overlapping ones
 * widened to its day column and lifted on top. Playwright's `highlight()` adds a selector tooltip.
 */
export const HIGHLIGHT_CSS = [
  `[${HIGHLIGHT_ATTRIBUTE}] { outline: 3px solid #f59e0b !important; outline-offset: 1px;`,
  '  box-shadow: 0 0 0 6px rgba(245, 158, 11, 0.4) !important; }',
  `.fc-timegrid-event-harness:has(> [${HIGHLIGHT_ATTRIBUTE}]) {`,
  '  inset-inline: 0 !important; z-index: 1000 !important; }',
].join('\n');

/** Runs in the page, so it is self-contained: no imports or module constants. */
export function tagForViewer(element: Element): void {
  element.setAttribute('data-agent-highlight', '');
}

/** Runs in the page, so it is self-contained: no imports or module constants. */
export function untagForViewer(elements: readonly Element[]): void {
  for (const element of elements) element.removeAttribute('data-agent-highlight');
}

export interface DriverSettings {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly typingDelayMs: number;
}

export class PlaywrightPageDriver implements PageDriver {
  constructor(
    private readonly page: Page,
    private readonly settings: DriverSettings,
  ) {}

  async goto(route: string): Promise<void> {
    log.debug({ route }, 'Navigating');
    await this.page.goto(`${this.settings.baseUrl}/${route}`, { waitUntil: 'domcontentloaded' });
  }

  fill(selector: string, value: string): Promise<void> {
    return this.page.locator(selector).fill(value);
  }

  click(selector: string): Promise<void> {
    return this.page.locator(selector).click();
  }

  press(selector: string, key: string): Promise<void> {
    return this.page.locator(selector).press(key);
  }

  typeSlowly(selector: string, text: string): Promise<void> {
    return this.page
      .locator(selector)
      .pressSequentially(text, { delay: this.settings.typingDelayMs });
  }

  clickText(containerSelector: string, text: string): Promise<void> {
    return this.page.locator(containerSelector).getByText(text, { exact: true }).first().click();
  }

  waitFor(selector: string): Promise<void> {
    return this.page
      .locator(selector)
      .first()
      .waitFor({ state: 'visible', timeout: this.settings.timeoutMs });
  }

  async waitForValue(selector: string, value: string): Promise<void> {
    const target = JSON.stringify(selector);
    const wanted = JSON.stringify(value);
    await this.page.waitForFunction(
      `document.querySelector(${target})?.value === ${wanted}`,
      undefined,
      {
        timeout: this.settings.timeoutMs,
      },
    );
  }

  async waitForApiJson(
    method: HttpMethod,
    pathSuffix: string,
    action: () => Promise<void>,
    params: Readonly<Record<string, string>> = {},
  ): Promise<unknown> {
    const [response] = await Promise.all([
      this.page.waitForResponse(isApiResponse(method, pathSuffix, params), {
        timeout: this.settings.timeoutMs,
      }),
      action(),
    ]);
    const body: unknown = await response.json();
    return body;
  }

  inputValue(selector: string): Promise<string> {
    return this.page.locator(selector).inputValue();
  }

  async attributes(selector: string, name: string): Promise<readonly string[]> {
    const elements = await this.page.locator(selector).all();
    const values = await Promise.all(elements.map((element) => element.getAttribute(name)));
    return values.map((value) => value ?? '');
  }

  count(selector: string): Promise<number> {
    return this.page.locator(selector).count();
  }

  async reveal(selector: string, texts: readonly string[]): Promise<boolean> {
    const target = texts
      .reduce((matches, text) => matches.filter({ hasText: text }), this.page.locator(selector))
      .first();
    try {
      await target.waitFor({ state: 'attached', timeout: this.settings.timeoutMs });
    } catch (e) {
      if (!(e instanceof errors.TimeoutError)) throw e;
      log.info({ selector, texts }, 'Element to reveal never appeared');
      return false;
    }
    await target.scrollIntoViewIfNeeded();
    await this.page.addStyleTag({ content: HIGHLIGHT_CSS });
    await this.page.locator(`[${HIGHLIGHT_ATTRIBUTE}]`).evaluateAll(untagForViewer);
    await target.evaluate(tagForViewer);
    return true;
  }

  async evaluate(expression: string): Promise<unknown> {
    const result: unknown = await this.page.evaluate(expression);
    return result;
  }
}
