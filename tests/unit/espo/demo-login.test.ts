import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../../src/browser/page-driver.js';
import { DemoLogin } from '../../../src/espo/demo-login.js';
import { LOGIN, ROUTES } from '../../../src/espo/selectors.js';
import { somePositiveInteger } from '../../support/data.js';

describe('DemoLogin', () => {
  let driver: MockProxy<PageDriver>;
  let subject: DemoLogin;

  beforeEach(() => {
    driver = mock<PageDriver>();
    subject = new DemoLogin(driver);
  });

  it('Can_click_login_and_wait_for_the_app_when_the_login_screen_shows', async () => {
    // Given
    driver.count.mockResolvedValue(somePositiveInteger());

    // When
    await subject.ensure();

    // Then
    expect(driver.goto).toHaveBeenCalledExactlyOnceWith(ROUTES.home);
    expect(driver.waitFor).toHaveBeenNthCalledWith(1, `${LOGIN.button}, ${LOGIN.appShell}`);
    expect(driver.count).toHaveBeenCalledExactlyOnceWith(LOGIN.button);
    expect(driver.click).toHaveBeenCalledExactlyOnceWith(LOGIN.button);
    expect(driver.waitFor).toHaveBeenNthCalledWith(2, LOGIN.appShell);
  });

  it('Can_skip_login_when_the_app_is_already_open', async () => {
    // Given
    driver.count.mockResolvedValue(0);

    // When
    await subject.ensure();

    // Then
    expect(driver.click).not.toHaveBeenCalled();
    expect(driver.waitFor).toHaveBeenCalledExactlyOnceWith(`${LOGIN.button}, ${LOGIN.appShell}`);
  });
});
