// The footer is a family of SVGs. Links inside an SVG do not work when the
// SVG is embedded as an image, so every contact card is its own file that the
// README wraps in a real link, and footer.svg is the terminal status bar that
// closes the page.

import { WIDTH } from '../theme.mjs';
import { MONO, esc, monoWidth, n, panel, square, svgDocument } from '../svg.mjs';
import { iconCard } from './stack.mjs';

const CARD_GAP = 10;
export const LINK_CARD_HEIGHT = 92;

/**
 * One contact card. The README sets the cards side by side with no space
 * between the images, each `100 / count` percent wide, so the gutters are
 * drawn inside the slices: card `index` is shifted right far enough that the
 * first card starts at the left edge of the row and the last ends at the right.
 */
export function renderLinkCard(theme, { link, index, count }) {
  const sliceWidth = WIDTH / count;
  const cardWidth = (WIDTH - (count - 1) * CARD_GAP) / count;
  const body = iconCard(theme, {
    x: (index * CARD_GAP) / count,
    y: 0,
    width: cardWidth,
    height: LINK_CARD_HEIGHT,
    iconName: link.icon,
    label: link.label,
    tones: theme.iconAccent,
    fill: theme.canvas,
    radius: 10,
  });
  return svgDocument({
    width: sliceWidth,
    height: LINK_CARD_HEIGHT,
    title: link.label,
    desc: `Link to ${link.label}.`,
    body,
  });
}

const HEIGHT = 46;
const BASELINE = 28;
const SIZE = 12;
const CYCLE = 12; // seconds for one replay of the push

/**
 * The status bar replays a push: the command types itself, the two lines of
 * output follow while a row of squares fills like a progress bar, and the
 * cursor rests at the end. With animation off, the finished state shows.
 */
export function renderFooter(theme, { steps }) {
  const [command, progress, done] = steps;
  const promptX = 20;
  const commandX = promptX + monoWidth('$ ', SIZE);
  const commandWidth = monoWidth(command, SIZE);
  const progressX = commandX + commandWidth + 26;
  const doneX = progressX + monoWidth(progress, SIZE) + 26;
  const cursorX = doneX + monoWidth(done, SIZE) + 7;

  // textLength pins every string to the width the layout assumes, so the
  // typing cursor stays on the letters whichever monospace font is installed.
  const mono = (content, x, fill, attrs = '') =>
    `<text x="${n(x)}" y="${BASELINE}" font-family="${MONO}" font-size="${SIZE}" fill="${fill}"` +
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
  const cellsLeft = WIDTH - 20 - (cells * pitch - 3);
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
    panel(theme, { w: WIDTH, h: HEIGHT }) +
    mono('$', promptX, theme.faint) +
    mono(command, commandX, theme.ink, 'class="cmd"') +
    mono(progress, progressX, theme.muted, 'class="o1"') +
    mono(done, doneX, theme.ink, 'class="o2" font-weight="600"') +
    `<rect class="cur" x="${n(cursorX)}" y="16" width="7" height="15" rx="1.5" fill="${theme.accent}"/>` +
    curtain +
    meter;

  return svgDocument({
    width: WIDTH,
    height: HEIGHT,
    title: 'Terminal status bar',
    desc: `$ ${command}. ${progress} ${done}.`,
    css,
    body,
  });
}
