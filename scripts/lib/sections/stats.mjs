// stats-and-langs.svg: two panels side by side. Left, five headline counts,
// each with a meter of stacked squares. Right, a 10 x 10 waffle of languages
// where every square is one percent.

import { WIDTH } from '../theme.mjs';
import { distinctColors } from '../color.mjs';
import { HEADER_HEIGHT, esc, formatCount, header, panel, square, squaresPath, svgDocument, text } from '../svg.mjs';

const PANEL_GAP = 16;
const PANEL_WIDTH = (WIDTH - PANEL_GAP) / 2;
const HEIGHT = 254;

const METER = { rows: 9, columns: 2, cell: 10, pitch: 13 };
const WAFFLE = { cell: 12, pitch: 15, radius: 2.5 };

/**
 * How many of the meter's rows a value lights. The five counts differ by
 * orders of magnitude, so the meters share a log scale (and the panel says
 * so); the exact number is always printed above the meter.
 */
function meterRows(value, max) {
  if (value <= 0) return 0;
  return Math.max(1, Math.round((METER.rows * Math.log10(value + 1)) / Math.log10(max + 1)));
}

function statsPanel(theme, x, stats) {
  const max = Math.max(...stats.map((stat) => stat.value), 1);
  const slot = (PANEL_WIDTH - 32) / stats.length;
  const meterWidth = METER.columns * METER.pitch - (METER.pitch - METER.cell);
  const meterTop = HEADER_HEIGHT + 46;
  const meterBottom = meterTop + METER.rows * METER.pitch - (METER.pitch - METER.cell);
  const litByRow = Array.from({ length: METER.rows }, () => []);
  let track = '';
  let labels = '';

  stats.forEach((stat, index) => {
    const center = x + 16 + slot * (index + 0.5);
    const left = center - meterWidth / 2;
    const lit = meterRows(stat.value, max);
    for (let row = 0; row < METER.rows; row++) {
      // row 0 is the bottom of the meter
      const cellY = meterBottom - METER.cell - row * METER.pitch;
      for (let column = 0; column < METER.columns; column++) {
        // The empty track is always drawn in full; lit squares fade in over it.
        const cellX = left + column * METER.pitch;
        track += square(cellX, cellY, METER.cell, theme.cells[0]);
        if (row < lit) litByRow[row].push(square(cellX, cellY, METER.cell, theme.meter));
      }
    }
    labels +=
      text(formatCount(stat.value), {
        x: center,
        y: meterTop - 13,
        size: 15,
        weight: 600,
        fill: theme.ink,
        anchor: 'middle',
      }) + text(esc(stat.label), { x: center, y: meterBottom + 20, size: 12, fill: theme.muted, anchor: 'middle' });
  });

  const lit = litByRow
    .map((cells, row) => (cells.length ? `<g class="r" style="animation-delay:${200 + row * 70}ms">${cells.join('')}</g>` : ''))
    .join('');

  return (
    panel(theme, { x, w: PANEL_WIDTH, h: HEIGHT }) +
    header(theme, { x, w: PANEL_WIDTH, title: 'stats', command: 'git shortlog -sn' }) +
    track +
    lit +
    labels +
    text('Meter heights use a log scale', {
      x: x + PANEL_WIDTH / 2,
      y: HEIGHT - 14,
      size: 10.5,
      fill: theme.faint,
      anchor: 'middle',
    })
  );
}

/** Which language owns each of the 100 squares, row by row. */
const waffleOwners = (languages) =>
  languages.flatMap((language, index) => Array.from({ length: language.percent }, () => index)).slice(0, 100);

/** Pairs of languages whose squares share an edge somewhere in the waffle, as "low,high" index keys. */
function touchingPairs(languages) {
  const owners = waffleOwners(languages);
  const pairs = new Set();
  owners.forEach((owner, cell) => {
    const right = cell % 10 < 9 ? owners[cell + 1] : undefined;
    for (const other of [right, owners[cell + 10]]) {
      if (other !== undefined && other !== owner) pairs.add(`${Math.min(owner, other)},${Math.max(owner, other)}`);
    }
  });
  return pairs;
}

function languagesPanel(theme, x, languages, note) {
  const size = 10 * WAFFLE.pitch - (WAFFLE.pitch - WAFFLE.cell);
  const left = x + 20;
  const top = HEADER_HEIGHT + 24;

  // One square per percent, filled row by row in legend order, over a grid
  // of empty squares that is there before the first one fades in.
  const position = (index) => [left + (index % 10) * WAFFLE.pitch, top + Math.floor(index / 10) * WAFFLE.pitch];
  const grid =
    `<path d="${squaresPath(Array.from({ length: 100 }, (_, index) => position(index)), WAFFLE.cell, WAFFLE.radius)}" ` +
    `fill="${theme.cells[0]}" stroke="${theme.cells[0]}" stroke-width="${2 * WAFFLE.radius}" stroke-linejoin="round"/>`;
  const waffle = waffleOwners(languages)
    .map((owner) => languages[owner])
    .map((language, index) =>
      square(...position(index), WAFFLE.cell, language.color, {
        rx: WAFFLE.radius,
        attrs: `class="w" style="animation-delay:${200 + index * 9}ms"`,
      }),
    )
    .join('');

  const legendLeft = left + size + 28;
  const legendRight = x + PANEL_WIDTH - 20;
  const leading = 23;
  const firstBaseline = top + size / 2 - ((languages.length - 1) * leading) / 2 + 4.5;
  const legend = languages
    .map((language, index) => {
      const baseline = firstBaseline + index * leading;
      return (
        square(legendLeft, baseline - 9.5, 10, language.color) +
        text(esc(language.name), { x: legendLeft + 18, y: baseline, size: 13, fill: theme.ink }) +
        text(`${language.percent}%`, { x: legendRight, y: baseline, size: 13, weight: 500, fill: theme.muted, anchor: 'end' })
      );
    })
    .join('');

  return (
    panel(theme, { x, w: PANEL_WIDTH, h: HEIGHT }) +
    header(theme, { x, w: PANEL_WIDTH, title: 'languages', command: 'github-linguist --breakdown' }) +
    grid +
    waffle +
    legend +
    text(esc(note), { x: x + PANEL_WIDTH / 2, y: HEIGHT - 14, size: 10.5, fill: theme.faint, anchor: 'middle' })
  );
}

export function renderStatsAndLanguages(theme, { stats, languages, languageNote }) {
  // "Other" has no GitHub color of its own; give it the theme's neutral swatch.
  // Then make sure neighbors in the waffle can be told apart on this canvas.
  const touching = touchingPairs(languages);
  const fitted = distinctColors(
    languages.map((language) => language.color ?? theme.otherSwatch),
    { ...theme.chart, touches: (a, b) => touching.has(`${Math.min(a, b)},${Math.max(a, b)}`) },
  );
  const colored = languages.map((language, index) => ({ ...language, color: fitted[index] }));
  const css =
    '.r{animation:r .4s ease-out both}@keyframes r{from{opacity:0}}' +
    '.w{animation:w .35s ease-out both}@keyframes w{from{opacity:0}}';

  return svgDocument({
    width: WIDTH,
    height: HEIGHT,
    title: 'GitHub stats and top languages',
    desc:
      `${stats.map((stat) => `${stat.label}: ${formatCount(stat.value)}`).join(', ')}. ` +
      `Languages: ${colored.map((language) => `${language.name} ${language.percent}%`).join(', ')}.`,
    css,
    body: statsPanel(theme, 0, stats) + languagesPanel(theme, PANEL_WIDTH + PANEL_GAP, colored, languageNote),
  });
}
