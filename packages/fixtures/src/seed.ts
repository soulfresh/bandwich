import { faker } from '@faker-js/faker';
import { rewindSequence } from './sequence.js';

/** The "now" that seeded dates are relative to, unless one is passed. */
export const DEFAULT_REF_DATE = new Date('2026-01-01T00:00:00Z');

/**
 * Make every following build repeatable: seeds Faker, pins the date that
 * relative dates ("in the past two years") are computed from, and restarts
 * the shared sequence. Call it at the start of a test or seed run that needs
 * the same data every time. Without it, Faker picks a random seed per process
 * and dates move with the clock.
 */
export function seedFixtures(seed: number, refDate: Date = DEFAULT_REF_DATE): void {
  faker.seed(seed);
  faker.setDefaultRefDate(refDate);
  rewindSequence();
}
