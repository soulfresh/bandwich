import type { DecodedIdToken } from 'firebase-admin/auth';
import type { OmitIndexSignature } from './helpers.js';

/** A verified Firebase ID token, limited to the fields we know about. */
export type AuthToken = OmitIndexSignature<DecodedIdToken> & {
  /** Set for Google sign-in, but not declared by the SDK. */
  name?: string;
};
