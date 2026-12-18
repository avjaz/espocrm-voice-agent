/** The CRM page did not look or behave the way the agent expected. */
export class CrmPageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CrmPageError';
  }
}

/** An EspoCRM API response did not have the expected shape. */
export class CrmResponseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CrmResponseError';
  }
}

/** Nothing matched what the user asked for. */
export class NoMatchError extends Error {
  constructor(
    message: string,
    readonly query: string,
  ) {
    super(message);
    this.name = 'NoMatchError';
  }
}

/** More than one record matched; the agent should ask the user which one. */
export class AmbiguousMatchError extends Error {
  constructor(
    message: string,
    readonly query: string,
    readonly candidates: readonly string[],
  ) {
    super(message);
    this.name = 'AmbiguousMatchError';
  }
}

/** The saved record does not match what the agent filled in. */
export class CallVerificationError extends Error {
  constructor(
    message: string,
    readonly discrepancies: readonly string[],
  ) {
    super(message);
    this.name = 'CallVerificationError';
  }
}

/** A tool can't run right now; the message tells the agent why and what to do instead. */
export class ToolRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolRefusal';
  }
}
