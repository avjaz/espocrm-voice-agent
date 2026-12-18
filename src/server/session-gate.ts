export type Release = () => void;

/** Lets one voice session run at a time: each one drives its own browser and spends API credit. */
export class SessionGate {
  private holder: symbol | undefined;

  get busy(): boolean {
    return this.holder !== undefined;
  }

  /** A release function for the new session, or undefined while another one is running. */
  tryEnter(): Release | undefined {
    if (this.holder !== undefined) return undefined;
    const ticket = Symbol('session');
    this.holder = ticket;
    return () => {
      if (this.holder === ticket) this.holder = undefined;
    };
  }
}
