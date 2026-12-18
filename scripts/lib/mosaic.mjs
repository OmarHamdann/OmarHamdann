// Turns an avatar into a grid of tile ranks for the hero mosaic.
//
// The result is `{ size, rank, scale }`. `rank[y * size + x]` is 0 for an
// empty tile and 1 (weakest) to 4 (strongest) for a tile of the figure.
// `scale` says what the ranks measure:
//
//   'contrast'    how far a tile stands out from the avatar's flat background.
//                 Strong tiles get the most ink in both color modes, so
//                 artwork that glows on black stays a drawing of its light.
//   'brightness'  how bright a tile is, for photos and cut-outs, which have no
//                 background to compare with. The hero flips these in light
//                 mode so the picture stays a positive.

const SRGB_TO_LINEAR = Float64Array.from({ length: 256 }, (_, value) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/**
 * Perceived lightness of an sRGB color (OKLab L, 0 to 1). Plain luma calls a
 * saturated blue or purple almost black and would lose the artwork drawn in it.
 * The result is rounded to 12 bits: the last digits of cbrt and pow can differ
 * between Node versions, and they must not move a tile across a rank cut.
 */
function lightness(r, g, b) {
  const lr = SRGB_TO_LINEAR[r];
  const lg = SRGB_TO_LINEAR[g];
  const lb = SRGB_TO_LINEAR[b];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return Math.round((0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s) * 4095) / 4095;
}

// Shares of the figure given to ranks 1 to 4, as quantile cuts. They lean
// toward the strong ranks so the figure holds together on a light canvas,
// where the weakest level is close to an empty tile.
const RANK_CUTS = [0.18, 0.42, 0.7];

// How hard each tile is pushed away from the average of its neighbours. This
// local contrast is what keeps an eye or a wood grain readable at tile size.
const SHARPEN = 0.8;

// Weights of that neighbourhood: a 5 x 5 bell around the tile, rounded for the
// same reason as the lightness.
const BELL = Array.from({ length: 25 }, (_, k) => {
  const dx = (k % 5) - 2;
  const dy = Math.floor(k / 5) - 2;
  return Math.round(Math.exp(-(dx * dx + dy * dy) / 3) * 1e4) / 1e4;
});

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

/** Grows (or shrinks) a pixel mask by `steps` pixels in the four main directions. */
function resize(mask, width, height, steps, grow) {
  let current = mask;
  for (let step = 0; step < steps; step++) {
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        // Beyond the frame counts as empty when growing and as filled when shrinking.
        const left = x > 0 ? current[i - 1] : !grow;
        const right = x < width - 1 ? current[i + 1] : !grow;
        const up = y > 0 ? current[i - width] : !grow;
        const down = y < height - 1 ? current[i + width] : !grow;
        next[i] = grow
          ? current[i] || left || right || up || down
          : current[i] && left && right && up && down;
      }
    }
    current = next;
  }
  return current;
}

/**
 * Adds to the figure the small pockets inside it that look like background:
 * the shadow between two ridges, the pupil of an eye. Hairline gaps are sealed
 * first so a pocket cannot leak to the outside. A large enclosed area, such as
 * the counter of a letter, stays empty.
 */
function absorbPockets(figure, width, height) {
  const pixels = width * height;
  const reach = Math.max(1, Math.round(Math.min(width, height) * 0.005));
  const sealed = resize(resize(figure, width, height, reach, true), width, height, reach, false);

  // Label everything that is not figure: 1 is the outside (reached from the
  // frame), 2 is an enclosed region that is being measured or was kept empty.
  const label = new Uint8Array(pixels);
  const stack = new Int32Array(pixels);
  const flood = (start, mark) => {
    let top = 0;
    let area = 0;
    stack[top++] = start;
    label[start] = mark;
    while (top > 0) {
      const i = stack[--top];
      area++;
      const x = i % width;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= pixels || sealed[j] || label[j]) continue;
        label[j] = mark;
        stack[top++] = j;
      }
    }
    return area;
  };
  for (let x = 0; x < width; x++) {
    for (const i of [x, (height - 1) * width + x]) if (!sealed[i] && !label[i]) flood(i, 1);
  }
  for (let y = 0; y < height; y++) {
    for (const i of [y * width, y * width + width - 1]) if (!sealed[i] && !label[i]) flood(i, 1);
  }

  let figureArea = 0;
  for (let i = 0; i < pixels; i++) figureArea += sealed[i];
  const limit = figureArea * 0.02;
  const pocket = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i++) {
    if (sealed[i] || label[i]) continue;
    const first = i;
    if (flood(first, 2) > limit) continue;
    // Small enough: walk the same region again and hand it to the figure.
    let top = 0;
    stack[top++] = first;
    pocket[first] = 1;
    while (top > 0) {
      const k = stack[--top];
      const x = k % width;
      for (const j of [x > 0 ? k - 1 : -1, x < width - 1 ? k + 1 : -1, k - width, k + width]) {
        if (j < 0 || j >= pixels || label[j] !== 2 || pocket[j]) continue;
        pocket[j] = 1;
        stack[top++] = j;
      }
    }
  }
  for (let i = 0; i < pixels; i++) figure[i] = sealed[i] || pocket[i] ? 1 : 0;
}

/**
 * Builds the mosaic from a decoded image. A flat or transparent background is
 * removed and the figure is cropped to fill the grid; a photo with no clear
 * background is kept whole and masked to a circle, the way GitHub shows avatars.
 */
export function mosaicFromImage(image, size) {
  const { width, height, data } = image;
  const pixels = width * height;
  const background = readBackground(image);
  const scale = background.kind === 'flat' ? 'contrast' : 'brightness';

  // Per pixel: does it belong to the figure, and how strong is it there.
  const backdrop =
    background.kind === 'flat' ? lightness(...background.color.map((value) => Math.round(value * 255))) : 0;
  const figure = new Uint8Array(pixels);
  const strength = new Float32Array(pixels);
  for (let i = 0; i < pixels; i++) {
    const o = i * 4;
    const light = lightness(data[o], data[o + 1], data[o + 2]);
    strength[i] = scale === 'contrast' ? Math.abs(light - backdrop) : light;
    if (data[o + 3] < 128) continue;
    if (background.kind === 'flat') {
      const [r, g, b] = background.color;
      const distance = Math.max(
        Math.abs(data[o] / 255 - r),
        Math.abs(data[o + 1] / 255 - g),
        Math.abs(data[o + 2] / 255 - b),
      );
      if (distance <= 0.07) continue;
    }
    figure[i] = 1;
  }
  if (background.kind === 'flat') absorbPockets(figure, width, height);

  // Crop to the figure's bounding box (as a padded square) when there is a
  // background to remove. Rows and columns with only stray pixels are ignored.
  let crop = { x: 0, y: 0, side: Math.max(width, height) };
  if (background.kind !== 'photo') {
    const columns = new Uint32Array(width);
    const rows = new Uint32Array(height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (figure[y * width + x]) {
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

  // Average each tile over the figure pixels it covers.
  const tile = crop.side / size;
  const coverage = new Float32Array(size * size);
  const value = new Float32Array(size * size);
  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      const x0 = Math.floor(crop.x + tx * tile);
      const y0 = Math.floor(crop.y + ty * tile);
      const x1 = Math.max(x0 + 1, Math.floor(crop.x + (tx + 1) * tile));
      const y1 = Math.max(y0 + 1, Math.floor(crop.y + (ty + 1) * tile));
      let inside = 0;
      let sum = 0;
      for (let y = y0; y < y1; y++) {
        if (y < 0 || y >= height) continue;
        for (let x = x0; x < x1; x++) {
          if (x < 0 || x >= width) continue;
          const i = y * width + x;
          if (!figure[i]) continue;
          inside++;
          sum += strength[i];
        }
      }
      const index = ty * size + tx;
      coverage[index] = inside / ((x1 - x0) * (y1 - y0));
      value[index] = inside ? sum / inside : 0;
    }
  }

  // A photo keeps every tile inside the avatar circle; otherwise a tile needs
  // to be mostly covered by the figure.
  const center = (size - 1) / 2;
  const keep = new Uint8Array(size * size);
  const kept = [];
  for (let index = 0; index < size * size; index++) {
    const inCircle = Math.hypot((index % size) - center, Math.floor(index / size) - center) <= size / 2;
    if (background.kind === 'photo' ? inCircle : coverage[index] >= 0.4) {
      keep[index] = 1;
      kept.push(index);
    }
  }
  if (kept.length === 0) throw new Error('the avatar has no visible subject');

  const rank = new Uint8Array(size * size);
  const values = kept.map((index) => value[index]);
  const low = quantile(values, 0.02);
  const high = quantile(values, 0.985);
  if (high - low < 0.02) {
    // One flat tone, a plain logo for example: there is nothing to rank, so
    // the whole figure takes one level.
    const level = scale === 'contrast' ? 4 : 1 + Math.min(3, Math.floor(((low + high) / 2) * 4));
    for (const index of kept) rank[index] = level;
    return { size, rank, scale };
  }

  // Stretch the tiles between the weakest and the strongest few, then sharpen:
  // each tile moves away from the weighted average of the tiles around it.
  const tone = new Float32Array(size * size);
  for (const index of kept) tone[index] = Math.min(1, Math.max(0, (value[index] - low) / (high - low)));
  const crisp = new Float32Array(size * size);
  for (const index of kept) {
    const x = index % size;
    const y = Math.floor(index / size);
    let sum = 0;
    let weight = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || !keep[ny * size + nx]) continue;
        const w = BELL[(dy + 2) * 5 + dx + 2];
        sum += tone[ny * size + nx] * w;
        weight += w;
      }
    }
    crisp[index] = tone[index] + SHARPEN * (tone[index] - sum / weight);
  }

  // Quantile cuts use all four ranks, whatever the avatar's exposure.
  const sharpened = kept.map((index) => crisp[index]);
  const cuts = RANK_CUTS.map((share) => quantile(sharpened, share));
  for (const index of kept) rank[index] = 1 + cuts.filter((cut) => crisp[index] >= cut).length;
  return { size, rank, scale };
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
  return { size, rank, scale: 'brightness' };
}
