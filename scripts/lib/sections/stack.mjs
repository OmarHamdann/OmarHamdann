// stack.svg: one balanced grid of technology cards. Icon color says which
// group a card belongs to (see the legend row), so the grid stays even
// whatever the group sizes are.

import { WIDTH } from '../theme.mjs';
import { HEADER_HEIGHT, esc, header, n, panel, square, svgDocument, text, textWidth, wrapText } from '../svg.mjs';
import { drawIcon, iconExtent } from '../glyphs.mjs';

const COLUMNS = 6;
const SIDE = 20;
const GAP = 10;
const CARD_HEIGHT = 100;
// Whole-pixel pitch keeps the icon tiles crisp on standard-density screens.
const ICON = { pitch: 5, size: 4.2, radius: 1 };
const ICON_TOP = 16;
const LABEL_SIZE = 12.5;
const LABEL_LEADING = 15;

/**
 * A card with a pixel icon over a centered label of one or two lines. Shared
 * by the stack grid and the footer link cards. The label block is centered in
 * the space under the icon, whatever the card height.
 */
export function iconCard(theme, { x, y, width, height, iconName, label, tones, fill, radius = 8, iconClass = '', iconStyle = '' }) {
  const extent = iconExtent(iconName, ICON.pitch, ICON.size);
  const iconX = x + (width - extent.width) / 2;
  const iconY = y + ICON_TOP;
  const lines = wrapText(label, { maxWidth: width - 14, size: LABEL_SIZE, weight: 600, maxLines: 2 });
  const labelTop = iconY + extent.height;
  const labelMiddle = labelTop + (y + height - labelTop) / 2 - 1;
  const firstBaseline = labelMiddle - ((lines.length - 1) * LABEL_LEADING) / 2 + LABEL_SIZE * 0.35;
  const origin = `transform-origin:${n(iconX + extent.width / 2)}px ${n(iconY + extent.height / 2)}px`;
  return (
    `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(width - 1)}" height="${n(height - 1)}" rx="${radius}" fill="${fill}" stroke="${theme.line}"/>` +
    `<g${iconClass ? ` class="${iconClass}" style="${origin};${iconStyle}"` : ''}>` +
    drawIcon(iconName, { x: iconX, y: iconY, ...ICON, tones }) +
    '</g>' +
    lines
      .map((line, index) =>
        text(esc(line), {
          x: x + width / 2,
          y: firstBaseline + index * LABEL_LEADING,
          size: LABEL_SIZE,
          weight: 600,
          fill: theme.ink,
          anchor: 'middle',
        }),
      )
      .join('')
  );
}

export function renderStack(theme, { groups }) {
  const items = groups.flatMap((group, groupIndex) => group.items.map((item) => ({ ...item, groupIndex })));
  const tonesFor = (groupIndex) => (groupIndex === 0 ? theme.iconAccent : theme.iconNeutral);
  const cardWidth = (WIDTH - 2 * SIDE - (COLUMNS - 1) * GAP) / COLUMNS;
  const rows = Math.ceil(items.length / COLUMNS);
  const legendBaseline = HEADER_HEIGHT + 28;
  const gridTop = HEADER_HEIGHT + 44;
  const height = gridTop + rows * CARD_HEIGHT + (rows - 1) * GAP + SIDE;

  // Legend: one swatch per group, with the number of cards it covers.
  let legendX = SIDE;
  const legend = groups
    .map((group, groupIndex) => {
      const label =
        `<tspan fill="${theme.ink}" font-weight="500">${esc(group.name)}</tspan>` +
        `<tspan dx="7" fill="${theme.faint}">${group.items.length}</tspan>`;
      const markup =
        square(legendX, legendBaseline - 9.5, 10, tonesFor(groupIndex).main) +
        text(label, { x: legendX + 17, y: legendBaseline, size: 12, fill: theme.muted });
      legendX += 17 + textWidth(group.name, 12, 500) + 7 + textWidth(String(group.items.length), 12) + 28;
      return markup;
    })
    .join('');

  const cards = items
    .map((item, index) =>
      iconCard(theme, {
        x: SIDE + (index % COLUMNS) * (cardWidth + GAP),
        y: gridTop + Math.floor(index / COLUMNS) * (CARD_HEIGHT + GAP),
        width: cardWidth,
        height: CARD_HEIGHT,
        iconName: item.icon,
        label: item.name,
        tones: tonesFor(item.groupIndex),
        fill: theme.card,
        iconClass: 'i',
        iconStyle: `animation-delay:${150 + index * 45}ms`,
      }),
    )
    .join('');

  const css = '.i{animation:i .45s cubic-bezier(.2,.8,.3,1.2) both}@keyframes i{from{opacity:0;transform:scale(.4)}}';

  const body =
    panel(theme, { w: WIDTH, h: height }) +
    header(theme, { w: WIDTH, title: 'stack', command: 'ls ~/stack | wc -l', output: items.length }) +
    legend +
    cards;

  return svgDocument({
    width: WIDTH,
    height,
    title: `Stack: ${items.length} technologies`,
    desc: groups.map((group) => `${group.name}: ${group.items.map((item) => item.name).join(', ')}.`).join(' '),
    css,
    body,
  });
}
