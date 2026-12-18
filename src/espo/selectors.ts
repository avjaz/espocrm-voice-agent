/** Every EspoCRM selector and route the agent relies on, mapped against the public demo. */
export const ROUTES = {
  home: '',
  accountList: '#Account',
} as const;

/** A fresh browser gets the demo's login screen, with the demo user preselected. */
export const LOGIN = {
  button: '#btn-login',
  appShell: '#navbar .navbar',
} as const;

export const ACCOUNT_LIST = {
  searchInput: 'input[data-name="textFilter"]',
} as const;

export const ACCOUNT_PAGE = {
  scheduleCallButton:
    '.panel[data-name="activities"] button[data-action="createActivity"][data-link="calls"]',
} as const;

const MODAL = '.modal';

export const CALL_FORM = {
  modal: MODAL,
  nameInput: `${MODAL} input[data-name="name"]`,
  dateStartInput: `${MODAL} input[data-name="dateStart"]`,
  timeStartInput: `${MODAL} input[data-name="dateStart-time"]`,
  dateEndInput: `${MODAL} input[data-name="dateEnd"]`,
  timeEndInput: `${MODAL} input[data-name="dateEnd-time"]`,
  durationSelect: `${MODAL} select[data-name="duration"]`,
  durationControl: `${MODAL} .field[data-name="duration"] .selectize-input`,
  contactsInput: `${MODAL} .field[data-name="contacts"] input.main-element`,
  contactChips: `${MODAL} .field[data-name="contacts"] .link-container .list-group-item`,
  suggestions: '.autocomplete-suggestions',
  saveButton: `${MODAL} button[data-name="save"]`,
  cancelButton: `${MODAL} button[data-name="cancel"]`,
} as const;

export const CALENDAR = {
  timedEvent: '.fc-timegrid-event',
} as const;

export const API = {
  accountList: '/api/v1/Account',
  call: '/api/v1/Call',
  activities: '/api/v1/Activities',
} as const;

export function accountRowLink(accountId: string): string {
  return `tr[data-id="${accountId}"] td[data-name="name"] a`;
}

export function accountContactsApi(accountId: string): string {
  return `/api/v1/Account/${accountId}/contacts`;
}

/** `isoDay` is `YYYY-MM-DD`. */
export function calendarWeekRoute(isoDay: string): string {
  return `#Calendar/show/mode=agendaWeek&date=${isoDay}`;
}

export function durationOption(seconds: number): string {
  return `${MODAL} .field[data-name="duration"] .selectize-dropdown .option[data-value="${String(seconds)}"]`;
}

export function contactChip(contactId: string): string {
  return `${CALL_FORM.contactChips}.link-${contactId}`;
}

export function removeContactButton(contactId: string): string {
  return `${contactChip(contactId)} [data-action="clearLink"]`;
}
