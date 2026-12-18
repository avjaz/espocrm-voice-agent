import type { PageDriver } from '../browser/page-driver.js';
import { logger } from '../common/logger.js';
import { toFormTime, toIsoDay } from './crm-time.js';
import type { CallCalendar } from './ports.js';
import { API, CALENDAR, calendarWeekRoute } from './selectors.js';
import type { SavedCall } from './types.js';

const log = logger.child({ module: 'calendar-view' });

export class CalendarView implements CallCalendar {
  constructor(private readonly driver: PageDriver) {}

  /** Short entries may show only the start time, so match on start time plus title. */
  async showCall(call: SavedCall): Promise<boolean> {
    await this.driver.waitForApiJson('GET', API.activities, () =>
      this.driver.goto(calendarWeekRoute(toIsoDay(call.start))),
    );
    const shown = await this.driver.reveal(CALENDAR.timedEvent, [
      toFormTime(call.start),
      call.name,
    ]);
    log.info({ callId: call.id, shown }, 'Looked for call on the calendar');
    return shown;
  }
}
