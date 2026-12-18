import { describe, expect, it } from 'vitest';

import { CrmResponseError } from '../../../src/common/errors.js';
import {
  toAccountMatches,
  toContactRefs,
  toCreatedId,
  toSavedCall,
} from '../../../src/mapping/espo-mappers.js';
import { someFutureInstant, someId, somePositiveInteger, someString } from '../../support/data.js';
import { accountFactory, contactFactory } from '../../support/factories.js';

const toApi = (instant: Date): string => instant.toISOString().slice(0, 19).replace('T', ' ');

function someCallBody(overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  const contact = contactFactory.build();
  return {
    id: someId(),
    name: someString(),
    status: someString(),
    dateStart: toApi(someFutureInstant()),
    dateEnd: toApi(someFutureInstant()),
    duration: somePositiveInteger(),
    parentId: someId(),
    contactsIds: [contact.id],
    contactsNames: { [contact.id]: contact.name },
    extraField: someString(),
    ...overrides,
  };
}

describe('espo-mappers', () => {
  it('Can_map_an_account_list_keeping_only_id_and_name', () => {
    const accounts = accountFactory.buildList(2);
    const body = {
      total: accounts.length,
      list: accounts.map((account) => ({ ...account, industry: someString() })),
    };

    // When
    const actual = toAccountMatches(body);

    // Then
    expect(actual).toEqual(accounts);
  });

  it('Can_reject_an_account_list_with_a_missing_name', () => {
    // When
    const actual = () => toAccountMatches({ list: [{ id: someId(), name: null }] });

    // Then
    expect(actual).toThrow(CrmResponseError);
    expect(actual).toThrow(/^Unexpected account search response from EspoCRM$/);
  });

  it('Can_map_an_account_contacts_list', () => {
    const contacts = contactFactory.buildList(2);

    // When
    const actual = toContactRefs({ total: contacts.length, list: contacts });

    // Then
    expect(actual).toEqual(contacts);
  });

  it('Can_reject_a_contacts_response_without_a_list', () => {
    expect(() => toContactRefs({})).toThrow(/^Unexpected account contacts response from EspoCRM$/);
  });

  it('Can_read_the_id_of_a_created_record', () => {
    const id = someId();

    expect(toCreatedId({ id, name: someString() })).toBe(id);
  });

  it('Can_reject_a_create_response_without_an_id', () => {
    expect(() => toCreatedId({ name: someString() })).toThrow(
      /^Unexpected create response from EspoCRM$/,
    );
  });

  it('Can_map_a_call_record', () => {
    const start = someFutureInstant();
    const end = someFutureInstant();
    const contact = contactFactory.build();
    const body = someCallBody({
      dateStart: toApi(start),
      dateEnd: toApi(end),
      contactsIds: [contact.id],
      contactsNames: { [contact.id]: contact.name },
    });

    // When
    const actual = toSavedCall(body);

    // Then
    expect(actual).toEqual({
      id: body.id,
      name: body.name,
      status: body.status,
      start,
      end,
      durationSeconds: body.duration,
      parentId: body.parentId,
      contacts: [contact],
    });
  });

  it('Can_map_a_call_with_no_parent_and_an_unnamed_attendee', () => {
    const contactId = someId();

    // When
    const actual = toSavedCall(
      someCallBody({ parentId: null, contactsIds: [contactId], contactsNames: {} }),
    );

    // Then
    expect(actual.parentId).toBeNull();
    expect(actual.contacts).toEqual([{ id: contactId, name: '' }]);
  });

  it.each(['dateStart', 'dateEnd'])('Can_reject_a_call_whose_%s_is_unreadable', (field) => {
    const body = someCallBody({ [field]: someString() });

    // When
    const actual = () => toSavedCall(body);

    // Then
    expect(actual).toThrow(CrmResponseError);
    expect(actual).toThrow(
      new RegExp(`^Call ${String(body.id)} has dates EspoCRM did not format as expected$`),
    );
  });

  it('Can_reject_a_call_missing_its_attendees', () => {
    expect(() => toSavedCall(someCallBody({ contactsIds: undefined }))).toThrow(
      /^Unexpected call response from EspoCRM$/,
    );
  });
});
