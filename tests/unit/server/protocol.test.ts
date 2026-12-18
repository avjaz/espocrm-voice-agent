import { describe, expect, it } from 'vitest';

import { parseClientMessage, parseServerMessage } from '../../../src/server/protocol.js';
import { someString } from '../../support/data.js';

describe('parseClientMessage', () => {
  it('Can_read_what_the_user_said', () => {
    const text = someString();

    expect(parseClientMessage(JSON.stringify({ type: 'user', text: ` ${text} ` }))).toEqual({
      type: 'user',
      text,
      interrupted: false,
    });
  });

  it.each([
    ['not json', '{'],
    ['an unknown type', JSON.stringify({ type: 'other', text: 'hi' })],
    ['blank words', JSON.stringify({ type: 'user', text: '  ' })],
    ['too much text', JSON.stringify({ type: 'user', text: 'x'.repeat(2001) })],
  ])('Can_reject_%s', (_case, raw) => {
    expect(parseClientMessage(raw)).toBeUndefined();
  });
});

describe('parseServerMessage', () => {
  it('Can_read_each_kind_of_server_message', () => {
    const messages = [
      { type: 'ready', minutes: 15 },
      { type: 'busy' },
      { type: 'heard', text: someString() },
      { type: 'said', text: someString() },
      { type: 'tool', name: 'read_back', status: 'error', detail: someString() },
      { type: 'frame', jpeg: someString() },
      { type: 'ended', reason: someString() },
    ];

    messages.forEach((message) => {
      expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
    });
  });

  it.each(['{', JSON.stringify({ type: 'tool', name: 'x', status: 'maybe', detail: '' })])(
    'Can_reject_what_is_not_a_server_message_%#',
    (raw) => {
      expect(parseServerMessage(raw)).toBeUndefined();
    },
  );
});
