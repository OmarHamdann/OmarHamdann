// Small things drawn pixel by pixel: the 5 x 7 display font used for the name
// in the hero, and the pin of its location badge. The technology and contact
// marks are larger and live in logos.mjs.

import { n, squaresPath } from './svg.mjs';

// 5 x 7 pixel font. '#' is a lit pixel.
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
};

export const GLYPH_WIDTH = 5;
export const GLYPH_HEIGHT = 7;

/** Width of a line of pixel text, in font pixels (one blank column between letters). */
export const pixelTextWidth = (line) => line.length * (GLYPH_WIDTH + 1) - 1;

/** Lit pixels of a line of text as [column, row] pairs, in font pixels. */
export function pixelText(line) {
  const pixels = [];
  [...line.toUpperCase()].forEach((char, index) => {
    const glyph = FONT[char];
    if (!glyph) return;
    glyph.forEach((row, y) => {
      [...row].forEach((cell, x) => {
        if (cell === '#') pixels.push([index * (GLYPH_WIDTH + 1) + x, y]);
      });
    });
  });
  return pixels;
}

// Small icons. '#' is the main tone, '+' a dimmer tone, 'o' a highlight.
const ICONS = {
  // Hero location badge (5 x 7)
  pin: ['.###.', '#####', '##.##', '#####', '.###.', '..#..', '..#..'],
  // Generic fallback
  dot: ['........', '........', '..####..', '..####..', '..####..', '..####..', '........', '........'],
};

/** Rows of an icon by name; unknown names fall back to a plain block. */
export const icon = (name) => ICONS[name] ?? ICONS.dot;

/**
 * Draws an icon as small squares. `tones` maps '#', '+' and 'o' to colors.
 * Returns markup positioned with its top left corner at (x, y).
 */
export function drawIcon(name, { x, y, pitch, size, radius, tones }) {
  const rows = icon(name);
  const byTone = { '#': [], '+': [], o: [] };
  rows.forEach((row, r) => {
    [...row].forEach((cell, c) => {
      if (byTone[cell]) byTone[cell].push([x + c * pitch, y + r * pitch]);
    });
  });
  const color = { '#': tones.main, '+': tones.dim, o: tones.hi };
  return Object.entries(byTone)
    .filter(([, cells]) => cells.length)
    .map(
      ([tone, cells]) =>
        `<path d="${squaresPath(cells, size, radius)}" fill="${color[tone]}" stroke="${color[tone]}" stroke-width="${n(2 * radius)}" stroke-linejoin="round"/>`,
    )
    .join('');
}

/** Pixel size of an icon drawn with the given pitch and square size. */
export const iconExtent = (name, pitch, size) => {
  const rows = icon(name);
  return { width: (rows[0].length - 1) * pitch + size, height: (rows.length - 1) * pitch + size };
};
