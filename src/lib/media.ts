import type { ColorFamily } from './types';

export const MAX_BYTES = 50 * 1024 * 1024;
const MAX_EDGE = 2000;
const PREVIEW_WIDTH = 640;

export interface PreparedMedia {
  kind: 'image' | 'video';
  media: Blob;
  preview: Blob;
  width: number;
  height: number;
  colorHex: string;
  colorFamily: ColorFamily;
  previewUrl: string;
}

const EXTENSIONS: Record<string, string> = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};
export const extensionFor = (blob: Blob) => EXTENSIONS[blob.type] ?? 'bin';

export async function prepareMedia(file: File): Promise<PreparedMedia> {
  if (file.type.startsWith('image/')) return prepareImage(file);
  if (file.type in EXTENSIONS) return prepareVideo(file);
  throw new Error('Choose a JPG, PNG, WebP or GIF image, or an MP4, WebM or MOV video.');
}

async function prepareImage(file: File): Promise<PreparedMedia> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This browser can’t open that image. Export it as JPG or PNG and try again.');
  }
  try {
    const { width, height } = bitmap;
    // Re-encoding shrinks large photos and drops location data. GIFs stay as they are so they keep moving.
    const media = file.type === 'image/gif' ? file : await draw(bitmap, width, height, MAX_EDGE / Math.max(width, height), 0.86);
    if (media.size > MAX_BYTES) throw new Error('That file is over 50 MB. Choose a smaller one.');
    return await finish('image', media, bitmap, width, height);
  } finally {
    bitmap.close();
  }
}

async function prepareVideo(file: File): Promise<PreparedMedia> {
  if (file.size > MAX_BYTES) throw new Error('That video is over 50 MB. Trim or compress it and try again.');
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await waitFor(video, 'loadeddata', () => { video.src = url; });
    if (!video.videoWidth) throw new Error('no picture');
    await waitFor(video, 'seeked', () => {
      video.currentTime = Number.isFinite(video.duration) ? Math.min(1, video.duration / 4) : 0.1;
    });
    return await finish('video', file, video, video.videoWidth, video.videoHeight);
  } catch {
    throw new Error('This browser can’t play that video. Export it as an MP4 (H.264) and try again.');
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

function waitFor(video: HTMLVideoElement, event: string, start: () => void) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(reject), 20000);
    const ok = () => done(resolve);
    const bad = () => done(reject);
    const done = (settle: () => void) => {
      clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener('error', bad);
      settle();
    };
    video.addEventListener(event, ok);
    video.addEventListener('error', bad);
    start();
  });
}

async function finish(kind: 'image' | 'video', media: Blob, source: CanvasImageSource, width: number, height: number) {
  const preview = await draw(source, width, height, PREVIEW_WIDTH / width, 0.8);
  const color = readColor(source);
  return { kind, media, preview, width, height, ...color, previewUrl: URL.createObjectURL(preview) };
}

async function draw(source: CanvasImageSource, width: number, height: number, scale: number, quality: number) {
  const ratio = Math.min(1, scale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  const webp = await toBlob(canvas, 'image/webp', quality);
  // Browsers without WebP encoding hand back a PNG, which is far too heavy for photos.
  if (webp.type === 'image/webp') return webp;
  const flat = document.createElement('canvas');
  flat.width = canvas.width;
  flat.height = canvas.height;
  const context = flat.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, flat.width, flat.height);
  context.drawImage(canvas, 0, 0);
  return toBlob(flat, 'image/jpeg', quality);
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be processed.'))), type, quality));
}

export async function prepareAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This browser can’t open that image. Try a JPG or PNG.');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const square = document.createElement('canvas');
  square.width = square.height = 320;
  square.getContext('2d')!.drawImage(
    bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 320, 320);
  bitmap.close();
  return draw(square, 320, 320, 1, 0.86);
}

// ------------------------------------------------------------- colour

export function familyOf(r: number, g: number, b: number): ColorFamily {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const light = (max + min) / 2;
  const chroma = max - min;
  if (light < 0.13) return 'black';
  if (chroma < 0.1) return light > 0.86 ? 'white' : light < 0.2 ? 'black' : 'grey';
  const [R, G, B] = [r / 255, g / 255, b / 255];
  let hue = max === R ? ((G - B) / chroma) % 6 : max === G ? (B - R) / chroma + 2 : (R - G) / chroma + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue < 14 || hue >= 345) return light > 0.68 ? 'pink' : 'red';
  if (hue < 45) return light < 0.42 || chroma < 0.35 ? 'brown' : 'orange';
  if (hue < 68) return light < 0.3 ? 'brown' : 'yellow';
  if (hue < 160) return 'green';
  if (hue < 195) return 'teal';
  if (hue < 255) return 'blue';
  if (hue < 295) return 'purple';
  return 'pink';
}

// Finds the colour people would name first: vivid pixels count for more than dull ones.
function readColor(source: CanvasImageSource): { colorHex: string; colorFamily: ColorFamily } {
  const size = 40;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size, size);
  context.drawImage(source, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  const totals = new Map<ColorFamily, { weight: number; r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const family = familyOf(r, g, b);
    const entry = totals.get(family) ?? { weight: 0, r: 0, g: 0, b: 0, n: 0 };
    entry.weight += 0.35 + (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    entry.r += r; entry.g += g; entry.b += b; entry.n += 1;
    totals.set(family, entry);
  }
  const [family, top] = [...totals].sort((a, b) => b[1].weight - a[1].weight)[0];
  const hex = [top.r, top.g, top.b].map((sum) => Math.round(sum / top.n).toString(16).padStart(2, '0')).join('');
  return { colorHex: `#${hex}`, colorFamily: family };
}
