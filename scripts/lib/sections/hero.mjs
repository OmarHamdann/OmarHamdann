// hero.svg: one continuous board of small tiles. The avatar mosaic lights the
// left of the board, the name is spelled in the same tiles on the right, and
// a status line under the board carries the role, focus and location.

import { WIDTH } from '../theme.mjs';
import { esc, n, panel, prng, squaresPath, svgDocument, text, textWidth } from '../svg.mjs';
import { GLYPH_HEIGHT, drawIcon, iconExtent, pixelText, pixelTextWidth } from '../glyphs.mjs';

const PAD = 24;
const PITCH = 7; // distance between tile origins
const TILE = 5.8;
const RADIUS = 1.3;
const GAP = PITCH - TILE;
const COLS = Math.floor((WIDTH - 2 * PAD + GAP) / PITCH);
export const HERO_ROWS = 34; // the avatar mosaic is HERO_ROWS x HERO_ROWS tiles

const PORTRAIT_COL = 2;
const NAME_MARGIN = 3; // empty columns right of the name
const LINE_GAP = 2; // empty rows between the lines of the name
const STEP = 40; // animation delays snap to this many ms so tiles share paths

/** Splits a name into at most two lines: first word, then everything else. */
function nameLines(name) {
  const words = name.toUpperCase().trim().split(/\s+/);
  return words.length > 2 ? [words[0], words.slice(1).join(' ')] : words;
}

export function renderHero(theme, { name, role, focus, location, mosaic }) {
  const random = prng(0x5eed);
  const lit = new Map(); // "col,row" -> { col, row, level, delay }
  const light = (col, row, level, delay) => {
    lit.set(`${col},${row}`, { col, row, level, delay: Math.round(delay / STEP) * STEP });
  };

  // Portrait: tiles appear from the center of the face outwards.
  const portraitRow = Math.floor((HERO_ROWS - mosaic.size) / 2);
  const center = (mosaic.size - 1) / 2;
  for (let y = 0; y < mosaic.size; y++) {
    for (let x = 0; x < mosaic.size; x++) {
      const rank = mosaic.rank[y * mosaic.size + x];
      if (!rank) continue;
      const distance = Math.hypot(x - center, y - center) / (mosaic.size * 0.71);
      light(PORTRAIT_COL + x, portraitRow + y, theme.mosaicLevels[rank], 80 + distance * 900 + random() * 160);
    }
  }

  // Name: each font pixel becomes a scale x scale block of tiles, written in
  // from left to right. Mostly the two brightest levels, with a few dimmer
  // tiles so the letters read as mosaic rather than flat fill.
  const lines = nameLines(name);
  const widest = Math.max(...lines.map(pixelTextWidth));
  const available = COLS - (PORTRAIT_COL + mosaic.size + 3) - NAME_MARGIN;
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
          light(col, top + py * scale + dy, level, 450 + ((col - nameCol) / nameCols) * 1100 + random() * 140);
        }
      }
    }
  });

  // Ambient tiles: a sparse scatter of the dimmest level in the empty parts of
  // the board, kept two tiles clear of anything lit. A few of them twinkle.
  const ambient = [];
  for (let row = 0; row < HERO_ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (random() >= 0.014) continue;
      let clear = true;
      for (let dy = -2; dy <= 2 && clear; dy++) {
        for (let dx = -2; dx <= 2 && clear; dx++) clear = !lit.has(`${col + dx},${row + dy}`);
      }
      if (clear) ambient.push([col * PITCH, row * PITCH]);
    }
  }
  const twinkles = ambient.filter((_, index) => index % 3 === 0).slice(0, 14);
  const still = ambient.filter((cell) => !twinkles.includes(cell));

  // One path per (level, delay) pair keeps the element count low.
  const groups = new Map();
  for (const { col, row, level, delay } of lit.values()) {
    const key = `${level}|${delay}`;
    if (!groups.has(key)) groups.set(key, { level, delay, cells: [] });
    groups.get(key).cells.push([col * PITCH, row * PITCH]);
  }
  const litMarkup = [1, 2, 3, 4]
    .map((level) => {
      const paths = [...groups.values()]
        .filter((group) => group.level === level)
        .sort((a, b) => a.delay - b.delay)
        .map(
          (group) =>
            `<path class="b" style="animation-delay:${group.delay}ms" d="${squaresPath(group.cells, TILE, RADIUS)}"/>`,
        )
        .join('');
      return paths ? `<g fill="${theme.cells[level]}" stroke="${theme.cells[level]}">${paths}</g>` : '';
    })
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

  const css =
    '.b{animation:b .6s cubic-bezier(.2,.7,.2,1) both}' +
    '@keyframes b{from{opacity:0;stroke-width:0}}' +
    '.tw{animation:tw 5s ease-in-out infinite}' +
    '@keyframes tw{0%,100%{opacity:.1}50%{opacity:.95}}';

  const defs =
    `<pattern id="grid" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse">` +
    `<rect width="${TILE}" height="${TILE}" rx="${RADIUS}" fill="${theme.cells[0]}"/></pattern>` +
    (theme.glow
      ? '<filter id="glow" x="-5%" y="-10%" width="110%" height="120%" color-interpolation-filters="sRGB">' +
        '<feGaussianBlur stdDeviation="2.6" result="blur"/>' +
        '<feColorMatrix in="blur" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .55 0" result="halo"/>' +
        '<feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
      : '');

  const body =
    panel(theme, { w: WIDTH, h: height }) +
    `<g transform="translate(${PAD} ${PAD})">` +
    `<rect width="${n(boardWidth)}" height="${n(boardHeight)}" fill="url(#grid)"/>` +
    `<g stroke-width="${n(2 * RADIUS)}" stroke-linejoin="round">` +
    (still.length
      ? `<path d="${squaresPath(still, TILE, RADIUS)}" fill="${theme.cells[1]}" stroke="${theme.cells[1]}"/>`
      : '') +
    `<g${theme.glow ? ' filter="url(#glow)"' : ''}>${litMarkup}</g>` +
    '</g>' +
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
