import { Platform } from 'react-native';
import { firebaseAuth } from './firebase-auth';

beforeEach(() => {
  // Sign-in only works on the web for now, and tests run as iOS. Without this,
  // the app never asks Firebase who is signed in.
  jest.replaceProperty(Platform, 'OS', 'web');
  firebaseAuth.signedIn();
});
