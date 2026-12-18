import { faker } from '@faker-js/faker';
import { DURATION_MINUTES, type DurationMinutes } from '../../src/espo/duration.js';

export const someString = (): string => faker.string.alphanumeric({ length: { min: 5, max: 12 } });

export const somePositiveInteger = (max = 1000): number => faker.number.int({ min: 1, max });

/** EspoCRM record ids are 17 lowercase hex characters. */
export const someId = (): string =>
  faker.string.hexadecimal({ length: 17, casing: 'lower', prefix: '' });

export const somePersonName = (): string =>
  `${faker.person.firstName()} ${faker.person.lastName()}`;

export const someCompanyName = (): string => `${faker.company.name()} ${someString()}`;

/** A whole-minute UTC instant within the next year. */
export const someFutureInstant = (): Date => {
  const instant = faker.date.soon({ days: 365 });
  instant.setUTCSeconds(0, 0);
  return instant;
};

export const someKey = (): string => faker.helpers.arrayElement(['Enter', 'Tab', 'Escape']);

export const someDuration = (): DurationMinutes => faker.helpers.arrayElement(DURATION_MINUTES);
