// hero.svg: one continuous board of small tiles. The avatar mosaic lights the
// left of the board, drawn several times finer than the board so the picture
// keeps its detail; the name is spelled in board tiles on the right, and a
// status line under the board carries the role, focus and location.
//
// The board replays on a loop: the portrait scatters in, a field of noise
// over the name resolves into the letters from left to right, the picture
// holds, and the board is swept clean for the next run.

import { WIDTH } from '../theme.mjs';
import { esc, n, panel, prng, share, squaresPath, svgDocument, text, textWidth, turn } from '../svg.mjs';
import { GLYPH_HEIGHT, drawIcon, iconExtent, pixelText, pixelTextWidth } from '../glyphs.mjs';

const PAD = 24;
const PITCH = 7; // distance between tile origins
const TILE = 5.8;
const RADIUS = 1.3;
const GAP = PITCH - TILE;
const COLS = Math.floor((WIDTH - 2 * PAD + GAP) / PITCH);
const HERO_ROWS = 34;

// The portrait fills a HERO_ROWS x HERO_ROWS block of the board, and every
// board tile in it holds SPLIT x SPLIT small tiles: that is what lets an eye
// or a wood grain survive at this size. The small tiles are 2px squares with
// the board's corner proportions; a block of them is slightly wider than the
// board tile underneath, and FINE.shift centers it there.
const SPLIT = 3;
export const PORTRAIT_SIZE = HERO_ROWS * SPLIT; // small tiles per side of the avatar mosaic
const FINE = { pitch: PITCH / SPLIT, tile: 2, radius: 0.5 };
FINE.shift = (TILE - ((SPLIT - 1) * FINE.pitch + FINE.tile)) / 2;
// Small-tile positions snap to a tenth of a pixel, which keeps the path data
// short without a visible change in spacing.
const snapFine = (value) => Math.round(value * 10) / 10;

const PORTRAIT_COL = 2;
const NAME_MARGIN = 3; // empty columns right of the name
const LINE_GAP = 2; // empty rows between the lines of the name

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

/** A soft halo behind lit tiles; the blur scales with the size of the tiles. */
function glowFilter(id, blur) {
  return (
    `<filter id="${id}" x="-5%" y="-10%" width="110%" height="120%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur stdDeviation="${n(blur)}" result="blur"/>` +
    '<feColorMatrix in="blur" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .55 0" result="halo"/>' +
    '<feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
  );
}

export function renderHero(theme, { name, role, focus, location, mosaic }) {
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
  const portraitRow = Math.floor((HERO_ROWS - mosaic.size / SPLIT) / 2);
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
        snapFine(PORTRAIT_COL * PITCH + FINE.shift + x * FINE.pitch),
        snapFine(portraitRow * PITCH + FINE.shift + y * FINE.pitch),
      ]);
      underPortrait.add(`${PORTRAIT_COL + Math.floor(x / SPLIT)},${portraitRow + Math.floor(y / SPLIT)}`);
    }
  }

  // Name: each font pixel becomes a scale x scale block of tiles, resolved
  // from left to right. Mostly the two brightest levels, with a few dimmer
  // tiles so the letters read as mosaic rather than flat fill.
  const lines = nameLines(name);
  const widest = Math.max(...lines.map(pixelTextWidth));
  const available = COLS - (PORTRAIT_COL + HERO_ROWS + 3) - NAME_MARGIN;
  const scale = widest * 2 <= available ? 2 : 1;
  const nameCols = widest * scale;
  const nameRows = lines.length * GLYPH_HEIGHT * scale + (lines.length - 1) * LINE_GAP;
  const nameCol = COLS - NAME_MARGIN - nameCols;
  const nameRow = Math.floor((HERO_ROWS - nameRows) / 2);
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
  for (let row = Math.max(0, nameRow - 1); row <= Math.min(HERO_ROWS - 1, nameRow + nameRows); row++) {
    for (let col = nameCol - 1; col <= Math.min(COLS - 1, nameCol + nameCols); col++) {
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
  for (let row = 0; row < HERO_ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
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

  const boardWidth = COLS * PITCH - GAP;
  const boardHeight = HERO_ROWS * PITCH - GAP;
  const ruleY = Math.round(PAD + boardHeight + 14) + 0.5;
  const baseline = ruleY + 27;
  const height = Math.round(baseline + 19);

  // Location badge, right aligned on the status line.
  const pin = iconExtent('pin', 2, 1.7);
  const badgeWidth = Math.round(12 + pin.width + 7 + textWidth(location, 12, 500) + 13);
  const badgeX = WIDTH - PAD - badgeWidth;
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

  const statusLine = text(
    `<tspan font-size="14" font-weight="600" fill="${theme.ink}">${esc(role)}</tspan>` +
      `<tspan dx="11" dy="-1" font-size="8" fill="${theme.accent}">■</tspan>` +
      `<tspan dx="11" dy="1" font-size="13" fill="${theme.muted}">${esc(focus)}</tspan>`,
    { x: PAD, y: baseline, size: 13, fill: theme.muted },
  );

  // One rule per moment. Tiles leave in the order they came, only faster.
  const moments = (tileGroups) => [...new Set([...tileGroups.values()].map((group) => group.at))].sort((a, b) => a - b);
  const loop = (duration) => `${duration}ms linear infinite`;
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
        return `.z${reached}{animation:z${reached} ${loop(CYCLE)}}@keyframes z${reached}{0%,${share(gone, CYCLE)}{opacity:1}${share(gone + 160, CYCLE)},to{opacity:0}}`;
      })
      .join('') +
    ['za', 'zb']
      .map(
        (name, wave) =>
          `.${name}{animation:${name} ${loop(CYCLE)}}@keyframes ${name}{0%,${share(NOISE.at[wave], CYCLE)}{opacity:0}${share(NOISE.at[wave] + NOISE.fade, CYCLE)},to{opacity:1}}`,
      )
      .join('') +
    '.tw{animation:tw 5s ease-in-out infinite}' +
    '@keyframes tw{0%,100%{opacity:.1}50%{opacity:.95}}';

  const defs =
    `<pattern id="grid" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse">` +
    `<rect width="${TILE}" height="${TILE}" rx="${RADIUS}" fill="${theme.cells[0]}"/></pattern>` +
    (theme.glow ? glowFilter('glow', 2.6) + glowFilter('glow-fine', 0.9) : '');

  const body =
    panel(theme, { w: WIDTH, h: height }) +
    `<g transform="translate(${PAD} ${PAD})">` +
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
    `<line x1="${PAD}" y1="${ruleY}" x2="${WIDTH - PAD}" y2="${ruleY}" stroke="${theme.rule}"/>` +
    statusLine +
    badge;

  return svgDocument({
    width: WIDTH,
    height,
    title: `${name}: ${role}`,
    desc: `A pixel mosaic portrait beside the name ${name} spelled in contribution squares. ${role}. ${focus}. Based in ${location}.`,
    css,
    defs,
    body,
  });
}
