import { describe, expect, it } from 'vitest';

import { joinTranscript, sessionUrl } from '../../../src/web/speech-text.js';
import { someString } from '../../support/data.js';

describe('speech-text', () => {
  it('Can_join_what_was_heard_during_one_press', () => {
    const first = someString();
    const second = someString();

    expect(
      joinTranscript([{ transcript: ` ${first} ` }, { transcript: '  ' }, { transcript: second }]),
    ).toBe(`${first} ${second}`);
  });

  it('Can_return_nothing_when_nothing_was_heard', () => {
    expect(joinTranscript([])).toBe('');
  });

  it.each([
    [
      { protocol: 'https:', host: 'demo.example', search: '?k=a%20b' },
      'wss://demo.example/session?k=a%20b',
    ],
    [{ protocol: 'http:', host: 'localhost:8080', search: '' }, 'ws://localhost:8080/session?k='],
  ])('Can_build_the_session_url_%#', (location, url) => {
    expect(sessionUrl(location)).toBe(url);
  });
});
