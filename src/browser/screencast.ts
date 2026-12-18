import type { CDPSession } from 'playwright';

import { logger } from '../common/logger.js';

const log = logger.child({ module: 'screencast' });

/** Called with each frame as base64 JPEG. */
export type FrameListener = (jpegBase64: string) => void;

export const SCREENCAST_OPTIONS = {
  format: 'jpeg',
  quality: 60,
  maxWidth: 1280,
  maxHeight: 800,
  everyNthFrame: 1,
} as const;

/** Streams the page through Chrome DevTools: each frame is passed on, then acknowledged. */
export class Screencast {
  constructor(private readonly cdp: CDPSession) {}

  async start(onFrame: FrameListener): Promise<void> {
    this.cdp.on('Page.screencastFrame', (frame) => {
      onFrame(frame.data);
      this.cdp
        .send('Page.screencastFrameAck', { sessionId: frame.sessionId })
        .catch((e: unknown) => {
          log.debug({ err: e }, 'Frame ack failed; the page is probably closing');
        });
    });
    await this.cdp.send('Page.startScreencast', SCREENCAST_OPTIONS);
  }

  async stop(): Promise<void> {
    await this.cdp.send('Page.stopScreencast');
  }
}
