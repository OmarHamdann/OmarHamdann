// about.svg: the career timeline drawn as a commit graph. Refs and short
// hashes sit left of the lane, the milestone title and description right of it.
//
// On a loop: `git log --graph` is typed, the commits print one after another
// while the lane grows down to meet them, the log holds, and it is cleared.

import { WIDTH } from '../theme.mjs';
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

const REF_RIGHT = 138; // right edge of the ref column
const LANE_X = 160; // center of the commit lane
const TEXT_X = 186;
const NODE = 12;
const BODY_SIZE = 13;
const BODY_LEADING = 19;

const COMMAND = 'git log --graph';
const CYCLE = 23000;
const BETWEEN_COMMITS = 420; // ms from one commit printing to the next
const CLEAR = CYCLE - 1300;

// Newer commits burn brighter, like recent days on a contribution graph.
const nodeLevel = (index) => [4, 3, 2][index] ?? 2;

export function renderAbout(theme, { timeline }) {
  let cursor = HEADER_HEIGHT + 32;
  const rows = timeline.map((entry, index) => {
    const lines = wrapText(entry.body, { maxWidth: WIDTH - TEXT_X - 28, size: BODY_SIZE });
    const row = { ...entry, index, y: cursor, lines, hash: shortHash(`${entry.ref} ${entry.title}`) };
    cursor += 30 + lines.length * BODY_LEADING + 18;
    return row;
  });
  const height = cursor - 18 + 4;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const laneLength = last.y - first.y;

  const refs = rows.map((row) => {
      const isHead = /\bHEAD\b/.test(row.ref);
      let ref;
      if (isHead) {
        const width = Math.round(monoWidth(row.ref, 11) + 18);
        ref =
          `<rect x="${n(REF_RIGHT - width + 0.5)}" y="${n(row.y - 10.5)}" width="${width - 1}" height="21" rx="10.5" fill="${theme.card}" stroke="${theme.accent}"/>` +
          text(esc(row.ref), {
            x: REF_RIGHT - width / 2,
            y: row.y + 4,
            size: 11,
            weight: 600,
            fill: theme.accentInk,
            anchor: 'middle',
            mono: true,
          });
      } else {
        ref = text(esc(row.ref), {
          x: REF_RIGHT,
          y: row.y + 4,
          size: 12,
          fill: theme.accentInk,
          anchor: 'end',
          mono: true,
        });
      }
      const hash = text(row.hash, {
        x: REF_RIGHT,
        y: row.y + 24,
        size: 11,
        fill: theme.faint,
        anchor: 'end',
        mono: true,
      });
      return ref + hash;
    });

  const copy = rows.map(
    (row) =>
      text(esc(row.title), { x: TEXT_X, y: row.y + 5, size: 15, weight: 600, fill: theme.ink }) +
      row.lines
        .map((line, index) =>
          text(esc(line), {
            x: TEXT_X,
            y: row.y + 28 + index * BODY_LEADING,
            size: BODY_SIZE,
            fill: theme.muted,
          }),
        )
        .join(''),
  );

  // One group per commit, so its ref, hash, title and text print together.
  const lines = rows.map((row, index) => `<g class="c${index}">${refs[index]}${copy[index]}</g>`).join('');

  const lane = `<line class="lane" x1="${LANE_X}" y1="${n(first.y)}" x2="${LANE_X}" y2="${n(last.y)}" stroke="${theme.line}" stroke-width="2" stroke-dasharray="${n(laneLength)}"/>`;

  // Each node gets a canvas-colored ring so it cuts cleanly through the lane.
  const nodes = rows
    .map((row) => {
      const origin = `transform-origin:${LANE_X}px ${n(row.y)}px`;
      return (
        `<rect class="k${row.index}" style="${origin}" x="${n(LANE_X - NODE / 2)}" y="${n(row.y - NODE / 2)}" width="${NODE}" height="${NODE}" rx="3" ` +
        `fill="${theme.cells[nodeLevel(row.index)]}" stroke="${theme.canvas}" stroke-width="3" paint-order="stroke"/>`
      );
    })
    .join('');

  // While the log holds, HEAD pulses and a spark climbs the lane toward it,
  // from the first commit to the newest. Both exist only in motion.
  const live =
    '<g class="live" opacity="0">' +
    `<rect class="spark" x="${n(LANE_X - 2.5)}" y="${n(last.y - 2.5)}" width="5" height="5" rx="1.5" fill="${theme.accent}"/>` +
    `<rect class="pulse" style="transform-origin:${LANE_X}px ${n(first.y)}px" x="${n(LANE_X - 11)}" y="${n(first.y - 11)}" width="22" height="22" rx="6" stroke="${theme.accent}" stroke-width="1.5"/>` +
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

  const head = header(theme, { w: WIDTH, title: 'about', command: COMMAND, cycle: CYCLE });
  const body =
    panel(theme, { w: WIDTH, h: height }) +
    head.body +
    lane +
    live +
    `<g${theme.glow ? ' filter="url(#glow)"' : ''}>${nodes}</g>` +
    lines;

  return svgDocument({
    width: WIDTH,
    height,
    title: 'About: career timeline as a commit graph',
    desc: rows.map((row) => `${row.ref}: ${row.title}. ${row.body}.`).join(' '),
    css: head.css + css,
    defs,
    body,
  });
}
