// Runs before each test file, once Jest's hooks and `expect` exist. Keep only
// imports here, one per concern. Their `beforeEach` hooks run in this order, and
// their `afterEach` hooks in reverse. Environment variables go in jest.setup.js,
// which runs earlier.
import '@/testing/setup-api';
