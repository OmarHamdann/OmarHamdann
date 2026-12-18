// about.svg: the career timeline drawn as a commit graph. On a wide card the
// refs and short hashes sit left of the lane, the milestone title and
// description right of it; on a narrow card the lane runs down the left edge
// and each commit's ref and hash get a line of their own above its title.
//
// On a loop: `git log --graph` is typed, the commits print one after another
// while the lane grows down to meet them, the log holds, and it is cleared.

import {
  HEADER_HEIGHT,
  esc,
  header,
  monoWidth,
  n,
  panel,
  shortHash,
  svgDocument,
  text,
  turn,
  typed,
  wrapText,
} from '../svg.mjs';

// `lane` is the center of the commit lane and `text` the left edge of the
// copy. With `refRight` the refs are set in a column that ends there;
// without it they go above the title. The other distances run down a commit,
// from baseline to baseline: `titleAt` from the commit's node to its title,
// `bodyAfter` from the title to the text, `rowAfter` from the text to the
// next node, and `bottom` from the last line to the card's edge.
const GEOMETRY = {
  desktop: { inset: 20, lane: 160, text: 186, right: 28, refRight: 138, title: 15, titleAt: 5, bodyAfter: 23, rowAfter: 39, bottom: 25 },
  phone: { inset: 16, lane: 23, text: 43, right: 16, title: 14.5, titleAt: 29, bodyAfter: 22, rowAfter: 34, bottom: 22 },
};
const NODE = 12;
const TITLE_LEADING = 20;
const BODY_SIZE = 13;
const BODY_LEADING = 19;

const COMMAND = 'git log --graph';
const CYCLE = 23000;
const BETWEEN_COMMITS = 420; // ms from one commit printing to the next
const CLEAR = CYCLE - 1300;

// Newer commits burn brighter, like recent days on a contribution graph.
const nodeLevel = (index) => [4, 3, 2][index] ?? 2;

export function renderAbout(theme, layout, { timeline }) {
  const g = GEOMETRY[layout.id];
  const width = layout.width;
  const copyWidth = width - g.text - g.right;
  const inColumn = g.refRight !== undefined;

  // Lay the commits out from the header down. `y` is the middle of a commit's node.
  let cursor = HEADER_HEIGHT + 32;
  let height = cursor;
  const rows = timeline.map((entry, index) => {
    const y = cursor;
    const titles = wrapText(entry.title, { maxWidth: copyWidth, size: g.title, weight: 600 });
    const lines = wrapText(entry.body, { maxWidth: copyWidth, size: BODY_SIZE });
    const bodyAt = y + g.titleAt + (titles.length - 1) * TITLE_LEADING + g.bodyAfter;
    const lastLine = bodyAt + (lines.length - 1) * BODY_LEADING;
    cursor = lastLine + g.rowAfter;
    height = lastLine + g.bottom;
    return { ...entry, index, y, titles, lines, bodyAt, hash: shortHash(`${entry.ref} ${entry.title}`) };
  });
  const first = rows[0];
  const last = rows[rows.length - 1];
  const laneLength = last.y - first.y;

  // The ref and the hash: right aligned in their column, or in a line that
  // starts where the copy does, the hash after the ref.
  const refs = rows.map((row) => {
      const isHead = /\bHEAD\b/.test(row.ref);
      const pillWidth = Math.round(monoWidth(row.ref, 11) + 18);
      let ref;
      if (isHead) {
        const left = inColumn ? g.refRight - pillWidth : g.text;
        ref =
          `<rect x="${n(left + 0.5)}" y="${n(row.y - 10.5)}" width="${pillWidth - 1}" height="21" rx="10.5" fill="${theme.card}" stroke="${theme.accent}"/>` +
          text(esc(row.ref), {
            x: left + pillWidth / 2,
            y: row.y + 4,
            size: 11,
            weight: 600,
            fill: theme.accentInk,
            anchor: 'middle',
            mono: true,
          });
      } else {
        ref = text(esc(row.ref), {
          x: inColumn ? g.refRight : g.text,
          y: row.y + 4,
          size: 12,
          fill: theme.accentInk,
          anchor: inColumn ? 'end' : undefined,
          mono: true,
        });
      }
      const hash = text(row.hash, {
        x: inColumn ? g.refRight : g.text + (isHead ? pillWidth : monoWidth(row.ref, 12)) + 10,
        y: row.y + (inColumn ? 24 : 4),
        size: 11,
        fill: theme.faint,
        anchor: inColumn ? 'end' : undefined,
        mono: true,
      });
      return ref + hash;
    });

  const copy = rows.map(
    (row) =>
      row.titles
        .map((line, index) =>
          text(esc(line), { x: g.text, y: row.y + g.titleAt + index * TITLE_LEADING, size: g.title, weight: 600, fill: theme.ink }),
        )
        .join('') +
      row.lines
        .map((line, index) =>
          text(esc(line), {
            x: g.text,
            y: row.bodyAt + index * BODY_LEADING,
            size: BODY_SIZE,
            fill: theme.muted,
          }),
        )
        .join(''),
  );

  // One group per commit, so its ref, hash, title and text print together.
  const lines = rows.map((row, index) => `<g class="c${index}">${refs[index]}${copy[index]}</g>`).join('');

  const lane = `<line class="lane" x1="${g.lane}" y1="${n(first.y)}" x2="${g.lane}" y2="${n(last.y)}" stroke="${theme.line}" stroke-width="2" stroke-dasharray="${n(laneLength)}"/>`;

  // Each node gets a canvas-colored ring so it cuts cleanly through the lane.
  const nodes = rows
    .map((row) => {
      const origin = `transform-origin:${g.lane}px ${n(row.y)}px`;
      return (
        `<rect class="k${row.index}" style="${origin}" x="${n(g.lane - NODE / 2)}" y="${n(row.y - NODE / 2)}" width="${NODE}" height="${NODE}" rx="3" ` +
        `fill="${theme.cells[nodeLevel(row.index)]}" stroke="${theme.canvas}" stroke-width="3" paint-order="stroke"/>`
      );
    })
    .join('');

  // While the log holds, HEAD pulses and a spark climbs the lane toward it,
  // from the first commit to the newest. Both exist only in motion.
  const live =
    '<g class="live" opacity="0">' +
    `<rect class="spark" x="${n(g.lane - 2.5)}" y="${n(last.y - 2.5)}" width="5" height="5" rx="1.5" fill="${theme.accent}"/>` +
    `<rect class="pulse" style="transform-origin:${g.lane}px ${n(first.y)}px" x="${n(g.lane - 11)}" y="${n(first.y - 11)}" width="22" height="22" rx="6" stroke="${theme.accent}" stroke-width="1.5"/>` +
    '</g>';

  const start = typed(COMMAND);
  const printed = (index) => start + index * BETWEEN_COMMITS;
  const settled = printed(rows.length - 1) + 500;
  const css =
    turn('lane', CYCLE, {
      show: start,
      enter: settled - start - 200,
      hide: CLEAR,
      exit: 320,
      off: `stroke-dashoffset:${n(laneLength)}`,
      on: 'stroke-dashoffset:0',
      ease: 'linear',
    }) +
    rows
      .map((row) => {
        const moment = { show: printed(row.index), hide: CLEAR + row.index * 80, exit: 180 };
        return (
          turn(`c${row.index}`, CYCLE, { ...moment, enter: 380, off: 'opacity:0;transform:translateX(-8px)', on: 'opacity:1;transform:none' }) +
          turn(`k${row.index}`, CYCLE, { ...moment, enter: 480, off: 'opacity:0;transform:scale(.2)', on: 'opacity:1;transform:scale(1)', ease: 'cubic-bezier(.2,.8,.3,1.3)' })
        );
      })
      .join('') +
    turn('live', CYCLE, { show: settled + 300, enter: 500, hide: CLEAR - 400, exit: 300 }) +
    '.pulse{animation:pulse 2.8s ease-out infinite}@keyframes pulse{0%{opacity:.8;transform:scale(.55)}70%,100%{opacity:0;transform:scale(1.2)}}' +
    `.spark{animation:spark 5.2s cubic-bezier(.45,0,.3,1) infinite}@keyframes spark{0%{opacity:0;transform:none}8%,62%{opacity:.95}70%,to{opacity:0;transform:translateY(${n(-laneLength)}px)}}`;

  const defs = theme.glow
    ? '<filter id="glow" x="-200%" y="-20%" width="500%" height="140%" color-interpolation-filters="sRGB">' +
      '<feGaussianBlur stdDeviation="3.2" result="blur"/>' +
      '<feColorMatrix in="blur" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .7 0" result="halo"/>' +
      '<feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
    : '';

  const head = header(theme, { w: width, title: 'about', command: COMMAND, cycle: CYCLE, inset: g.inset });
  const body =
    panel(theme, { w: width, h: height }) +
    head.body +
    lane +
    live +
    `<g${theme.glow ? ' filter="url(#glow)"' : ''}>${nodes}</g>` +
    lines;

  return svgDocument({
    width,
    height,
    title: 'About: career timeline as a commit graph',
    desc: rows.map((row) => `${row.ref}: ${row.title}. ${row.body}.`).join(' '),
    css: head.css + css,
    defs,
    body,
  });
}
