import type { CDPSession } from 'playwright';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import { SCREENCAST_OPTIONS, Screencast } from '../../../src/browser/screencast.js';
import { somePositiveInteger, someString } from '../../support/data.js';

interface Frame {
  readonly data: string;
  readonly sessionId: number;
}

function isFrameListener(value: unknown): value is (frame: Frame) => void {
  return typeof value === 'function';
}

describe('Screencast', () => {
  let cdp: MockProxy<CDPSession>;
  let emitFrame: (frame: Frame) => void;

  beforeEach(() => {
    cdp = mock<CDPSession>();
    emitFrame = () => undefined;
    cdp.on.mockImplementation((...args: unknown[]) => {
      const listener = args[1];
      if (isFrameListener(listener)) emitFrame = listener;
      return cdp;
    });
    cdp.send.mockResolvedValue({});
  });

  it('Can_start_the_screencast_and_pass_on_and_acknowledge_each_frame', async () => {
    const onFrame = vi.fn<(jpeg: string) => void>();
    const frame = { data: someString(), sessionId: somePositiveInteger() };

    // When
    await new Screencast(cdp).start(onFrame);
    emitFrame(frame);

    // Then
    expect(cdp.on).toHaveBeenCalledExactlyOnceWith('Page.screencastFrame', expect.any(Function));
    expect(cdp.send).toHaveBeenNthCalledWith(1, 'Page.startScreencast', SCREENCAST_OPTIONS);
    expect(onFrame).toHaveBeenCalledExactlyOnceWith(frame.data);
    expect(cdp.send).toHaveBeenNthCalledWith(2, 'Page.screencastFrameAck', {
      sessionId: frame.sessionId,
    });
  });

  it('Can_ignore_a_failed_frame_acknowledgement', async () => {
    const onFrame = vi.fn<(jpeg: string) => void>();
    await new Screencast(cdp).start(onFrame);
    cdp.send.mockRejectedValue(new Error(someString()));

    // When
    emitFrame({ data: someString(), sessionId: somePositiveInteger() });
    await new Promise((resolve) => setImmediate(resolve));

    // Then
    expect(onFrame).toHaveBeenCalledOnce();
  });

  it('Can_stop_the_screencast', async () => {
    // When
    await new Screencast(cdp).stop();

    // Then
    expect(cdp.send).toHaveBeenCalledExactlyOnceWith('Page.stopScreencast');
  });
});
