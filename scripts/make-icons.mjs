// Generates the app icons (linen ground, raspberry serif monogram).
import sharp from 'sharp';
const svg = (size, pad = 0) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#F1E8DD"/>
  <g transform="translate(256 256) scale(${1 - pad}) translate(-256 -256)">
    <circle cx="256" cy="256" r="178" fill="none" stroke="#E9B796" stroke-width="6"/>
    <text x="256" y="318" text-anchor="middle" font-family="Fraunces" font-style="italic" font-weight="400" font-size="230" fill="#AD1F55">lb</text>
    <circle cx="372" cy="150" r="16" fill="#EC8A52"/>
  </g></svg>`;
const out = 'public/icons/';
await sharp(Buffer.from(svg(512))).png().toFile(out + 'icon-512.png');
await sharp(Buffer.from(svg(512))).resize(192).png().toFile(out + 'icon-192.png');
await sharp(Buffer.from(svg(512))).resize(180).png().toFile(out + 'apple-touch-icon.png');
await sharp(Buffer.from(svg(512, 0.2))).png().toFile(out + 'icon-maskable-512.png');
console.log('icons written');
