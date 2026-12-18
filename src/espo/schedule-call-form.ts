import type { PageDriver } from '../browser/page-driver.js';
import { CrmPageError } from '../common/errors.js';
import { logger } from '../common/logger.js';
import { toCreatedId } from '../mapping/espo-mappers.js';
import { fromFormDateTime, toFormDate, toFormTime } from './crm-time.js';
import { type DurationMinutes, toDurationSeconds } from './duration.js';
import type { CallForm } from './ports.js';
import {
  ACCOUNT_PAGE,
  API,
  CALL_FORM,
  contactChip,
  durationOption,
  removeContactButton,
} from './selectors.js';
import type { CallFormState, ContactRef } from './types.js';

const log = logger.child({ module: 'schedule-call-form' });

/** Each attendee chip carries a `link-<contactId>` class; EspoCRM ids are lowercase hex. */
const CHIP_ID = /\blink-([0-9a-f]{12,})\b/;

export function contactIdsFromClasses(classAttributes: readonly string[]): readonly string[] {
  return classAttributes.flatMap((classes) => {
    const id = CHIP_ID.exec(classes)?.[1];
    return id === undefined ? [] : [id];
  });
}

export class ScheduleCallForm implements CallForm {
  constructor(private readonly driver: PageDriver) {}

  async open(): Promise<void> {
    await this.driver.click(ACCOUNT_PAGE.scheduleCallButton);
    await this.driver.waitFor(CALL_FORM.nameInput);
  }

  setName(name: string): Promise<void> {
    return this.driver.fill(CALL_FORM.nameInput, name);
  }

  /**
   * Types the date and time; tabbing out lets EspoCRM recalculate the end time. The date picker
   * reverts a value set with `fill`, so the date is typed key by key. The recalculation re-renders
   * the duration widget, so wait for the new end before anything else touches the form.
   */
  async setStart(start: Date): Promise<void> {
    const durationMs = await this.currentDurationMs();
    await this.driver.fill(CALL_FORM.dateStartInput, '');
    await this.driver.typeSlowly(CALL_FORM.dateStartInput, toFormDate(start));
    await this.driver.press(CALL_FORM.dateStartInput, 'Tab');
    await this.driver.fill(CALL_FORM.timeStartInput, toFormTime(start));
    await this.driver.press(CALL_FORM.timeStartInput, 'Tab');
    await this.waitForEnd(start, durationMs);
  }

  /** Picking a duration also recalculates the end and re-renders fields, so wait for that too. */
  async setDuration(minutes: DurationMinutes): Promise<void> {
    const start = await this.currentStart();
    const seconds = toDurationSeconds(minutes);
    await this.driver.click(CALL_FORM.durationControl);
    await this.driver.click(durationOption(seconds));
    await this.waitForEnd(start, seconds * 1000);
  }

  private async waitForEnd(start: Date, durationMs: number): Promise<void> {
    const end = new Date(start.getTime() + durationMs);
    await this.driver.waitForValue(CALL_FORM.dateEndInput, toFormDate(end));
    await this.driver.waitForValue(CALL_FORM.timeEndInput, toFormTime(end));
  }

  private async currentStart(): Promise<Date> {
    const date = await this.driver.inputValue(CALL_FORM.dateStartInput);
    const time = await this.driver.inputValue(CALL_FORM.timeStartInput);
    const start = fromFormDateTime(date, time);
    if (start === undefined) {
      log.error({ date, time }, 'Start fields hold no usable value');
      throw new CrmPageError(`The call form shows an unexpected start: "${date} ${time}"`);
    }
    return start;
  }

  private async currentDurationMs(): Promise<number> {
    const raw = await this.driver.inputValue(CALL_FORM.durationSelect);
    const seconds = Number(raw);
    if (!Number.isInteger(seconds) || seconds <= 0) {
      log.error({ raw }, 'Duration select holds no usable value');
      throw new CrmPageError(`The call form shows an unexpected duration: "${raw}"`);
    }
    return seconds * 1000;
  }

  async addContact(contact: ContactRef): Promise<void> {
    await this.driver.typeSlowly(CALL_FORM.contactsInput, contact.name);
    await this.driver.clickText(CALL_FORM.suggestions, contact.name);
    if ((await this.driver.count(contactChip(contact.id))) === 0) {
      log.error({ contactId: contact.id }, 'Attendee chip missing after picking a suggestion');
      throw new CrmPageError(`${contact.name} was not added as an attendee`);
    }
  }

  removeContact(contactId: string): Promise<void> {
    return this.driver.click(removeContactButton(contactId));
  }

  async readBack(): Promise<CallFormState> {
    return {
      name: await this.driver.inputValue(CALL_FORM.nameInput),
      startDate: await this.driver.inputValue(CALL_FORM.dateStartInput),
      startTime: await this.driver.inputValue(CALL_FORM.timeStartInput),
      endDate: await this.driver.inputValue(CALL_FORM.dateEndInput),
      endTime: await this.driver.inputValue(CALL_FORM.timeEndInput),
      durationSeconds: await this.driver.inputValue(CALL_FORM.durationSelect),
      contactIds: contactIdsFromClasses(
        await this.driver.attributes(CALL_FORM.contactChips, 'class'),
      ),
    };
  }

  async save(): Promise<string> {
    const body = await this.driver.waitForApiJson('POST', API.call, () =>
      this.driver.click(CALL_FORM.saveButton),
    );
    const id = toCreatedId(body);
    log.info({ callId: id }, 'Saved call');
    return id;
  }

  cancel(): Promise<void> {
    return this.driver.click(CALL_FORM.cancelButton);
  }
}
