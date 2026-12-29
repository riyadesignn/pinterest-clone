// Draws the Tessel mark (four glazed tiles) and exports every icon size the app needs.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const mark = `
  <rect x="0" y="0" width="48" height="48" fill="#ffffff"/><path d="M0 48A48 48 0 0 1 48 0V48Z" fill="#2540d8"/>
  <rect x="52" y="0" width="48" height="48" fill="#ffc42e"/><circle cx="76" cy="24" r="13" fill="#14204a"/>
  <rect x="0" y="52" width="48" height="48" fill="#8fb4ff"/><path d="M0 52H48L0 100Z" fill="#14204a"/>
  <rect x="52" y="52" width="48" height="48" fill="#ffffff"/><path d="M100 52A48 48 0 0 1 52 100V52Z" fill="#2540d8"/>`;
const icon = (pad, bg, r = 0) => {
  const size = 100 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${r}" fill="${bg}"/><g transform="translate(${pad} ${pad})">${mark}</g></svg>`;
};
await mkdir('public/icons', { recursive: true });
await writeFile('public/favicon.svg', icon(8, '#14204a', 10));
const png = (svg, size, name) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(`public/icons/${name}.png`);
await Promise.all([
  png(icon(14, '#14204a', 18), 192, 'icon-192'),
  png(icon(14, '#14204a', 18), 512, 'icon-512'),
  png(icon(34, '#14204a'), 512, 'maskable-512'),
  png(icon(18, '#14204a'), 180, 'apple-touch-icon'),
]);
