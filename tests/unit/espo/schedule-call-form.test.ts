import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import type { PageDriver } from '../../../src/browser/page-driver.js';
import { CrmPageError } from '../../../src/common/errors.js';
import { toFormDate, toFormTime } from '../../../src/espo/crm-time.js';
import { toDurationSeconds } from '../../../src/espo/duration.js';
import { contactIdsFromClasses, ScheduleCallForm } from '../../../src/espo/schedule-call-form.js';
import {
  ACCOUNT_PAGE,
  API,
  CALL_FORM,
  contactChip,
  durationOption,
  removeContactButton,
} from '../../../src/espo/selectors.js';
import { someDuration, someFutureInstant, someId, someString } from '../../support/data.js';
import { respondWith } from '../../support/driver.js';
import { contactFactory } from '../../support/factories.js';

describe('contactIdsFromClasses', () => {
  it('Can_read_contact_ids_from_attendee_chip_classes', () => {
    const first = someId();
    const second = someId();

    // When
    const actual = contactIdsFromClasses([
      `form-inline clearfix list-group-item link-with-role link-${first}`,
      `list-group-item link-${second} link-group-item-with-columns`,
    ]);

    // Then
    expect(actual).toEqual([first, second]);
  });

  it('Can_skip_chips_without_a_contact_id', () => {
    expect(contactIdsFromClasses(['list-group-item link-with-role', ''])).toEqual([]);
  });
});

describe('ScheduleCallForm', () => {
  let driver: MockProxy<PageDriver>;
  let subject: ScheduleCallForm;

  beforeEach(() => {
    driver = mock<PageDriver>();
    subject = new ScheduleCallForm(driver);
  });

  it('Can_open_the_popup_from_the_account_page', async () => {
    // When
    await subject.open();

    // Then
    expect(driver.click).toHaveBeenCalledExactlyOnceWith(ACCOUNT_PAGE.scheduleCallButton);
    expect(driver.waitFor).toHaveBeenCalledExactlyOnceWith(CALL_FORM.nameInput);
  });

  it('Can_type_the_call_name', async () => {
    const name = someString();

    // When
    await subject.setName(name);

    // Then
    expect(driver.fill).toHaveBeenCalledExactlyOnceWith(CALL_FORM.nameInput, name);
  });

  it('Can_type_the_start_date_and_time_and_wait_for_the_recalculated_end', async () => {
    // Given
    const start = someFutureInstant();
    const seconds = toDurationSeconds(someDuration());
    driver.inputValue.mockResolvedValue(String(seconds));
    const end = new Date(start.getTime() + seconds * 1000);

    // When
    await subject.setStart(start);

    // Then
    expect(driver.inputValue).toHaveBeenCalledExactlyOnceWith(CALL_FORM.durationSelect);
    expect(driver.fill).toHaveBeenNthCalledWith(1, CALL_FORM.dateStartInput, '');
    expect(driver.typeSlowly).toHaveBeenCalledExactlyOnceWith(
      CALL_FORM.dateStartInput,
      toFormDate(start),
    );
    expect(driver.press).toHaveBeenNthCalledWith(1, CALL_FORM.dateStartInput, 'Tab');
    expect(driver.fill).toHaveBeenNthCalledWith(2, CALL_FORM.timeStartInput, toFormTime(start));
    expect(driver.press).toHaveBeenNthCalledWith(2, CALL_FORM.timeStartInput, 'Tab');
    expect(driver.waitForValue).toHaveBeenNthCalledWith(1, CALL_FORM.dateEndInput, toFormDate(end));
    expect(driver.waitForValue).toHaveBeenNthCalledWith(2, CALL_FORM.timeEndInput, toFormTime(end));
  });

  it.each(['', 'abc', '0', '-300', '1.5'])(
    'Can_refuse_to_set_the_start_when_the_duration_select_holds_%j',
    async (raw) => {
      // Given
      driver.inputValue.mockResolvedValue(raw);

      // When
      const actual = subject.setStart(someFutureInstant());

      // Then
      await expect(actual).rejects.toThrow(CrmPageError);
      expect(driver.fill).not.toHaveBeenCalled();
    },
  );

  it('Can_pick_a_duration_from_the_dropdown_and_wait_for_the_recalculated_end', async () => {
    // Given
    const start = someFutureInstant();
    const minutes = someDuration();
    driver.inputValue.calledWith(CALL_FORM.dateStartInput).mockResolvedValue(toFormDate(start));
    driver.inputValue.calledWith(CALL_FORM.timeStartInput).mockResolvedValue(toFormTime(start));
    const end = new Date(start.getTime() + minutes * 60_000);

    // When
    await subject.setDuration(minutes);

    // Then
    expect(driver.click).toHaveBeenNthCalledWith(1, CALL_FORM.durationControl);
    expect(driver.click).toHaveBeenNthCalledWith(2, durationOption(toDurationSeconds(minutes)));
    expect(driver.waitForValue).toHaveBeenNthCalledWith(1, CALL_FORM.dateEndInput, toFormDate(end));
    expect(driver.waitForValue).toHaveBeenNthCalledWith(2, CALL_FORM.timeEndInput, toFormTime(end));
  });

  it('Can_refuse_to_pick_a_duration_when_the_start_is_unreadable', async () => {
    // Given
    driver.inputValue.mockResolvedValue(someString());

    // When
    const actual = subject.setDuration(someDuration());

    // Then
    await expect(actual).rejects.toThrow(CrmPageError);
    expect(driver.click).not.toHaveBeenCalled();
  });

  it('Can_add_a_contact_by_picking_their_suggestion', async () => {
    const contact = contactFactory.build();
    driver.count.mockResolvedValue(1);

    // When
    await subject.addContact(contact);

    // Then
    expect(driver.typeSlowly).toHaveBeenCalledExactlyOnceWith(
      CALL_FORM.contactsInput,
      contact.name,
    );
    expect(driver.clickText).toHaveBeenCalledExactlyOnceWith(CALL_FORM.suggestions, contact.name);
    expect(driver.count).toHaveBeenCalledExactlyOnceWith(contactChip(contact.id));
  });

  it('Can_throw_when_the_picked_suggestion_is_not_the_intended_contact', async () => {
    const contact = contactFactory.build();
    driver.count.mockResolvedValue(0);

    // When
    const actual = subject.addContact(contact);

    // Then
    await expect(actual).rejects.toThrow(CrmPageError);
    await expect(subject.addContact(contact)).rejects.toThrow(
      new RegExp(`^${contact.name} was not added as an attendee$`),
    );
  });

  it('Can_remove_an_attendee', async () => {
    const contactId = someId();

    // When
    await subject.removeContact(contactId);

    // Then
    expect(driver.click).toHaveBeenCalledExactlyOnceWith(removeContactButton(contactId));
  });

  it('Can_read_back_what_the_form_shows', async () => {
    const values = new Map<string, string>([
      [CALL_FORM.nameInput, someString()],
      [CALL_FORM.dateStartInput, someString()],
      [CALL_FORM.timeStartInput, someString()],
      [CALL_FORM.dateEndInput, someString()],
      [CALL_FORM.timeEndInput, someString()],
      [CALL_FORM.durationSelect, someString()],
    ]);
    const contactId = someId();
    driver.inputValue.mockImplementation((selector) => Promise.resolve(values.get(selector) ?? ''));
    driver.attributes.mockResolvedValue([`list-group-item link-${contactId}`]);

    // When
    const actual = await subject.readBack();

    // Then
    expect(actual).toEqual({
      name: values.get(CALL_FORM.nameInput),
      startDate: values.get(CALL_FORM.dateStartInput),
      startTime: values.get(CALL_FORM.timeStartInput),
      endDate: values.get(CALL_FORM.dateEndInput),
      endTime: values.get(CALL_FORM.timeEndInput),
      durationSeconds: values.get(CALL_FORM.durationSelect),
      contactIds: [contactId],
    });
    expect(driver.attributes).toHaveBeenCalledExactlyOnceWith(CALL_FORM.contactChips, 'class');
  });

  it('Can_save_and_return_the_new_call_id', async () => {
    const id = someId();
    respondWith(driver, { id, name: someString() });

    // When
    const actual = await subject.save();

    // Then
    expect(actual).toBe(id);
    expect(driver.waitForApiJson).toHaveBeenCalledExactlyOnceWith(
      'POST',
      API.call,
      expect.any(Function),
    );
    expect(driver.click).toHaveBeenCalledExactlyOnceWith(CALL_FORM.saveButton);
  });

  it('Can_cancel_without_saving', async () => {
    // When
    await subject.cancel();

    // Then
    expect(driver.click).toHaveBeenCalledExactlyOnceWith(CALL_FORM.cancelButton);
    expect(driver.waitForApiJson).not.toHaveBeenCalled();
  });
});
