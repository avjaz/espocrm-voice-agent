export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

/**
 * The narrow set of browser actions the CRM layer needs. Keeping Playwright behind this port
 * means every CRM class is unit tested against a typed mock, and the same actions can later be
 * exposed to the voice agent as tools.
 */
export interface PageDriver {
  /** Navigates to an in-app route such as `#Account`. */
  goto(route: string): Promise<void>;
  fill(selector: string, value: string): Promise<void>;
  click(selector: string): Promise<void>;
  press(selector: string, key: string): Promise<void>;
  /** Types key by key, so autocomplete widgets react as they would to a person. */
  typeSlowly(selector: string, text: string): Promise<void>;
  /** Clicks the element inside `containerSelector` whose text is exactly `text`. */
  clickText(containerSelector: string, text: string): Promise<void>;
  waitFor(selector: string): Promise<void>;
  /** Waits until the first input matching `selector` holds exactly `value`. */
  waitForValue(selector: string, value: string): Promise<void>;
  /**
   * Runs `action` and resolves with the JSON body of the API response it triggers: the first
   * `method` response whose path ends with `pathSuffix` and whose query has every `params` entry.
   */
  waitForApiJson(
    method: HttpMethod,
    pathSuffix: string,
    action: () => Promise<void>,
    params?: Readonly<Record<string, string>>,
  ): Promise<unknown>;
  inputValue(selector: string): Promise<string>;
  attributes(selector: string, name: string): Promise<readonly string[]>;
  count(selector: string): Promise<number>;
  /** Scrolls to and highlights the first match containing every one of `texts`; false if none appears. */
  reveal(selector: string, texts: readonly string[]): Promise<boolean>;
  /** Evaluates a script expression in the page and returns its (awaited) result. */
  evaluate(expression: string): Promise<unknown>;
}
