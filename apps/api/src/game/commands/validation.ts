export function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string') {
    throw new TypeError(message);
  }
  return value;
}

export function requireStrings(payload: Readonly<Record<string, unknown>>, keys: readonly string[], message: string): string[] {
  return keys.map((key) => requireString(payload[key], message));
}
