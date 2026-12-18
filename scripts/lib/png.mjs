// Minimal PNG decoder (Node built-ins only). It reads the avatar that feeds
// the hero mosaic, so it covers what image tools normally export: 8 or 16 bit
// samples, every color type, optional palette transparency, no interlacing.

import { inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Reverses the per-row PNG filters in place and returns the raw scanlines. */
function unfilter(raw, rowBytes, height, bytesPerPixel) {
  const out = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (rowBytes + 1)];
    const src = y * (rowBytes + 1) + 1;
    const dst = y * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= bytesPerPixel ? out[dst + x - bytesPerPixel] : 0;
      const up = y > 0 ? out[dst + x - rowBytes] : 0;
      const upLeft = y > 0 && x >= bytesPerPixel ? out[dst + x - rowBytes - bytesPerPixel] : 0;
      let value = raw[src + x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) value += paeth(left, up, upLeft);
      else if (filter !== 0) throw new Error(`unsupported PNG filter ${filter}`);
      out[dst + x] = value & 0xff;
    }
  }
  return out;
}

/**
 * Decodes a PNG buffer into `{ width, height, data }` where `data` is RGBA,
 * 8 bits per channel, row by row from the top left.
 */
export function decodePng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error('not a PNG file');
  }

  let header = null;
  let palette = null;
  let transparency = null;
  const chunks = [];
  for (let offset = 8; offset + 8 <= buffer.length; ) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === 'IHDR') {
      header = {
        width: body.readUInt32BE(0),
        height: body.readUInt32BE(4),
        bitDepth: body[8],
        colorType: body[9],
        interlace: body[12],
      };
    } else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') transparency = body;
    else if (type === 'IDAT') chunks.push(body);
    else if (type === 'IEND') break;
  }

  if (!header) throw new Error('PNG has no IHDR chunk');
  const { width, height, bitDepth, colorType, interlace } = header;
  const channels = CHANNELS[colorType];
  if (!channels) throw new Error(`unsupported PNG color type ${colorType}`);
  if (interlace !== 0) throw new Error('interlaced PNGs are not supported, export it without interlacing');
  if (colorType === 3 && !palette) throw new Error('indexed PNG has no palette');

  const bitsPerPixel = channels * bitDepth;
  const rowBytes = Math.ceil((width * bitsPerPixel) / 8);
  const pixels = unfilter(inflateSync(Buffer.concat(chunks)), rowBytes, height, Math.max(1, bitsPerPixel >> 3));

  // Reads sample `index` of row `y`, scaled to 0..255 (palette indexes stay raw).
  const maxValue = (1 << bitDepth) - 1;
  const sample = (y, index) => {
    const row = y * rowBytes;
    if (bitDepth === 8) return pixels[row + index];
    if (bitDepth === 16) return pixels[row + index * 2];
    const bit = index * bitDepth;
    const value = (pixels[row + (bit >> 3)] >> (8 - bitDepth - (bit & 7))) & maxValue;
    return colorType === 3 ? value : Math.round((value * 255) / maxValue);
  };

  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const first = x * channels;
      let r;
      let g;
      let b;
      let a = 255;
      if (colorType === 3) {
        const index = sample(y, first);
        r = palette[index * 3];
        g = palette[index * 3 + 1];
        b = palette[index * 3 + 2];
        if (transparency && index < transparency.length) a = transparency[index];
      } else if (colorType === 0 || colorType === 4) {
        r = g = b = sample(y, first);
        if (colorType === 4) a = sample(y, first + 1);
      } else {
        r = sample(y, first);
        g = sample(y, first + 1);
        b = sample(y, first + 2);
        if (colorType === 6) a = sample(y, first + 3);
      }
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = a;
    }
  }
  return { width, height, data };
}
