export function isCustomPortraitDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 1_000_100 &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

export function isManagedPortraitUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\/uploads\/portraits\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i
      .test(value)
  );
}

export function validateManagedPortraitUrl(value: unknown): string | null {
  if (value === null) return null;
  if (isManagedPortraitUrl(value)) return value;
  throw new TypeError('Choose a normalized custom portrait.');
}
