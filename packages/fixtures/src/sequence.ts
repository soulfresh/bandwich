/**
 * One counter for every factory in the process, so values that must be
 * unique (emails) never repeat even when several factories build users.
 * Fishery's own `sequence` is per factory.
 */
let next = 1;

export function nextSequence(): number {
  return next++;
}

export function rewindSequence(): void {
  next = 1;
}
