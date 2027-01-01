// Runs before each test file, once Jest's hooks and `expect` exist. Keep only
// imports here, one per concern. Their `beforeEach` hooks run in this order, and
// their `afterEach` hooks in reverse. Environment variables go in jest.setup.js,
// which runs earlier.
// First, because it seeds the fixtures that the others use.
import '@/testing/setup-api';
import '@/testing/setup-firebase-auth';
