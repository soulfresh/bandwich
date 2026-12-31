/** `String()` throws for some values, such as an object with no prototype. */
export function safeString(value: unknown): string {
  try {
    return String(value);
  } catch {
    return '[Unprintable]';
  }
}
