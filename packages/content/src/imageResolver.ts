export interface ResolvedMedia {
  kind: 'image' | 'webm';
  url: string;
  poster?: string;
}

export function resolveMedia(source: string, poster?: string): ResolvedMedia {
  const extension = source.match(/\.([a-z0-9]+)(?:[?#].*)?$/i)?.[1]?.toLowerCase();
  if (extension === 'webm') {
    return {
      kind: 'webm',
      url: source,
      ...(poster === undefined ? {} : { poster: resolveImage(poster) }),
    };
  }
  if (extension === 'webp' || extension === 'png' || extension === 'jpg' || extension === 'jpeg') {
    return { kind: 'image', url: resolveImage(source) };
  }
  throw new TypeError(`Unsupported room media format: ${source}`);
}

export function resolveImage(source: string): string {
  if (source.startsWith('/images/classes/') && /\.png(?:[?#]|$)/i.test(source)) return source;
  if (/\.(?:png|jpe?g)(?=([?#]|$))/i.test(source)) {
    return source.replace(/\.(?:png|jpe?g)(?=([?#]|$))/i, '.webp');
  }
  if (/\.webp(?=([?#]|$))/i.test(source)) {
    return source;
  }
  throw new TypeError(`Unsupported image format: ${source}`);
}
