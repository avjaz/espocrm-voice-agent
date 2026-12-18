import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../../src/browser/page-driver.js';
import { CalendarView } from '../../../src/espo/calendar-view.js';
import { toFormTime, toIsoDay } from '../../../src/espo/crm-time.js';
import { API, CALENDAR, calendarWeekRoute } from '../../../src/espo/selectors.js';
import { respondWith } from '../../support/driver.js';
import { savedCallFactory } from '../../support/factories.js';

describe('CalendarView', () => {
  let driver: MockProxy<PageDriver>;
  let subject: CalendarView;

  beforeEach(() => {
    driver = mock<PageDriver>();
    subject = new CalendarView(driver);
  });

  it.each([true, false])(
    'Can_open_the_calls_week_and_report_whether_it_is_shown_%s',
    async (shown) => {
      const call = savedCallFactory.build();
      respondWith(driver, { list: [] });
      driver.reveal.mockResolvedValue(shown);

      // When
      const actual = await subject.showCall(call);

      // Then
      expect(actual).toBe(shown);
      expect(driver.waitForApiJson).toHaveBeenCalledExactlyOnceWith(
        'GET',
        API.activities,
        expect.any(Function),
      );
      expect(driver.goto).toHaveBeenCalledExactlyOnceWith(calendarWeekRoute(toIsoDay(call.start)));
      expect(driver.reveal).toHaveBeenCalledExactlyOnceWith(CALENDAR.timedEvent, [
        toFormTime(call.start),
        call.name,
      ]);
    },
  );
});
