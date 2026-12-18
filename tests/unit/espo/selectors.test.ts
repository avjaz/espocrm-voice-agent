import { describe, expect, it } from 'vitest';

import {
  accountContactsApi,
  accountRowLink,
  calendarWeekRoute,
  CALL_FORM,
  contactChip,
  durationOption,
  removeContactButton,
} from '../../../src/espo/selectors.js';
import { someId, somePositiveInteger } from '../../support/data.js';

describe('selectors', () => {
  it('Can_target_an_account_link_in_the_results_by_id', () => {
    const id = someId();

    expect(accountRowLink(id)).toBe(`tr[data-id="${id}"] td[data-name="name"] a`);
  });

  it('Can_build_the_account_contacts_api_path', () => {
    const id = someId();

    expect(accountContactsApi(id)).toBe(`/api/v1/Account/${id}/contacts`);
  });

  it('Can_build_a_calendar_week_route_for_a_day', () => {
    const day = new Date().toISOString().slice(0, 10);

    expect(calendarWeekRoute(day)).toBe(`#Calendar/show/mode=agendaWeek&date=${day}`);
  });

  it('Can_target_a_duration_option_by_seconds', () => {
    const seconds = somePositiveInteger();

    expect(durationOption(seconds)).toBe(
      `.modal .field[data-name="duration"] .selectize-dropdown .option[data-value="${String(seconds)}"]`,
    );
  });

  it('Can_target_an_attendee_chip_and_its_remove_button_by_contact_id', () => {
    const id = someId();

    expect(contactChip(id)).toBe(`${CALL_FORM.contactChips}.link-${id}`);
    expect(removeContactButton(id)).toBe(
      `${CALL_FORM.contactChips}.link-${id} [data-action="clearLink"]`,
    );
  });
});
