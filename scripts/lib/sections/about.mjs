// about.svg: the career timeline drawn as a commit graph. Refs and short
// hashes sit left of the lane, the milestone title and description right of it.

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
  wrapText,
} from '../svg.mjs';

const REF_RIGHT = 138; // right edge of the ref column
const LANE_X = 160; // center of the commit lane
const TEXT_X = 186;
const NODE = 12;
const BODY_SIZE = 13;
const BODY_LEADING = 19;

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

  const refs = rows
    .map((row) => {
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
    })
    .join('');

  const copy = rows
    .map(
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
    )
    .join('');

  const lane = `<line class="lane" x1="${LANE_X}" y1="${n(first.y)}" x2="${LANE_X}" y2="${n(last.y)}" stroke="${theme.line}" stroke-width="2" stroke-dasharray="${n(laneLength)}"/>`;

  // Each node gets a canvas-colored ring so it cuts cleanly through the lane.
  const nodes = rows
    .map((row) => {
      const origin = `transform-origin:${LANE_X}px ${n(row.y)}px`;
      return (
        `<rect class="node" style="${origin};animation-delay:${200 + row.index * 180}ms" x="${n(LANE_X - NODE / 2)}" y="${n(row.y - NODE / 2)}" width="${NODE}" height="${NODE}" rx="3" ` +
        `fill="${theme.cells[nodeLevel(row.index)]}" stroke="${theme.canvas}" stroke-width="3" paint-order="stroke"/>`
      );
    })
    .join('');

  const pulse = `<rect class="pulse" style="transform-origin:${LANE_X}px ${n(first.y)}px" x="${n(LANE_X - 11)}" y="${n(first.y - 11)}" width="22" height="22" rx="6" stroke="${theme.accent}" stroke-width="1.5" opacity="0"/>`;

  const css =
    `.lane{animation:lane .9s ease-out both}@keyframes lane{from{stroke-dashoffset:${n(laneLength)}}}` +
    '.node{animation:node .5s cubic-bezier(.2,.8,.3,1.3) both}@keyframes node{from{opacity:0;transform:scale(.2)}}' +
    '.pulse{animation:pulse 2.8s ease-out 1.2s infinite}@keyframes pulse{0%{opacity:.8;transform:scale(.55)}70%,100%{opacity:0;transform:scale(1.2)}}';

  const defs = theme.glow
    ? '<filter id="glow" x="-200%" y="-20%" width="500%" height="140%" color-interpolation-filters="sRGB">' +
      '<feGaussianBlur stdDeviation="3.2" result="blur"/>' +
      '<feColorMatrix in="blur" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .7 0" result="halo"/>' +
      '<feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
    : '';

  const body =
    panel(theme, { w: WIDTH, h: height }) +
    header(theme, { w: WIDTH, title: 'about', command: 'git log --graph' }) +
    lane +
    `<g${theme.glow ? ' filter="url(#glow)"' : ''}>${nodes}</g>` +
    pulse +
    refs +
    copy;

  return svgDocument({
    width: WIDTH,
    height,
    title: 'About: career timeline as a commit graph',
    desc: rows.map((row) => `${row.ref}: ${row.title}. ${row.body}.`).join(' '),
    css,
    defs,
    body,
  });
}
