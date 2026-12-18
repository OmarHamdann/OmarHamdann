// The footer is a family of SVGs. Links inside an SVG do not work when the
// SVG is embedded as an image, so every contact card is its own file that the
// README wraps in a real link, and footer.svg is the terminal status bar that
// closes the page.

import { MONO, esc, monoWidth, n, panel, share, square, svgDocument, text, turn } from '../svg.mjs';
import { SQUARES, boardDef, markExtent, markParts } from '../marks.mjs';

// `perRow` is how many cards share a row. A wide row holds them all; a narrow
// one would leave each card about 50px on a phone, so there they go three to
// a row and the README makes every picture a third of the column wide.
const LINK = {
  desktop: { perRow: Infinity, gap: 10, height: 104, corner: 10, pitch: 3, top: 13, labelGap: 9, labelSize: 12.5, labelWeight: 600 },
  phone: { perRow: 3, gap: 8, height: 100, corner: 10, pitch: 3, top: 12, labelGap: 8, labelSize: 12.5, labelWeight: 600 },
};

/** How many contact cards share a row in this layout. */
export const linksPerRow = (layout, count) => Math.min(count, LINK[layout.id].perRow);

const LINK_CYCLE = 16000;
const LINK_RIPPLES = [5500, 10500]; // when the row's two ripples set off
const LINK_BUMP = 520;

/**
 * One contact card. The README sets the cards side by side with no space
 * between the images, each an equal share of the row wide, so the gutters are
 * drawn inside the slices: a card is shifted right far enough that the first
 * card of a row starts at its left edge and the last ends at its right.
 *
 * Each card is its own file with its own clock; they load together, so the
 * marks light up along the row one after another, hold while a ripple passes
 * from card to card, and go dark for a beat. The label stays readable.
 */
export function renderLinkCard(theme, layout, { link, index, count }) {
  const g = LINK[layout.id];
  const perRow = linksPerRow(layout, count);
  const sliceWidth = layout.width / perRow;
  const cardWidth = (layout.width - (perRow - 1) * g.gap) / perRow;
  const x = ((index % perRow) * g.gap) / perRow;
  const board = markExtent(g.pitch);
  const centerX = x + cardWidth / 2;
  const centerY = g.top + board / 2;
  const parts = markParts(theme, link.icon, { pitch: g.pitch, fallback: link.label });

  // The second pass of the ripple shares the first one's keyframes.
  const first = LINK_RIPPLES[0] + index * 130;
  const second = LINK_RIPPLES[1] - LINK_RIPPLES[0];
  const css =
    turn('m', LINK_CYCLE, {
      show: 300 + index * 160,
      enter: 420,
      hide: LINK_CYCLE - 1100 + index * 60,
      exit: 180,
      off: 'opacity:0;transform:scale(.4)',
      on: 'opacity:1;transform:none',
      ease: 'cubic-bezier(.2,.8,.3,1.3)',
    }) +
    `.rp{animation:rp ${LINK_CYCLE}ms ease-in-out ${first}ms infinite}` +
    `@keyframes rp{0%,${share(LINK_BUMP, LINK_CYCLE)},${share(second, LINK_CYCLE)},${share(second + LINK_BUMP, LINK_CYCLE)},to{transform:none}` +
    `${share(LINK_BUMP * 0.4, LINK_CYCLE)},${share(second + LINK_BUMP * 0.4, LINK_CYCLE)}{transform:scale(1.14)}}`;

  const body =
    `<rect x="${n(x + 0.5)}" y=".5" width="${n(cardWidth - 1)}" height="${g.height - 1}" rx="${g.corner}" fill="${theme.canvas}" stroke="${theme.line}"/>` +
    `<g transform="translate(${n(centerX)} ${n(centerY)})" ${SQUARES}>` +
    parts.board +
    `<g class="m"><g class="rp">${parts.lit}</g></g>` +
    '</g>' +
    text(esc(link.label), {
      x: centerX,
      y: g.top + board + g.labelGap + g.labelSize * 0.82,
      size: g.labelSize,
      weight: g.labelWeight,
      fill: theme.ink,
      anchor: 'middle',
    });

  return svgDocument({
    width: sliceWidth,
    height: g.height,
    title: link.label,
    desc: `Link to ${link.label}.`,
    css,
    defs: boardDef(theme),
    body,
  });
}

// A wide bar runs the command and its output along one line; a narrow bar
// gives each of the three its own line, `leading` apart.
const BAR = {
  desktop: { inset: 20, height: 46 },
  phone: { inset: 16, height: 82, leading: 19 },
};
const BASELINE = 28; // of the command
const SIZE = 12;
const CYCLE = 12; // seconds for one replay of the push

/**
 * The status bar replays a push: the command types itself, the two lines of
 * output follow while a row of squares fills like a progress bar, and the
 * cursor rests at the end. With animation off, the finished state shows.
 */
export function renderFooter(theme, layout, { steps }) {
  const g = BAR[layout.id];
  const [command, progress, done] = steps;
  const promptX = g.inset;
  const commandX = promptX + monoWidth('$ ', SIZE);
  const commandWidth = monoWidth(command, SIZE);
  const progressX = g.leading ? promptX : commandX + commandWidth + 26;
  const progressY = BASELINE + (g.leading ?? 0);
  const doneX = g.leading ? promptX : progressX + monoWidth(progress, SIZE) + 26;
  const doneY = BASELINE + 2 * (g.leading ?? 0);
  const cursorX = doneX + monoWidth(done, SIZE) + 7;

  // textLength pins every string to the width the layout assumes, so the
  // typing cursor stays on the letters whichever monospace font is installed.
  const mono = (content, x, y, fill, attrs = '') =>
    `<text x="${n(x)}" y="${y}" font-family="${MONO}" font-size="${SIZE}" fill="${fill}"` +
    (content.length > 1 ? ` textLength="${n(monoWidth(content, SIZE))}"` : '') +
    `${attrs ? ` ${attrs}` : ''}>${esc(content)}</text>`;

  // Typing: a canvas-colored curtain, led by a cursor block, steps to the right.
  const curtain =
    `<g class="type" opacity="0">` +
    `<rect x="${n(commandX - 1)}" y="12" width="${n(commandWidth + 12)}" height="22" fill="${theme.canvas}"/>` +
    `<rect x="${n(commandX)}" y="16" width="7" height="15" rx="1.5" fill="${theme.accent}"/>` +
    '</g>';

  // Progress squares on the right, lit one after another while objects "write".
  const cells = 10;
  const pitch = 11;
  const cellsLeft = layout.width - g.inset - (cells * pitch - 3);
  const startAt = 18.5; // percent of the cycle
  const endAt = 25.5;
  let cellCss = '';
  const meter = Array.from({ length: cells }, (_, index) => {
    const x = cellsLeft + index * pitch;
    const at = startAt + ((endAt - startAt) * index) / (cells - 1);
    cellCss += `.p${index}{animation:p${index} ${CYCLE}s linear infinite}@keyframes p${index}{0%,${n(at)}%{opacity:0}${n(at + 0.4)}%,96%{opacity:1}100%{opacity:0}}`;
    const level = 1 + Math.floor((index * 4) / cells);
    return square(x, BASELINE - 8.5, 8, theme.cells[0]) + square(x, BASELINE - 8.5, 8, theme.cells[level], { attrs: `class="p${index}"` });
  }).join('');

  const css =
    `.cmd{animation:cmd ${CYCLE}s linear infinite}@keyframes cmd{0%,96%{opacity:1}99%,100%{opacity:0}}` +
    `.type{animation:type ${CYCLE}s linear infinite}` +
    `@keyframes type{0%{opacity:1;transform:translateX(0)}2.5%{opacity:1;transform:translateX(0);animation-timing-function:steps(${command.length},end)}` +
    `15.8%{opacity:1;transform:translateX(${n(commandWidth)}px)}17.9%{opacity:1;transform:translateX(${n(commandWidth)}px)}18%,100%{opacity:0;transform:translateX(${n(commandWidth)}px)}}` +
    `.o1{animation:o1 ${CYCLE}s linear infinite}@keyframes o1{0%,18.4%{opacity:0}18.5%,96%{opacity:1}100%{opacity:0}}` +
    `.o2{animation:o2 ${CYCLE}s linear infinite}@keyframes o2{0%,26.4%{opacity:0}26.5%,96%{opacity:1}100%{opacity:0}}` +
    `.cur{animation:show ${CYCLE}s steps(1) infinite,blink 1.06s steps(1) infinite}` +
    '@keyframes show{0%,26.4%{visibility:hidden}26.5%,96%{visibility:visible}96.1%,100%{visibility:hidden}}' +
    '@keyframes blink{50%{opacity:0}}' +
    cellCss;

  const body =
    panel(theme, { w: layout.width, h: g.height }) +
    mono('$', promptX, BASELINE, theme.faint) +
    mono(command, commandX, BASELINE, theme.ink, 'class="cmd"') +
    mono(progress, progressX, progressY, theme.muted, 'class="o1"') +
    mono(done, doneX, doneY, theme.ink, 'class="o2" font-weight="600"') +
    `<rect class="cur" x="${n(cursorX)}" y="${doneY - 12}" width="7" height="15" rx="1.5" fill="${theme.accent}"/>` +
    curtain +
    meter;

  return svgDocument({
    width: layout.width,
    height: g.height,
    title: 'Terminal status bar',
    desc: `$ ${command}. ${progress} ${done}.`,
    css,
    body,
  });
}
