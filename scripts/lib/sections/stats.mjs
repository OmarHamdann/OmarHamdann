// stats-and-langs.svg: two panels, side by side on a wide card and one
// under the other on a narrow one. First, five headline counts, each with a
// meter of stacked squares. Second, a 10 x 10 waffle of languages where
// every square is one percent.
//
// On a loop: both commands are typed, the meters stack up row by row and each
// count lands on top of its meter, the waffle fills two squares at a time
// with every language named as its first square lights, and after the hold
// both panels are cleared. The empty squares never leave.

import { distinctColors } from '../color.mjs';
import { HEADER_HEIGHT, esc, formatCount, header, n, panel, square, squaresPath, svgDocument, text, turn, typed } from '../svg.mjs';

// `gap` is the space between the two panels, `inset` the space kept clear
// inside a panel's left and right edges.
const GEOMETRY = {
  desktop: { columns: 2, gap: 16, inset: 20 },
  phone: { columns: 1, gap: 12, inset: 16 },
};
const HEIGHT = 254; // of one panel

const METER = { rows: 9, columns: 2, cell: 10, pitch: 13 };
const WAFFLE = { cell: 12, pitch: 15, radius: 2.5 };

const COMMANDS = { stats: 'git shortlog -sn', languages: 'github-linguist --breakdown' };
const CYCLE = 17000;
const CLEAR = CYCLE - 1300;
const ROW_EVERY = 85; // ms between meter rows
const PAIR_EVERY = 18; // ms between pairs of waffle squares

/**
 * How many of the meter's rows a value lights. The five counts differ by
 * orders of magnitude, so the meters share a log scale (and the panel says
 * so); the exact number is always printed above the meter.
 */
function meterRows(value, max) {
  if (value <= 0) return 0;
  return Math.max(1, Math.round((METER.rows * Math.log10(value + 1)) / Math.log10(max + 1)));
}

function statsPanel(theme, { x, width, inset }, stats) {
  const max = Math.max(...stats.map((stat) => stat.value), 1);
  const slot = (width - 32) / stats.length;
  const meterWidth = METER.columns * METER.pitch - (METER.pitch - METER.cell);
  const meterTop = HEADER_HEIGHT + 46;
  const meterBottom = meterTop + METER.rows * METER.pitch - (METER.pitch - METER.cell);
  const litByRow = Array.from({ length: METER.rows }, () => []);
  const tops = new Set(); // meter heights in use, in rows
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
    // The count lands when the top row of its meter has lit.
    tops.add(lit);
    labels +=
      text(formatCount(stat.value), {
        x: center,
        y: meterTop - 13,
        size: 15,
        weight: 600,
        fill: theme.ink,
        anchor: 'middle',
        attrs: `class="v${lit}" style="transform-origin:${n(center)}px ${n(meterTop - 18)}px"`,
      }) + text(esc(stat.label), { x: center, y: meterBottom + 20, size: 12, fill: theme.muted, anchor: 'middle' });
  });

  const lit = litByRow.map((cells, row) => (cells.length ? `<g class="r${row}">${cells.join('')}</g>` : '')).join('');

  const head = header(theme, { x, w: width, title: 'stats', command: COMMANDS.stats, cycle: CYCLE, key: 'a', inset });
  const start = typed(COMMANDS.stats);
  const css =
    head.css +
    litByRow
      .map((cells, row) =>
        cells.length
          ? turn(`r${row}`, CYCLE, { show: start + row * ROW_EVERY, enter: 260, hide: CLEAR + (METER.rows - 1 - row) * 35, exit: 140 })
          : '',
      )
      .join('') +
    [...tops]
      .sort((a, b) => a - b)
      .map((rows) =>
        turn(`v${rows}`, CYCLE, {
          show: start + rows * ROW_EVERY + 60,
          enter: 320,
          hide: CLEAR,
          exit: 160,
          off: 'opacity:0;transform:translateY(5px) scale(.9)',
          on: 'opacity:1;transform:none',
          ease: 'cubic-bezier(.2,.8,.3,1.3)',
        }),
      )
      .join('');

  return {
    css,
    body:
      panel(theme, { x, w: width, h: HEIGHT }) +
      head.body +
      track +
      lit +
      labels +
      text('Meter heights use a log scale', {
        x: x + width / 2,
        y: HEIGHT - 14,
        size: 10.5,
        fill: theme.faint,
        anchor: 'middle',
      }),
  };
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

function languagesPanel(theme, { x, width, inset }, languages, note) {
  const size = 10 * WAFFLE.pitch - (WAFFLE.pitch - WAFFLE.cell);
  const left = x + inset;
  const top = HEADER_HEIGHT + 24;

  // One square per percent, filled row by row in legend order, over a grid
  // of empty squares that is there before the first one fades in.
  const position = (index) => [left + (index % 10) * WAFFLE.pitch, top + Math.floor(index / 10) * WAFFLE.pitch];
  const grid =
    `<path d="${squaresPath(Array.from({ length: 100 }, (_, index) => position(index)), WAFFLE.cell, WAFFLE.radius)}" ` +
    `fill="${theme.cells[0]}" stroke="${theme.cells[0]}" stroke-width="${2 * WAFFLE.radius}" stroke-linejoin="round"/>`;
  const owners = waffleOwners(languages);
  const pairs = Math.ceil(owners.length / 2);
  const waffle = Array.from({ length: pairs }, (_, pair) =>
    `<g class="w${pair}">` +
    owners
      .slice(pair * 2, pair * 2 + 2)
      .map((owner, offset) => square(...position(pair * 2 + offset), WAFFLE.cell, languages[owner].color, { rx: WAFFLE.radius }))
      .join('') +
    '</g>',
  ).join('');

  const legendLeft = left + size + 28;
  const legendRight = x + width - inset;
  const leading = 23;
  const firstBaseline = top + size / 2 - ((languages.length - 1) * leading) / 2 + 4.5;
  const legend = languages
    .map((language, index) => {
      const baseline = firstBaseline + index * leading;
      return (
        `<g class="l${index}">` +
        square(legendLeft, baseline - 9.5, 10, language.color) +
        text(esc(language.name), { x: legendLeft + 18, y: baseline, size: 13, fill: theme.ink }) +
        text(`${language.percent}%`, { x: legendRight, y: baseline, size: 13, weight: 500, fill: theme.muted, anchor: 'end' }) +
        '</g>'
      );
    })
    .join('');

  const head = header(theme, { x, w: width, title: 'languages', command: COMMANDS.languages, cycle: CYCLE, key: 'b', inset });
  const start = typed(COMMANDS.languages);
  const css =
    head.css +
    Array.from({ length: pairs }, (_, pair) =>
      turn(`w${pair}`, CYCLE, { show: start + pair * PAIR_EVERY, enter: 220, hide: CLEAR + pair * 6, exit: 140 }),
    ).join('') +
    languages
      .map((language, index) => {
        // A language is named when its first square lights.
        const firstSquare = owners.indexOf(index);
        const show = start + (firstSquare === -1 ? pairs : Math.floor(firstSquare / 2)) * PAIR_EVERY;
        return turn(`l${index}`, CYCLE, { show, enter: 300, hide: CLEAR + index * 40, exit: 160, off: 'opacity:0;transform:translateX(-6px)', on: 'opacity:1;transform:none' });
      })
      .join('');

  return {
    css,
    body:
      panel(theme, { x, w: width, h: HEIGHT }) +
      head.body +
      grid +
      waffle +
      legend +
      text(esc(note), { x: x + width / 2, y: HEIGHT - 14, size: 10.5, fill: theme.faint, anchor: 'middle' }),
  };
}

export function renderStatsAndLanguages(theme, layout, { stats, languages, languageNote }) {
  const g = GEOMETRY[layout.id];
  const sideBySide = g.columns === 2;
  const panelWidth = sideBySide ? (layout.width - g.gap) / 2 : layout.width;
  // "Other" has no GitHub color of its own; give it the theme's neutral swatch.
  // Then make sure neighbors in the waffle can be told apart on this canvas.
  const touching = touchingPairs(languages);
  const fitted = distinctColors(
    languages.map((language) => language.color ?? theme.otherSwatch),
    { ...theme.chart, touches: (a, b) => touching.has(`${Math.min(a, b)},${Math.max(a, b)}`) },
  );
  const colored = languages.map((language, index) => ({ ...language, color: fitted[index] }));
  // The second panel is drawn beside the first, or as it is and moved under it.
  const first = statsPanel(theme, { x: 0, width: panelWidth, inset: g.inset }, stats);
  const second = languagesPanel(theme, { x: sideBySide ? panelWidth + g.gap : 0, width: panelWidth, inset: g.inset }, colored, languageNote);
  const height = sideBySide ? HEIGHT : 2 * HEIGHT + g.gap;

  return svgDocument({
    width: layout.width,
    height,
    title: 'GitHub stats and top languages',
    desc:
      `${stats.map((stat) => `${stat.label}: ${formatCount(stat.value)}`).join(', ')}. ` +
      `Languages: ${colored.map((language) => `${language.name} ${language.percent}%`).join(', ')}.`,
    css: first.css + second.css,
    body: first.body + (sideBySide ? second.body : `<g transform="translate(0 ${HEIGHT + g.gap})">${second.body}</g>`),
  });
}
