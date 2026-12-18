// Turns an avatar into a grid of tile brightness ranks for the hero mosaic.
//
// The result is `{ size, rank }` where `rank[y * size + x]` is 0 for an empty
// tile and 1 (darkest) to 4 (brightest) for a tile that belongs to the
// subject. The hero maps ranks onto the contribution ramp per color mode.

const luminance = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * Looks at a thin frame around the image to work out what the background is:
 * transparent, one flat color, or a busy photo with no clear background.
 */
function readBackground({ width, height, data }) {
  const ring = Math.max(2, Math.round(Math.min(width, height) * 0.04));
  let count = 0;
  let alphaSum = 0;
  const sum = [0, 0, 0];
  const squares = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const inRowBand = y < ring || y >= height - ring;
    for (let x = 0; x < width; x++) {
      if (!inRowBand && x >= ring && x < width - ring) continue;
      const o = (y * width + x) * 4;
      count++;
      alphaSum += data[o + 3] / 255;
      for (let c = 0; c < 3; c++) {
        const value = data[o + c] / 255;
        sum[c] += value;
        squares[c] += value * value;
      }
    }
  }
  const mean = sum.map((value) => value / count);
  const deviation = Math.sqrt(
    squares.reduce((total, value, c) => total + (value / count - mean[c] * mean[c]), 0) / 3,
  );
  if (alphaSum / count < 0.1) return { kind: 'transparent' };
  if (deviation < 0.08) return { kind: 'flat', color: mean };
  return { kind: 'photo' };
}

/** Value at quantile `q` (0..1) of an unsorted list. */
function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

/**
 * Builds the mosaic from a decoded image. A flat or transparent background is
 * removed and the subject is cropped to fill the grid; a photo with no clear
 * background is kept whole and masked to a circle, the way GitHub shows avatars.
 */
export function mosaicFromImage(image, size) {
  const { width, height, data } = image;
  const background = readBackground(image);

  const isSubject = (o) => {
    if (data[o + 3] < 128) return false;
    if (background.kind !== 'flat') return true;
    const [r, g, b] = background.color;
    return (
      Math.max(
        Math.abs(data[o] / 255 - r),
        Math.abs(data[o + 1] / 255 - g),
        Math.abs(data[o + 2] / 255 - b),
      ) > 0.07
    );
  };

  // Crop to the subject's bounding box (as a padded square) when there is a
  // background to remove. Rows and columns with only stray pixels are ignored.
  let crop = { x: 0, y: 0, side: Math.max(width, height) };
  if (background.kind !== 'photo') {
    const columns = new Uint32Array(width);
    const rows = new Uint32Array(height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (isSubject((y * width + x) * 4)) {
          columns[x]++;
          rows[y]++;
        }
      }
    }
    const span = (counts, minimum) => {
      let start = 0;
      let end = counts.length - 1;
      while (start < end && counts[start] < minimum) start++;
      while (end > start && counts[end] < minimum) end--;
      return [start, end];
    };
    const [left, right] = span(columns, Math.max(1, height * 0.005));
    const [top, bottom] = span(rows, Math.max(1, width * 0.005));
    const side = Math.max(right - left + 1, bottom - top + 1) * 1.04;
    if (side < Math.max(width, height) * 0.92) {
      crop = { x: (left + right + 1) / 2 - side / 2, y: (top + bottom + 1) / 2 - side / 2, side };
    }
  }

  const tile = crop.side / size;
  const coverage = new Float32Array(size * size);
  const brightness = new Float32Array(size * size);
  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      const x0 = Math.floor(crop.x + tx * tile);
      const y0 = Math.floor(crop.y + ty * tile);
      const x1 = Math.max(x0 + 1, Math.floor(crop.x + (tx + 1) * tile));
      const y1 = Math.max(y0 + 1, Math.floor(crop.y + (ty + 1) * tile));
      let subject = 0;
      let lit = 0;
      for (let y = y0; y < y1; y++) {
        if (y < 0 || y >= height) continue;
        for (let x = x0; x < x1; x++) {
          if (x < 0 || x >= width) continue;
          const o = (y * width + x) * 4;
          if (!isSubject(o)) continue;
          subject++;
          lit += luminance(data[o], data[o + 1], data[o + 2]);
        }
      }
      const index = ty * size + tx;
      coverage[index] = subject / ((x1 - x0) * (y1 - y0));
      brightness[index] = subject ? lit / subject : 0;
    }
  }

  // A photo keeps every tile inside the avatar circle; otherwise a tile needs
  // to be mostly covered by the subject.
  const center = (size - 1) / 2;
  const inside = (index) => {
    if (background.kind !== 'photo') return coverage[index] >= 0.4;
    const dx = (index % size) - center;
    const dy = Math.floor(index / size) - center;
    return Math.hypot(dx, dy) <= size / 2;
  };

  const kept = [];
  for (let index = 0; index < size * size; index++) if (inside(index)) kept.push(index);
  if (kept.length === 0) throw new Error('the avatar has no visible subject');

  // Quantile cuts spread the four ranks evenly, whatever the photo's exposure.
  const values = kept.map((index) => brightness[index]);
  const cuts = [quantile(values, 0.25), quantile(values, 0.5), quantile(values, 0.75)];
  const rank = new Uint8Array(size * size);
  for (const index of kept) {
    let level = 1 + cuts.filter((cut) => brightness[index] > cut).length;
    // Tiles on the subject's edge are only partly covered: soften them a step.
    if (background.kind !== 'photo' && coverage[index] < 0.7) level = Math.max(1, level - 1);
    rank[index] = level;
  }
  return { size, rank };
}

// Fallback portrait used when there is no avatar: a geometric developer bust
// (hair, glasses, hoodie) drawn on a 17 x 17 grid of brightness ranks.
const BUST = [
  '.................',
  '......22222......',
  '....222222222....',
  '...22222222222...',
  '...22444444422...',
  '...24444444442...',
  '...41114411144...',
  '...41314413144...',
  '...44444444444...',
  '....444444444....',
  '....444222444....',
  '.....4444444.....',
  '.......444.......',
  '....333333333....',
  '..3333323233333..',
  '.333333323333333.',
  '.333333333333333.',
];

/** Scales the built-in bust to the requested grid size (nearest neighbor). */
export function fallbackMosaic(size) {
  const rank = new Uint8Array(size * size);
  const source = BUST.length;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const char = BUST[Math.floor((y * source) / size)][Math.floor((x * source) / size)];
      rank[y * size + x] = char === '.' ? 0 : Number(char);
    }
  }
  return { size, rank };
}
