// stack.svg: every technology as a small board of squares with its mark lit
// on it. The group the profile leads with is set in larger boards. A wide
// card has room for eight of those in a row and ten of the regular ones; a
// narrow card for four and five.
//
// On a loop: the command is typed, the marks light up one after another in
// reading order and the count lands, the grid holds while a ripple runs
// through it twice, and the marks go dark again. The boards and the group
// names never leave.

import { HEADER_HEIGHT, esc, fitText, header, n, panel, share, svgDocument, text, textWidth, turn, typed } from '../svg.mjs';
import { SQUARES, boardDef, markExtent, markParts } from '../marks.mjs';

// `inset` is where the captions start and `side` the space beside the grid.
// `sizes` is how a group is set: `size: 'large'` in the config picks the
// first one.
const GEOMETRY = {
  // Whole-pixel pitches keep the squares even on standard-density screens.
  desktop: {
    inset: 20,
    side: 20,
    sizes: {
      large: { columns: 8, pitch: 4, label: 11.5, leading: 14.5 },
      regular: { columns: 10, pitch: 3, label: 10.5, leading: 13 },
    },
  },
  // A narrow card is scaled to its screen, so nothing lands on whole pixels
  // there and the pitches are free to fill the columns.
  phone: {
    inset: 16,
    side: 12,
    sizes: {
      large: { columns: 4, pitch: 3.2, label: 11.5, leading: 14.5 },
      regular: { columns: 5, pitch: 2.6, label: 10.5, leading: 13 },
    },
  },
};
const BOTTOM = 18;
const LABEL_WEIGHT = 500;
const LABEL_GAP = 8; // from a board to its label
const LABEL_CLEARANCE = 4; // the least space between two neighboring labels
const ROW_GAP = 16; // from a label to the next row of boards
const CAPTION = { size: 12.5, above: 27, below: 14 };

const COMMAND = 'ls ~/stack | wc -l';
const CYCLE = 19000;
const CLEAR = CYCLE - 1300;
const MARK_EVERY = 40; // ms between marks while the grid builds
const RIPPLES = [6500, 11500]; // when the two ripples set off, both inside the hold
const RIPPLE_TRAVEL = { across: 800, down: 700 }; // ms a ripple takes to cross the grid
const BUMP = 520; // ms a mark takes to rise and settle as a ripple passes

/** One line when the label fits, otherwise the two lines of the most even width. */
function labelLines(label, { maxWidth, size }) {
  const width = (line) => textWidth(line, size, LABEL_WEIGHT);
  if (width(label) <= maxWidth) return [label];
  const words = label.split(/\s+/);
  let best = null;
  for (let cut = 1; cut < words.length; cut++) {
    const pair = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
    const widest = Math.max(...pair.map(width));
    if (!best || widest < best.widest) best = { pair, widest };
  }
  return (best ? best.pair : [label]).map((line) => fitText(line, { maxWidth, size, weight: LABEL_WEIGHT }));
}

export function renderStack(theme, layout, { groups }) {
  const g = GEOMETRY[layout.id];
  const width = layout.width;

  // Lay the groups out from the header down: a caption line, then the rows.
  // A row is as tall as its longest label needs.
  let cursor = HEADER_HEIGHT;
  let count = 0;
  const blocks = groups.map((group) => {
    const size = g.sizes[group.size] ?? g.sizes.regular;
    const cell = (width - 2 * g.side) / size.columns;
    const board = markExtent(size.pitch);
    const labels = group.items.map((item) => labelLines(item.name, { maxWidth: cell - LABEL_CLEARANCE, size: size.label }));
    const rows = Math.ceil(group.items.length / size.columns);
    const captionBaseline = cursor + CAPTION.above;
    const top = captionBaseline + CAPTION.below;
    const rowTops = [];
    let linesAbove = 0;
    for (let row = 0; row < rows; row++) {
      rowTops.push(top + row * (board + LABEL_GAP + ROW_GAP) + linesAbove * size.leading);
      linesAbove += Math.max(1, ...labels.slice(row * size.columns, (row + 1) * size.columns).map((lines) => lines.length));
    }
    cursor = top + rows * (board + LABEL_GAP) + Math.max(0, rows - 1) * ROW_GAP + linesAbove * size.leading;
    const items = group.items.map((item, index) => ({
      ...item,
      index: count + index,
      lines: labels[index],
      x: g.side + cell * ((index % size.columns) + 0.5),
      y: rowTops[Math.floor(index / size.columns)] + board / 2,
    }));
    count += items.length;
    return { group, size, board, captionBaseline, items };
  });
  const height = cursor + BOTTOM;

  const captions = blocks
    .map(({ group, captionBaseline }) => {
      const total = String(group.items.length);
      const label =
        `<tspan fill="${theme.ink}" font-weight="600">${esc(group.name)}</tspan>` +
        `<tspan dx="8" fill="${theme.faint}">${total}</tspan>`;
      const ruleLeft = g.inset + textWidth(group.name, CAPTION.size, 600) + 8 + textWidth(total, CAPTION.size) + 14;
      const ruleY = n(Math.round(captionBaseline - 4) + 0.5);
      return (
        text(label, { x: g.inset, y: captionBaseline, size: CAPTION.size, fill: theme.muted }) +
        `<line x1="${n(ruleLeft)}" y1="${ruleY}" x2="${width - g.inset}" y2="${ruleY}" stroke="${theme.rule}"/>`
      );
    })
    .join('');

  // Every item sits in a group of its own with the board's center at (0, 0),
  // so the mark scales about its own middle with no origin to state.
  const start = typed(COMMAND);
  let css = '';
  const grid = blocks
    .map(({ size, board, items }) => {
      const labelTop = board / 2 + LABEL_GAP + size.label * 0.82;
      const marks = items
        .map((item) => {
          const parts = markParts(theme, item.icon, { pitch: size.pitch, fallback: item.name });
          const delay = RIPPLES[0] + Math.round(((item.x / width) * RIPPLE_TRAVEL.across + (item.y / height) * RIPPLE_TRAVEL.down) / 10) * 10;
          css += turn(`k${item.index}`, CYCLE, {
            show: start + item.index * MARK_EVERY,
            enter: 420,
            hide: CLEAR + item.index * 8,
            exit: 180,
            off: 'opacity:0;transform:scale(.4)',
            on: 'opacity:1;transform:none',
            ease: 'cubic-bezier(.2,.8,.3,1.3)',
          });
          return (
            `<g transform="translate(${n(item.x)} ${n(item.y)})">` +
            parts.board +
            `<g class="k${item.index}">` +
            `<g class="rp" style="animation-delay:${delay}ms">${parts.lit}</g>` +
            item.lines
              .map((line, row) => `<text y="${n(labelTop + row * size.leading)}" fill="${theme.ink}">${esc(line)}</text>`)
              .join('') +
            '</g></g>'
          );
        })
        .join('');
      return `<g font-size="${size.label}" font-weight="${LABEL_WEIGHT}" text-anchor="middle">${marks}</g>`;
    })
    .join('');

  // The ripple: one bump per pass, each mark starting a little after its
  // neighbors up and to the left. It rests between passes.
  const second = RIPPLES[1] - RIPPLES[0];
  css +=
    `.rp{animation:rp ${CYCLE}ms ease-in-out infinite}` +
    `@keyframes rp{0%,${share(BUMP, CYCLE)},${share(second, CYCLE)},${share(second + BUMP, CYCLE)},to{transform:none}` +
    `${share(BUMP * 0.4, CYCLE)},${share(second + BUMP * 0.4, CYCLE)}{transform:scale(1.14)}}`;

  const head = header(theme, {
    w: width,
    title: 'stack',
    command: COMMAND,
    output: count,
    cycle: CYCLE,
    outputTurn: { show: start + count * MARK_EVERY + 120, enter: 320, hide: CLEAR, exit: 160 },
    inset: g.inset,
  });

  const body = panel(theme, { w: width, h: height }) + head.body + captions + `<g ${SQUARES}>${grid}</g>`;

  return svgDocument({
    width,
    height,
    title: `Stack: ${count} technologies`,
    desc: groups.map((group) => `${group.name}: ${group.items.map((item) => item.name).join(', ')}.`).join(' '),
    css: head.css + css,
    defs: boardDef(theme),
    body,
  });
}
