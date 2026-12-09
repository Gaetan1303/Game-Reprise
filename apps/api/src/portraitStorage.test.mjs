import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Buffer } from 'node:buffer';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  createPortraitStorage,
  MAX_PORTRAIT_HEIGHT,
  MAX_PORTRAIT_INPUT_BYTES,
  MAX_PORTRAIT_OUTPUT_BYTES,
  MAX_PORTRAIT_WIDTH,
} from './portraitStorage.mjs';

let directory;
let storage;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'game-reprise-portrait-'));
  storage = createPortraitStorage(directory);
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

async function imageDataUrl(format, options = {}) {
  const image = sharp({
    create: {
      width: options.width ?? 800,
      height: options.height ?? 1000,
      channels: 3,
      background: '#8a4caa',
    },
  });
  const buffer = format === 'jpeg'
    ? await image.jpeg().toBuffer()
    : format === 'webp'
      ? await image.webp().toBuffer()
      : await image.png().toBuffer();
  return `data:image/${format};base64,${buffer.toString('base64')}`;
}

describe('portrait storage', () => {
  it.each(['png', 'jpeg', 'webp'])('normalizes valid %s input to bounded WebP', async (format) => {
    const stored = await storage.store(await imageDataUrl(format));
    const output = await storage.read(stored.url);
    const metadata = await sharp(output).metadata();

    expect(stored.url).toMatch(/^\/uploads\/portraits\/[0-9a-f-]{36}\.webp$/i);
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBeLessThanOrEqual(MAX_PORTRAIT_WIDTH);
    expect(metadata.height).toBeLessThanOrEqual(MAX_PORTRAIT_HEIGHT);
    expect(stored.size).toBeLessThanOrEqual(MAX_PORTRAIT_OUTPUT_BYTES);
    expect(output.subarray(8, 12).toString('ascii')).toBe('WEBP');
  });

  it('rejects spoofed MIME, truncated and non-image content without leaving temporary files', async () => {
    const png = Buffer.from(await imageDataUrl('png').then((value) => value.split(',')[1]), 'base64');
    await expect(storage.store(`data:image/jpeg;base64,${png.toString('base64')}`))
      .rejects.toThrow('does not match');
    await expect(storage.store(`data:image/png;base64,${png.subarray(0, 18).toString('base64')}`))
      .rejects.toThrow();
    await expect(storage.store('data:image/png;base64,SGVsbG8=')).rejects.toThrow();
    await expect(readdir(directory)).resolves.toEqual([]);
  });

  it('checks encoded upload size and source dimensions before normalizing', async () => {
    const oversized = Buffer.alloc(MAX_PORTRAIT_INPUT_BYTES + 1).toString('base64');
    await expect(storage.store(`data:image/png;base64,${oversized}`))
      .rejects.toThrow('under 750 KB');

    const wideImage = await imageDataUrl('png', { width: 9_000, height: 1 });
    await expect(storage.store(wideImage)).rejects.toThrow('dimensions');
    await expect(readdir(directory)).resolves.toEqual([]);
  });

  it('applies EXIF orientation and stores only the normalized file', async () => {
    const orientedImage = await sharp({
      create: {
        width: 32,
        height: 48,
        channels: 3,
        background: '#b04c33',
      },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const stored = await storage.store(`data:image/jpeg;base64,${orientedImage.toString('base64')}`);
    const metadata = await sharp(await storage.read(stored.url)).metadata();

    expect(metadata.width).toBe(48);
    expect(metadata.height).toBe(32);
    expect(await readdir(directory)).toEqual([stored.url.split('/').at(-1)]);
  });

  it('removes a normalized portrait after the save reference is replaced', async () => {
    const stored = await storage.store(await imageDataUrl('webp'));
    expect(await storage.remove(stored.url)).toBe(true);
    expect(await readdir(directory)).toEqual([]);
  });
});
