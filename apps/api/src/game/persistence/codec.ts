import { isRecord } from '../state/validation.js';

export function encodeSaveValue(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') {
    return { __gameRepriseType: 'bigint', value: value.toString() };
  }
  if (value instanceof Map) {
    return { __gameRepriseType: 'map', value: [...value.entries()] };
  }
  if (value instanceof Set) {
    return { __gameRepriseType: 'set', value: [...value.values()] };
  }
  return value;
}

export function decodeSaveValue(_key: string, value: unknown): unknown {
  if (!isRecord(value) || typeof value.__gameRepriseType !== 'string') {
    return value;
  }
  if (value.__gameRepriseType === 'bigint' && typeof value.value === 'string') {
    return BigInt(value.value);
  }
  if (value.__gameRepriseType === 'map' && Array.isArray(value.value)) {
    return new Map<unknown, unknown>(value.value as Array<[unknown, unknown]>);
  }
  if (value.__gameRepriseType === 'set' && Array.isArray(value.value)) {
    return new Set<unknown>(value.value as unknown[]);
  }
  throw new TypeError('Save data contains an invalid encoded value.');
}
