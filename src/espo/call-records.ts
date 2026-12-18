import type { PageDriver } from '../browser/page-driver.js';
import { toSavedCall } from '../mapping/espo-mappers.js';
import type { CallReader } from './ports.js';
import type { SavedCall } from './types.js';

/** Reads calls through EspoCRM's own API client in the page, using the logged-in session. */
export class CallRecords implements CallReader {
  constructor(private readonly driver: PageDriver) {}

  async get(callId: string): Promise<SavedCall> {
    const path = JSON.stringify(`Call/${callId}`);
    return toSavedCall(await this.driver.evaluate(`Espo.Ajax.getRequest(${path})`));
  }
}
