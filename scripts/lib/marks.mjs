// Draws the marks of logos.mjs as squares on a small board, the way a
// contribution graph lights its days.
//
// A row of lit squares is one stroke with a dash pattern: the pattern starts
// again at every run, which cuts the run into squares. A whole mark is then
// two paths, and the empty board under it is defined once per SVG and shared
// by every mark in it.

import { fitLightness } from './color.mjs';
import { GLYPH_HEIGHT, GLYPH_WIDTH, pixelText } from './glyphs.mjs';
import { MARK_SIZE, mark } from './logos.mjs';
import { n } from './svg.mjs';

const GAP = 0.2; // share of a cell left empty between two squares
const SIDE = 1 - GAP;
const EXTENT = MARK_SIZE - GAP; // from the first square's edge to the last one's
const HALF_LIT = 0.45;
const BOARD_ID = 'board';

/**
 * Attributes for the group that holds marks. Everything in it is measured in
 * cells; `markParts` scales each mark to its pitch.
 */
export const SQUARES = `stroke-width="${n(SIDE)}" stroke-dasharray="${n(SIDE)} ${n(GAP)}"`;

/** Pixel size of a mark's board at a pitch. */
export const markExtent = (pitch) => EXTENT * pitch;

/** The runs of `char` in the rows as strokes, in cells. */
function runs(rows, char) {
  let d = '';
  rows.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (row[c] !== char) {
        c++;
        continue;
      }
      let end = c;
      while (row[end] === char) end++;
      d += `M${c} ${n(r + SIDE / 2)}h${n(end - c - GAP)}`;
      c = end;
    }
  });
  return d;
}

/**
 * The empty board, for <defs>: every square but the four corners.
 *
 * A board never changes and a section has dozens of them, so it is drawn the
 * cheap way: the rows are bars (one wide stroke whose dash pattern stacks
 * them, with the first and the last row a little shorter), and thin lines in
 * the canvas color cut the bars into squares. That is a tenth of the shapes
 * that 396 separate squares would be, and the picture is the same. It only
 * holds on the canvas color, which is what every panel and card is filled with.
 */
export function boardDef(theme) {
  const inner = MARK_SIZE - 2 - GAP; // from the second square's edge to the far edge of the one before the last
  const rows = `M${n(EXTENT / 2)} 1v${n(inner)}`;
  const ends = `M1 ${n(SIDE / 2)}h${n(inner)}M1 ${n(MARK_SIZE - 1 + SIDE / 2)}h${n(inner)}`;
  const cuts = Array.from({ length: MARK_SIZE - 1 }, (_, column) => `M${n(column + 1 - GAP / 2)} 0v${n(EXTENT)}`).join('');
  return (
    `<g id="${BOARD_ID}">` +
    `<path d="${rows}" stroke="${theme.cells[0]}" stroke-width="${n(EXTENT)}"/>` +
    `<path d="${ends}" stroke="${theme.cells[0]}" stroke-dasharray="none"/>` +
    `<path d="${cuts}" stroke="${theme.canvas}" stroke-width="${n(GAP)}" stroke-dasharray="none"/>` +
    '</g>'
  );
}

/**
 * A tile with a letter cut out of it, for a technology that has no mark yet.
 * The letter comes from the 5 x 7 display font, drawn at twice its size.
 */
function letterTile(letter) {
  const left = (MARK_SIZE - 2 * GLYPH_WIDTH) / 2;
  const top = (MARK_SIZE - 2 * GLYPH_HEIGHT) / 2;
  const cut = new Set();
  for (const [x, y] of pixelText(letter)) {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cut.add(`${left + 2 * x + dx},${top + 2 * y + dy}`);
  }
  return Array.from({ length: MARK_SIZE }, (_, r) =>
    Array.from({ length: MARK_SIZE }, (_, c) => {
      const edge = (value) => value === 0 || value === MARK_SIZE - 1;
      if (edge(r) || edge(c)) return '.';
      return cut.has(`${c},${r}`) ? '.' : '#';
    }).join(''),
  );
}

function colorOf(theme, color) {
  if (color === 'accent') return theme.accent;
  if (color === 'ink') return theme.ink;
  return fitLightness(color, theme.markBand).toLowerCase();
}

/**
 * A mark as two pieces of markup, both centered on the point (0, 0): `board`
 * is the empty board and `lit` the mark's own squares. They are separate so a
 * section can keep the board in place while the mark comes and goes. Both
 * belong inside a group that carries SQUARES, in an SVG whose <defs> hold
 * `boardDef`.
 *
 * `fallback` is the text whose first letter stands in when there is no mark
 * by that name.
 */
export function markParts(theme, name, { pitch, fallback = '' }) {
  const known = mark(name);
  const rows = known ? known.rows : letterTile(String(fallback).trim().charAt(0) || '-');
  const color = known ? colorOf(theme, known.color) : theme.iconNeutral.main;
  const place = `scale(${n(pitch)}) translate(${n(-EXTENT / 2)} ${n(-EXTENT / 2)})`;
  const full = runs(rows, '#');
  const half = runs(rows, '+');
  return {
    board: `<use href="#${BOARD_ID}" transform="${place}"/>`,
    lit:
      `<g transform="${place}" stroke="${color}">` +
      (full ? `<path d="${full}"/>` : '') +
      (half ? `<path d="${half}" stroke-opacity="${HALF_LIT}"/>` : '') +
      '</g>',
  };
}
