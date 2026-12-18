import { errors, type Locator, type Page, type Response } from 'playwright';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import {
  type DriverSettings,
  HIGHLIGHT_CSS,
  tagForViewer,
  untagForViewer,
  PlaywrightPageDriver,
} from '../../../src/browser/playwright-page-driver.js';
import { someKey, somePositiveInteger, someString } from '../../support/data.js';

describe('PlaywrightPageDriver', () => {
  let page: MockProxy<Page>;
  let locator: MockProxy<Locator>;
  let settings: DriverSettings;
  let subject: PlaywrightPageDriver;

  beforeEach(() => {
    page = mock<Page>();
    locator = mock<Locator>();
    page.locator.mockReturnValue(locator);
    locator.first.mockReturnValue(locator);
    locator.filter.mockReturnValue(locator);
    locator.getByText.mockReturnValue(locator);
    settings = {
      baseUrl: `https://${someString()}.example`,
      timeoutMs: somePositiveInteger(),
      typingDelayMs: somePositiveInteger(),
    };
    subject = new PlaywrightPageDriver(page, settings);
  });

  it('Can_wait_for_an_input_to_hold_a_value', async () => {
    const selector = someString();
    const value = someString();

    // When
    await subject.waitForValue(selector, value);

    // Then
    expect(page.waitForFunction).toHaveBeenCalledExactlyOnceWith(
      `document.querySelector(${JSON.stringify(selector)})?.value === ${JSON.stringify(value)}`,
      undefined,
      { timeout: settings.timeoutMs },
    );
  });

  it('Can_navigate_to_a_route_under_the_base_url', async () => {
    const route = `#${someString()}`;

    // When
    await subject.goto(route);

    // Then
    expect(page.goto).toHaveBeenCalledExactlyOnceWith(`${settings.baseUrl}/${route}`, {
      waitUntil: 'domcontentloaded',
    });
  });

  it('Can_fill_the_element_matching_a_selector', async () => {
    const selector = someString();
    const value = someString();

    // When
    await subject.fill(selector, value);

    // Then
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
    expect(locator.fill).toHaveBeenCalledExactlyOnceWith(value);
  });

  it('Can_click_the_element_matching_a_selector', async () => {
    const selector = someString();

    // When
    await subject.click(selector);

    // Then
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
    expect(locator.click).toHaveBeenCalledOnce();
  });

  it('Can_press_a_key_on_the_element_matching_a_selector', async () => {
    const selector = someString();
    const key = someKey();

    // When
    await subject.press(selector, key);

    // Then
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
    expect(locator.press).toHaveBeenCalledExactlyOnceWith(key);
  });

  it('Can_type_key_by_key_with_the_configured_delay', async () => {
    const selector = someString();
    const text = someString();

    // When
    await subject.typeSlowly(selector, text);

    // Then
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
    expect(locator.pressSequentially).toHaveBeenCalledExactlyOnceWith(text, {
      delay: settings.typingDelayMs,
    });
  });

  it('Can_click_the_first_exact_text_match_inside_a_container', async () => {
    const container = someString();
    const text = someString();

    // When
    await subject.clickText(container, text);

    // Then
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(container);
    expect(locator.getByText).toHaveBeenCalledExactlyOnceWith(text, { exact: true });
    expect(locator.first).toHaveBeenCalledOnce();
    expect(locator.click).toHaveBeenCalledOnce();
  });

  it('Can_wait_for_the_first_match_to_be_visible', async () => {
    const selector = someString();

    // When
    await subject.waitFor(selector);

    // Then
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
    expect(locator.waitFor).toHaveBeenCalledExactlyOnceWith({
      state: 'visible',
      timeout: settings.timeoutMs,
    });
  });

  it('Can_return_the_json_body_of_the_response_an_action_triggers', async () => {
    const response = mock<Response>();
    const body = { id: someString() };
    const action = vi.fn<() => Promise<void>>();
    page.waitForResponse.mockResolvedValue(response);
    response.json.mockResolvedValue(body);
    action.mockResolvedValue();

    // When
    const actual = await subject.waitForApiJson('POST', `/${someString()}`, action);

    // Then
    expect(actual).toBe(body);
    expect(action).toHaveBeenCalledOnce();
    expect(page.waitForResponse).toHaveBeenCalledExactlyOnceWith(expect.any(Function), {
      timeout: settings.timeoutMs,
    });
  });

  it('Can_wait_for_a_response_with_query_params', async () => {
    const response = mock<Response>();
    const body = { list: [] };
    const action = vi.fn<() => Promise<void>>();
    page.waitForResponse.mockResolvedValue(response);
    response.json.mockResolvedValue(body);
    action.mockResolvedValue();

    // When
    const actual = await subject.waitForApiJson('GET', `/${someString()}`, action, {
      [someString()]: someString(),
    });

    // Then
    expect(actual).toBe(body);
    expect(action).toHaveBeenCalledOnce();
  });

  it('Can_read_an_input_value', async () => {
    const selector = someString();
    const value = someString();
    locator.inputValue.mockResolvedValue(value);

    // When
    const actual = await subject.inputValue(selector);

    // Then
    expect(actual).toBe(value);
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
  });

  it('Can_read_an_attribute_from_every_match_using_blank_for_missing_ones', async () => {
    const selector = someString();
    const name = someString();
    const value = someString();
    const withAttribute = mock<Locator>();
    const withoutAttribute = mock<Locator>();
    locator.all.mockResolvedValue([withAttribute, withoutAttribute]);
    withAttribute.getAttribute.mockResolvedValue(value);
    withoutAttribute.getAttribute.mockResolvedValue(null);

    // When
    const actual = await subject.attributes(selector, name);

    // Then
    expect(actual).toEqual([value, '']);
    expect(withAttribute.getAttribute).toHaveBeenCalledExactlyOnceWith(name);
    expect(withoutAttribute.getAttribute).toHaveBeenCalledExactlyOnceWith(name);
  });

  it('Can_count_matches', async () => {
    const selector = someString();
    const count = somePositiveInteger();
    locator.count.mockResolvedValue(count);

    // When
    const actual = await subject.count(selector);

    // Then
    expect(actual).toBe(count);
    expect(page.locator).toHaveBeenCalledExactlyOnceWith(selector);
  });

  it('Can_scroll_to_and_highlight_an_element_containing_every_text', async () => {
    const selector = someString();
    const first = someString();
    const second = someString();
    locator.waitFor.mockResolvedValue();

    // When
    const actual = await subject.reveal(selector, [first, second]);

    // Then
    expect(actual).toBe(true);
    expect(page.locator).toHaveBeenNthCalledWith(1, selector);
    expect(locator.filter).toHaveBeenNthCalledWith(1, { hasText: first });
    expect(locator.filter).toHaveBeenNthCalledWith(2, { hasText: second });
    expect(locator.waitFor).toHaveBeenCalledExactlyOnceWith({
      state: 'attached',
      timeout: settings.timeoutMs,
    });
    expect(locator.scrollIntoViewIfNeeded).toHaveBeenCalledOnce();
    expect(page.addStyleTag).toHaveBeenCalledExactlyOnceWith({ content: HIGHLIGHT_CSS });
    expect(page.locator).toHaveBeenLastCalledWith('[data-agent-highlight]');
    expect(locator.evaluateAll).toHaveBeenCalledExactlyOnceWith(untagForViewer);
    expect(locator.evaluate).toHaveBeenCalledExactlyOnceWith(tagForViewer);
  });

  it('Can_report_false_when_the_element_to_reveal_never_appears', async () => {
    locator.waitFor.mockRejectedValue(new errors.TimeoutError(someString()));

    // When
    const actual = await subject.reveal(someString(), [someString()]);

    // Then
    expect(actual).toBe(false);
    expect(locator.scrollIntoViewIfNeeded).not.toHaveBeenCalled();
    expect(locator.evaluate).not.toHaveBeenCalled();
  });

  it('Can_rethrow_errors_other_than_timeouts_while_revealing', async () => {
    const message = someString();
    locator.waitFor.mockRejectedValue(new Error(message));

    // When
    const actual = subject.reveal(someString(), [someString()]);

    // Then
    await expect(actual).rejects.toThrow(new RegExp(`^${message}$`));
    expect(locator.evaluate).not.toHaveBeenCalled();
  });

  it('Can_return_the_result_of_evaluating_an_expression', async () => {
    const expression = someString();
    const result = { value: someString() };
    page.evaluate.mockResolvedValue(result);

    // When
    const actual = await subject.evaluate(expression);

    // Then
    expect(actual).toBe(result);
    expect(page.evaluate).toHaveBeenCalledExactlyOnceWith(expression);
  });

  it('Can_tag_an_element_for_the_viewer', () => {
    const element = mock<Element>();

    // When
    tagForViewer(element);

    // Then
    expect(element.setAttribute).toHaveBeenCalledExactlyOnceWith('data-agent-highlight', '');
  });

  it('Can_untag_every_earlier_highlight', () => {
    const elements = [mock<Element>(), mock<Element>()];

    // When
    untagForViewer(elements);

    // Then
    elements.forEach((element) => {
      expect(element.removeAttribute).toHaveBeenCalledExactlyOnceWith('data-agent-highlight');
    });
  });
});
