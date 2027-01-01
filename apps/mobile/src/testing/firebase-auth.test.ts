import { getAuth, signInWithPopup, signOut, GoogleAuthProvider } from 'firebase/auth';
import { firebaseAuth } from './firebase-auth';

const uid = () => getAuth().currentUser?.uid;

test('someone is signed in by default', () => {
  expect(uid()).toEqual(expect.any(String));
});

test('signing out leaves nobody signed in', async () => {
  await signOut(getAuth());
  expect(uid()).toBeUndefined();
});

test('the last test does not affect this one', () => {
  expect(uid()).toEqual(expect.any(String));
});

test('the popup signs a user in with the chosen provider', async () => {
  firebaseAuth.signedOut();
  await signInWithPopup(getAuth(), new GoogleAuthProvider());
  const { claims, signInProvider } = await getAuth().currentUser!.getIdTokenResult();
  expect(signInProvider).toBe('google.com');
  expect(claims.sub).toBe(uid());
});
