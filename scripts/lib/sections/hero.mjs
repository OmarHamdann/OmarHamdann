// hero.svg: one continuous board of small tiles. The avatar mosaic is drawn
// several times finer than the board so the picture keeps its detail, and
// the name is spelled in board tiles: beside the portrait on a wide card,
// under it on a narrow one. A status line below the board carries the role,
// the focus and the location.
//
// The board replays on a loop: the portrait scatters in, a field of noise
// over the name resolves into the letters from left to right, the picture
// holds, and the board is swept clean for the next run. The focus has a loop
// of its own: it types itself, holds and is erased, and then each tagline
// takes its turn.

import {
  MONO_ADVANCE,
  STATES,
  esc,
  n,
  panel,
  prng,
  share,
  square,
  squaresPath,
  svgDocument,
  text,
  textWidth,
  turn,
  typedLoop,
} from '../svg.mjs';
import { GLYPH_HEIGHT, drawIcon, iconExtent, pixelText, pixelTextWidth } from '../glyphs.mjs';

const PITCH = 7; // distance between tile origins
const TILE = 5.8;
const RADIUS = 1.3;
const GAP = PITCH - TILE;

// The portrait covers a square of PORTRAIT_ROWS x PORTRAIT_ROWS board tiles,
// and every board tile in it holds SPLIT x SPLIT small tiles: that is what
// lets an eye or a wood grain survive at this size. The small tiles are 2px
// squares with the board's corner proportions; a block of them is slightly
// wider than the board tile underneath, and FINE.shift centers it there.
const PORTRAIT_ROWS = 34;
const SPLIT = 3;
export const PORTRAIT_SIZE = PORTRAIT_ROWS * SPLIT; // small tiles per side of the avatar mosaic
const FINE = { pitch: PITCH / SPLIT, tile: 2, radius: 0.5 };
FINE.shift = (TILE - ((SPLIT - 1) * FINE.pitch + FINE.tile)) / 2;
// Small-tile positions snap to a tenth of a pixel, which keeps the path data
// short without a visible change in spacing.
const snapFine = (value) => Math.round(value * 10) / 10;

const NAME_MARGIN = 3; // empty columns beside the name
const LINE_GAP = 2; // empty rows between the lines of the name

// How the card is composed in each layout.
const GEOMETRY = {
  // The portrait fills the board's height on the left and the name is set
  // large on the right. Role, focus and location share one line.
  desktop: { pad: 24, stacked: false, portraitCol: 2 },
  // The name goes under the portrait, with `around` empty rows above and
  // below it, and the focus goes under the role.
  phone: { pad: 12, stacked: true, around: 2 },
};

const ROLE = { size: 14, weight: 600 };
const LINE = { size: 12.5, leading: 17, marker: 6 }; // the focus line, in monospace

// The loop, in ms from its start. Moments snap to STEP so that tiles can
// share paths and keyframes.
const CYCLE = 20000;
const STEP = 50;
const PORTRAIT = { from: 200, span: 1500, fade: 450 };
const NAME = { from: 1250, span: 1400, jitter: 120, pop: 380 };
const NOISE = { density: 0.36, at: [350, 700], fade: 260 };
const CLEAR = { at: CYCLE - 1500, span: 520, fade: 220 };

/** Splits a name into at most two lines: first word, then everything else. */
function nameLines(name) {
  const words = name.toUpperCase().trim().split(/\s+/);
  return words.length > 2 ? [words[0], words.slice(1).join(' ')] : words;
}

/** Where the portrait and the name go on the board, in tiles. `side` is the portrait's size. */
function compose(layout, lines, side) {
  const { pad, stacked, portraitCol, around } = GEOMETRY[layout.id];
  const cols = Math.floor((layout.width - 2 * pad + GAP) / PITCH);
  const widest = Math.max(...lines.map(pixelTextWidth));
  const nameRows = (scale) => lines.length * GLYPH_HEIGHT * scale + (lines.length - 1) * LINE_GAP;
  if (stacked) {
    const scale = widest * 2 <= cols - 2 * NAME_MARGIN ? 2 : 1;
    return {
      cols,
      rows: side + around + nameRows(scale) + around,
      portrait: { col: Math.floor((cols - side) / 2), row: 0 },
      // Centered. A half tile left over goes to the left margin, which lines
      // a name as wide as the portrait up with it.
      name: { col: Math.max(0, Math.round((cols - widest * scale) / 2)), row: side + around, scale },
    };
  }
  const scale = widest * 2 <= cols - (portraitCol + PORTRAIT_ROWS + 3) - NAME_MARGIN ? 2 : 1;
  return {
    cols,
    rows: PORTRAIT_ROWS,
    portrait: { col: portraitCol, row: Math.floor((PORTRAIT_ROWS - side) / 2) },
    name: { col: cols - NAME_MARGIN - widest * scale, row: Math.floor((PORTRAIT_ROWS - nameRows(scale)) / 2), scale },
  };
}

/**
 * Wraps monospace text into lines of at most `room` keys. A connector is
 * never left at the end of a line: it starts the next one.
 */
function wrapKeys(line, room) {
  const lines = [];
  let current = [];
  for (const word of line.trim().split(/\s+/)) {
    if (current.length && [...current, word].join(' ').length > room) {
      const carried = current.length > 1 && /^(&|\+|\/|and|or)$/i.test(current.at(-1)) ? [current.pop()] : [];
      lines.push(current.join(' '));
      current = carried;
    }
    current.push(word);
  }
  if (current.length) lines.push(current.join(' '));
  return lines;
}

/** A soft halo behind lit tiles; the blur scales with the size of the tiles. */
function glowFilter(id, blur) {
  return (
    `<filter id="${id}" x="-5%" y="-10%" width="110%" height="120%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur stdDeviation="${n(blur)}" result="blur"/>` +
    '<feColorMatrix in="blur" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .55 0" result="halo"/>' +
    '<feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
  );
}

export function renderHero(theme, layout, { name, role, focus, taglines = [], location, mosaic }) {
  const { pad, stacked } = GEOMETRY[layout.id];
  const lines = nameLines(name);
  const board = compose(layout, lines, mosaic.size / SPLIT);
  const random = prng(0x5eed);
  const step = (ms) => Math.round(ms / STEP); // a moment as a whole number of steps
  const lit = new Map(); // "col,row" -> { col, row, level, at }
  const light = (col, row, level, ms) => {
    lit.set(`${col},${row}`, { col, row, level, at: step(ms) });
  };

  // Portrait: small tiles scatter in, the middle of the picture a little
  // ahead of its edges. It has its own random stream so a new avatar leaves
  // the rest of the board alone.
  const sparkle = prng(0xa7a7);
  const center = (mosaic.size - 1) / 2;
  const portrait = new Map(); // "level|at" -> { level, at, cells }
  const underPortrait = new Set(); // board tiles the portrait covers
  for (let y = 0; y < mosaic.size; y++) {
    for (let x = 0; x < mosaic.size; x++) {
      const rank = mosaic.rank[y * mosaic.size + x];
      if (!rank) continue;
      const level = mosaic.scale === 'brightness' ? theme.mosaicLevels[rank] : rank;
      const distance = Math.min(1, Math.hypot(x - center, y - center) / (mosaic.size * 0.71));
      const at = step((0.25 * distance + 0.75 * sparkle()) * PORTRAIT.span);
      const key = `${level}|${at}`;
      if (!portrait.has(key)) portrait.set(key, { level, at, cells: [] });
      portrait.get(key).cells.push([
        snapFine(board.portrait.col * PITCH + FINE.shift + x * FINE.pitch),
        snapFine(board.portrait.row * PITCH + FINE.shift + y * FINE.pitch),
      ]);
      underPortrait.add(`${board.portrait.col + Math.floor(x / SPLIT)},${board.portrait.row + Math.floor(y / SPLIT)}`);
    }
  }

  // Name: each font pixel becomes a scale x scale block of tiles, resolved
  // from left to right. Mostly the two brightest levels, with a few dimmer
  // tiles so the letters read as mosaic rather than flat fill.
  const { scale, col: nameCol, row: nameRow } = board.name;
  const nameCols = Math.max(...lines.map(pixelTextWidth)) * scale;
  const nameRows = lines.length * GLYPH_HEIGHT * scale + (lines.length - 1) * LINE_GAP;
  lines.forEach((line, lineIndex) => {
    const top = nameRow + lineIndex * (GLYPH_HEIGHT * scale + LINE_GAP);
    for (const [px, py] of pixelText(line)) {
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const col = nameCol + px * scale + dx;
          const roll = random();
          const level = roll < 0.6 ? 4 : roll < 0.9 ? 3 : 2;
          light(col, top + py * scale + dy, level, ((col - nameCol) / nameCols) * NAME.span + random() * NAME.jitter);
        }
      }
    }
  });

  // Noise: before the letters resolve, the name's box is a field of random
  // tiles, like a year of contributions with no pattern in it yet. Each
  // column of the field goes dark when the letters reach it. The field exists
  // only while the board builds; at rest it is not there.
  const fuzz = prng(0x9015e);
  const noise = new Map(); // column moment -> Map("level|wave" -> cells)
  for (let row = Math.max(0, nameRow - 1); row <= Math.min(board.rows - 1, nameRow + nameRows); row++) {
    for (let col = nameCol - 1; col <= Math.min(board.cols - 1, nameCol + nameCols); col++) {
      const [keep, tone, wave] = [fuzz(), fuzz(), fuzz()];
      if (keep >= NOISE.density) continue;
      const level = tone < 0.5 ? 1 : tone < 0.86 ? 2 : 3;
      const reached = step(Math.min(1, Math.max(0, (col - nameCol) / nameCols)) * NAME.span);
      if (!noise.has(reached)) noise.set(reached, new Map());
      const key = `${level}|${wave < 0.5 ? 0 : 1}`;
      if (!noise.get(reached).has(key)) noise.get(reached).set(key, []);
      noise.get(reached).get(key).push([col * PITCH, row * PITCH]);
    }
  }

  // Ambient tiles: a sparse scatter of the dimmest level in the empty parts of
  // the board, kept two tiles clear of anything lit. A few of them twinkle.
  const ambient = [];
  for (let row = 0; row < board.rows; row++) {
    for (let col = 0; col < board.cols; col++) {
      if (random() >= 0.014) continue;
      let clear = true;
      for (let dy = -2; dy <= 2 && clear; dy++) {
        for (let dx = -2; dx <= 2 && clear; dx++) {
          const key = `${col + dx},${row + dy}`;
          clear = !lit.has(key) && !underPortrait.has(key);
        }
      }
      if (clear) ambient.push([col * PITCH, row * PITCH]);
    }
  }
  const twinkles = ambient.filter((_, index) => index % 3 === 0).slice(0, 14);
  const still = ambient.filter((cell) => !twinkles.includes(cell));

  // One path per (level, moment) pair keeps the element count low.
  const groups = new Map();
  for (const { col, row, level, at } of lit.values()) {
    const key = `${level}|${at}`;
    if (!groups.has(key)) groups.set(key, { level, at, cells: [] });
    groups.get(key).cells.push([col * PITCH, row * PITCH]);
  }
  const tilesMarkup = (tileGroups, prefix, size, radius) =>
    [1, 2, 3, 4]
      .map((level) => {
        const paths = [...tileGroups.values()]
          .filter((group) => group.level === level)
          .sort((a, b) => a.at - b.at)
          .map((group) => `<path class="${prefix}${group.at}" d="${squaresPath(group.cells, size, radius)}"/>`)
          .join('');
        return paths ? `<g fill="${theme.cells[level]}" stroke="${theme.cells[level]}">${paths}</g>` : '';
      })
      .join('');
  const litMarkup = tilesMarkup(groups, 't', TILE, RADIUS);
  const portraitMarkup = tilesMarkup(portrait, 'p', FINE.tile, FINE.radius);
  const noiseMarkup = [...noise.entries()]
    .sort(([a], [b]) => a - b)
    .map(
      ([reached, waves]) =>
        `<g class="z${reached}" opacity="0">` +
        [...waves.entries()]
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([key, cells]) => {
            const [level, wave] = key.split('|');
            return `<path class="${wave === '0' ? 'za' : 'zb'}" fill="${theme.cells[level]}" stroke="${theme.cells[level]}" d="${squaresPath(cells, TILE, RADIUS)}"/>`;
          })
          .join('') +
        '</g>',
    )
    .join('');

  const boardWidth = board.cols * PITCH - GAP;
  const boardHeight = board.rows * PITCH - GAP;
  const ruleY = Math.round(pad + boardHeight + (stacked ? 12 : 14)) + 0.5;
  const baseline = ruleY + (stacked ? 26 : 27); // of the role and the location

  // Location badge, right aligned on the role's line.
  const pin = iconExtent('pin', 2, 1.7);
  const badgeWidth = Math.round(12 + pin.width + 7 + textWidth(location, 12, 500) + 13);
  const badgeX = layout.width - pad - badgeWidth;
  const badge =
    `<rect x="${n(badgeX + 0.5)}" y="${n(baseline - 16.5)}" width="${badgeWidth - 1}" height="24" rx="12" fill="${theme.card}" stroke="${theme.line}"/>` +
    drawIcon('pin', {
      x: badgeX + 12,
      y: baseline - 4.5 - pin.height / 2,
      pitch: 2,
      size: 1.7,
      radius: 0.4,
      tones: { main: theme.accent, dim: theme.accent, hi: theme.accent },
    }) +
    text(esc(location), {
      x: badgeX + 12 + pin.width + 7,
      y: baseline,
      size: 12,
      weight: 500,
      fill: theme.ink,
    });

  // The role is pinned to the width the layout assumes, so the focus line
  // starts at a known place whichever font the reader has.
  const roleWidth = Math.round(textWidth(role, ROLE.size, ROLE.weight));
  const roleText = text(esc(role), { x: pad, y: baseline, ...ROLE, fill: theme.ink, attrs: `textLength="${roleWidth}"` });

  // The focus line: after the role where there is room beside it, under it
  // on a narrow card. At rest it is the whole focus, wrapped to fit. In
  // motion one line is typed and erased in its place, entry after entry: the
  // focus itself when it fits on one line, then the taglines.
  const advance = LINE.size * MONO_ADVANCE;
  const lineLeft = stacked ? pad : pad + roleWidth + 11;
  const lineRight = stacked ? layout.width - pad : badgeX - 12;
  const textLeft = lineLeft + LINE.marker + 9;
  const room = Math.floor((lineRight - textLeft) / advance) - 1; // one cell stays free for the cursor
  const rest = wrapKeys(focus, room);
  const firstBaseline = stacked ? baseline + 25 : baseline;
  const typedBaseline = firstBaseline + ((rest.length - 1) * LINE.leading) / 2;
  const marker = (at) => square(lineLeft, at - 7.5, LINE.marker, theme.accent, { rx: 1.2 });
  const entries = [...(rest.length === 1 ? [focus] : []), ...taglines].filter((entry) => entry.length <= room);
  const loop =
    taglines.length && entries.length > 1
      ? typedLoop(theme, { x: textLeft, y: typedBaseline, size: LINE.size, entries, fill: theme.muted })
      : null;
  const restMarkup =
    marker(firstBaseline) +
    rest
      .map((line, index) =>
        text(esc(line), {
          x: textLeft,
          y: firstBaseline + index * LINE.leading,
          size: LINE.size,
          fill: theme.muted,
          mono: true,
          attrs: `textLength="${n(line.length * advance)}"`,
        }),
      )
      .join('');
  const focusLine = loop
    ? `<g class="still">${restMarkup}</g><g class="moving" opacity="0">${marker(typedBaseline)}${loop.body}</g>`
    : restMarkup;
  const height = Math.round(firstBaseline + (rest.length - 1) * LINE.leading + (stacked ? 16 : 19));

  // One rule per moment. Tiles leave in the order they came, only faster.
  const moments = (tileGroups) => [...new Set([...tileGroups.values()].map((group) => group.at))].sort((a, b) => a - b);
  const forever = (duration) => `${duration}ms linear infinite`;
  const css =
    moments(portrait)
      .map((at) =>
        turn(`p${at}`, CYCLE, {
          show: PORTRAIT.from + at * STEP,
          enter: PORTRAIT.fade,
          hide: CLEAR.at + 100 + ((at * STEP) / PORTRAIT.span) * CLEAR.span,
          exit: CLEAR.fade,
          ease: 'ease-out',
        }),
      )
      .join('') +
    moments(groups)
      .map((at) =>
        turn(`t${at}`, CYCLE, {
          show: NAME.from + at * STEP,
          enter: NAME.pop,
          hide: CLEAR.at + ((at * STEP) / (NAME.span + NAME.jitter)) * CLEAR.span,
          exit: CLEAR.fade,
          off: 'opacity:0;stroke-width:0',
          on: `opacity:1;stroke-width:${n(2 * RADIUS)}px`,
        }),
      )
      .join('') +
    [...noise.keys()]
      .sort((a, b) => a - b)
      .map((reached) => {
        const gone = NAME.from + reached * STEP;
        return `.z${reached}{animation:z${reached} ${forever(CYCLE)}}@keyframes z${reached}{0%,${share(gone, CYCLE)}{opacity:1}${share(gone + 160, CYCLE)},to{opacity:0}}`;
      })
      .join('') +
    ['za', 'zb']
      .map(
        (name, wave) =>
          `.${name}{animation:${name} ${forever(CYCLE)}}@keyframes ${name}{0%,${share(NOISE.at[wave], CYCLE)}{opacity:0}${share(NOISE.at[wave] + NOISE.fade, CYCLE)},to{opacity:1}}`,
      )
      .join('') +
    '.tw{animation:tw 5s ease-in-out infinite}' +
    '@keyframes tw{0%,100%{opacity:.1}50%{opacity:.95}}' +
    (loop ? STATES + loop.css : '');

  const defs =
    `<pattern id="grid" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse">` +
    `<rect width="${TILE}" height="${TILE}" rx="${RADIUS}" fill="${theme.cells[0]}"/></pattern>` +
    (theme.glow ? glowFilter('glow', 2.6) + glowFilter('glow-fine', 0.9) : '');

  const body =
    panel(theme, { w: layout.width, h: height }) +
    `<g transform="translate(${pad} ${pad})">` +
    `<rect width="${n(boardWidth)}" height="${n(boardHeight)}" fill="url(#grid)"/>` +
    `<g stroke-width="${n(2 * RADIUS)}" stroke-linejoin="round">` +
    (still.length
      ? `<path d="${squaresPath(still, TILE, RADIUS)}" fill="${theme.cells[1]}" stroke="${theme.cells[1]}"/>`
      : '') +
    `<g${theme.glow ? ' filter="url(#glow)"' : ''}>${noiseMarkup}${litMarkup}</g>` +
    '</g>' +
    `<g stroke-width="${n(2 * FINE.radius)}" stroke-linejoin="round"${theme.glow ? ' filter="url(#glow-fine)"' : ''}>${portraitMarkup}</g>` +
    twinkles
      .map(
        ([x, y], index) =>
          `<rect class="tw" style="animation-delay:-${n((index * 1.37) % 5)}s" x="${n(x)}" y="${n(y)}" width="${TILE}" height="${TILE}" rx="${RADIUS}" fill="${theme.cells[3]}" opacity=".3"/>`,
      )
      .join('') +
    '</g>' +
    `<line x1="${pad}" y1="${ruleY}" x2="${layout.width - pad}" y2="${ruleY}" stroke="${theme.rule}"/>` +
    roleText +
    focusLine +
    badge;

  return svgDocument({
    width: layout.width,
    height,
    title: `${name}: ${role}`,
    desc: `A pixel mosaic portrait ${stacked ? 'above' : 'beside'} the name ${name} spelled in contribution squares. ${role}. ${focus}. Based in ${location}.`,
    css,
    defs,
    body,
  });
}
