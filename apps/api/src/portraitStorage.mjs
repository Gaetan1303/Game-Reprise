import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

export const MAX_PORTRAIT_INPUT_BYTES = 750 * 1024;
export const MAX_PORTRAIT_OUTPUT_BYTES = 250 * 1024;
export const MAX_PORTRAIT_WIDTH = 384;
export const MAX_PORTRAIT_HEIGHT = 512;
export const PORTRAIT_WEBP_QUALITY = 82;

const MAX_SOURCE_DIMENSION = 8_192;
const MAX_SOURCE_PIXELS = 40_000_000;
const PORTRAIT_URL_PATTERN =
  /^\/uploads\/portraits\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/i;
const MIME_FORMATS = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpeg'],
  ['image/webp', 'webp'],
]);

function decodePortraitDataUrl(value) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (match === null) {
    throw new TypeError('Choose a PNG, JPEG or WebP portrait under 750 KB.');
  }
  const [, mime, encoded] = match;
  if (encoded.length > Math.ceil(MAX_PORTRAIT_INPUT_BYTES / 3) * 4) {
    throw new TypeError('Choose a valid portrait under 750 KB.');
  }
  const input = Buffer.from(encoded, 'base64');
  if (
    input.length === 0 ||
    input.length > MAX_PORTRAIT_INPUT_BYTES ||
    input.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')
  ) {
    throw new TypeError('Choose a valid portrait under 750 KB.');
  }
  const detectedFormat = detectFormat(input);
  if (detectedFormat === undefined || MIME_FORMATS.get(mime) !== detectedFormat) {
    throw new TypeError('The portrait content does not match its declared image format.');
  }
  return input;
}

function detectFormat(input) {
  if (
    input.length >= 8 &&
    input.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return 'png';
  }
  if (input.length >= 3 && input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff) {
    return 'jpeg';
  }
  if (
    input.length >= 12 &&
    input.toString('ascii', 0, 4) === 'RIFF' &&
    input.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return undefined;
}

async function normalizePortrait(input) {
  const source = sharp(input, {
    failOn: 'error',
    limitInputPixels: MAX_SOURCE_PIXELS,
    animated: false,
  });
  const metadata = await source.metadata();
  if (
    metadata.width === undefined ||
    metadata.height === undefined ||
    metadata.width < 1 ||
    metadata.height < 1 ||
    metadata.width > MAX_SOURCE_DIMENSION ||
    metadata.height > MAX_SOURCE_DIMENSION ||
    metadata.width * metadata.height > MAX_SOURCE_PIXELS ||
    (metadata.pages ?? 1) > 1
  ) {
    throw new TypeError('The portrait dimensions or animation are not supported.');
  }

  let width = MAX_PORTRAIT_WIDTH;
  let height = MAX_PORTRAIT_HEIGHT;
  let quality = PORTRAIT_WEBP_QUALITY;
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const output = await sharp(input, {
      failOn: 'error',
      limitInputPixels: MAX_SOURCE_PIXELS,
      animated: false,
    })
      .rotate()
      .resize({ width, height, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer();
    const outputMetadata = await sharp(output).metadata();
    if (
      outputMetadata.format !== 'webp' ||
      outputMetadata.width === undefined ||
      outputMetadata.height === undefined ||
      outputMetadata.width > MAX_PORTRAIT_WIDTH ||
      outputMetadata.height > MAX_PORTRAIT_HEIGHT
    ) {
      throw new Error('Portrait normalization produced invalid output dimensions.');
    }
    if (output.length <= MAX_PORTRAIT_OUTPUT_BYTES) {
      return { buffer: output, width: outputMetadata.width, height: outputMetadata.height };
    }
    if (quality > 50) {
      quality -= 8;
    } else {
      width = Math.max(96, Math.floor(width * 0.9));
      height = Math.max(128, Math.floor(height * 0.9));
      quality = 50;
    }
  }
  throw new TypeError('The portrait could not be reduced below the 250 KB output limit.');
}

export function createPortraitStorage(directory) {
  return {
    async store(dataUrl) {
      if (typeof dataUrl !== 'string') {
        throw new TypeError('Choose a PNG, JPEG or WebP portrait under 750 KB.');
      }
      const input = decodePortraitDataUrl(dataUrl);
      const normalized = await normalizePortrait(input);
      const id = randomUUID();
      const filename = `${id}.webp`;
      const temporaryPath = join(directory, `.${filename}.tmp`);
      const destinationPath = join(directory, filename);
      await mkdir(directory, { recursive: true });
      try {
        await writeFile(temporaryPath, normalized.buffer, { flag: 'wx' });
        await rename(temporaryPath, destinationPath);
      } finally {
        await rm(temporaryPath, { force: true });
      }
      return {
        url: `/uploads/portraits/${filename}`,
        path: destinationPath,
        width: normalized.width,
        height: normalized.height,
        size: normalized.buffer.length,
      };
    },

    async read(url) {
      const filename = PORTRAIT_URL_PATTERN.exec(url)?.[1];
      if (filename === undefined) {
        throw new TypeError('Invalid managed portrait URL.');
      }
      return readFile(join(directory, `${filename}.webp`));
    },

    async remove(url) {
      const filename = PORTRAIT_URL_PATTERN.exec(url)?.[1];
      if (filename === undefined) return false;
      await rm(join(directory, `${filename}.webp`), { force: true });
      return true;
    },
  };
}
