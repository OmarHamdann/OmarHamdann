// streak.svg: the last year of contributions as a heatmap, with a slow
// highlight that travels across the weeks, and three counters beside it.

import { WIDTH } from '../theme.mjs';
import { HEADER_HEIGHT, formatCount, header, n, panel, square, squaresPath, svgDocument, text, textWidth } from '../svg.mjs';

const CELL = 10;
const PITCH = 12;
const RADIUS = 2;
const GRID_LEFT = 50;
const GRID_TOP = HEADER_HEIGHT + 32;
const HEIGHT = 198;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = { 1: 'Mon', 3: 'Wed', 5: 'Fri' };

const plural = (count, unit) => `${unit}${count === 1 ? '' : 's'}`;

function formatDay(date) {
  const [year, month, day] = date.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function renderStreak(theme, { calendar, streak }) {
  const weeks = calendar.weeks;
  const gridRight = GRID_LEFT + weeks.length * PITCH - (PITCH - CELL);
  const gridBottom = GRID_TOP + 7 * PITCH - (PITCH - CELL);

  // Cells grouped by level: five paths draw the whole year.
  const byLevel = [[], [], [], [], []];
  const columns = weeks.map((week, column) =>
    week.map((day) => {
      const cell = [GRID_LEFT + column * PITCH, GRID_TOP + day.weekday * PITCH];
      byLevel[day.level].push(cell);
      return cell;
    }),
  );
  const cells = byLevel
    .map((group, level) =>
      group.length
        ? `<path d="${squaresPath(group, CELL, RADIUS)}" fill="${theme.cells[level]}" stroke="${theme.cells[level]}"/>`
        : '',
    )
    .join('');

  // The highlight: one translucent copy of each week, pulsed in turn.
  const shimmer = columns
    .map(
      (column, index) =>
        `<path class="s" style="animation-delay:${index * 70}ms" d="${squaresPath(column, CELL, RADIUS)}" opacity="0"/>`,
    )
    .join('');

  // Month names sit over the first week that starts in that month.
  let lastLabelColumn = -4;
  let previousMonth = null;
  const monthLabels = weeks
    .map((week, column) => {
      const month = Number(week[0].date.slice(5, 7));
      const changed = month !== previousMonth;
      previousMonth = month;
      if (!changed || column - lastLabelColumn < 3 || column > weeks.length - 2) return '';
      lastLabelColumn = column;
      return text(MONTHS[month - 1], { x: GRID_LEFT + column * PITCH, y: GRID_TOP - 9, size: 10, fill: theme.muted });
    })
    .join('');

  const dayLabels = Object.entries(DAY_LABELS)
    .map(([weekday, label]) =>
      text(label, { x: 20, y: GRID_TOP + Number(weekday) * PITCH + 8.5, size: 10, fill: theme.muted }),
    )
    .join('');

  // Caption and scale legend under the grid, the way GitHub lays them out.
  const captionBaseline = gridBottom + 23;
  const moreWidth = textWidth('More', 10);
  const scaleRight = gridRight - moreWidth - 6;
  const scaleLeft = scaleRight - (5 * PITCH - (PITCH - CELL));
  const footer =
    text(`${formatCount(calendar.total)} ${plural(calendar.total, 'contribution')} in the last year`, {
      x: GRID_LEFT,
      y: captionBaseline,
      size: 12,
      fill: theme.muted,
    }) +
    text('Less', { x: scaleLeft - 6, y: captionBaseline, size: 10, fill: theme.muted, anchor: 'end' }) +
    theme.cells.map((color, level) => square(scaleLeft + level * PITCH, captionBaseline - 9, CELL, color)).join('') +
    text('More', { x: gridRight, y: captionBaseline, size: 10, fill: theme.muted, anchor: 'end' });

  // Counters.
  const counterLeft = gridRight + 26;
  const counters = [
    { value: formatCount(streak.total), unit: '', label: 'Total contributions' },
    { value: formatCount(streak.current.days), unit: plural(streak.current.days, 'day'), label: 'Current streak' },
    { value: formatCount(streak.longest.days), unit: plural(streak.longest.days, 'day'), label: 'Longest streak' },
  ]
    .map((counter, index) => {
      const baseline = HEADER_HEIGHT + 37 + index * 45;
      const value =
        `<tspan font-size="20" font-weight="600" fill="${theme.ink}">${counter.value}</tspan>` +
        (counter.unit ? `<tspan dx="5" font-size="12" fill="${theme.muted}">${counter.unit}</tspan>` : '');
      return (
        text(value, { x: counterLeft, y: baseline, size: 12, fill: theme.muted }) +
        text(counter.label, { x: counterLeft, y: baseline + 16, size: 11.5, fill: theme.muted })
      );
    })
    .join('');
  const divider = `<line x1="${n(gridRight + 13.5)}" y1="${HEADER_HEIGHT + 18}" x2="${n(gridRight + 13.5)}" y2="${HEIGHT - 18}" stroke="${theme.rule}"/>`;

  const css =
    `.s{fill:${theme.shimmer};stroke:${theme.shimmer};animation:s 7s linear infinite}` +
    `@keyframes s{0%,16%,100%{opacity:0}8%{opacity:${theme.shimmerPeak}}}`;

  const body =
    panel(theme, { w: WIDTH, h: HEIGHT }) +
    header(theme, { w: WIDTH, title: 'streak', command: 'git log --since="1 year ago"' }) +
    monthLabels +
    dayLabels +
    `<g stroke-width="${2 * RADIUS}" stroke-linejoin="round">${cells}${shimmer}</g>` +
    footer +
    divider +
    counters;

  const range = (run) => (run.days ? ` (${formatDay(run.start)} to ${formatDay(run.end)})` : '');
  return svgDocument({
    width: WIDTH,
    height: HEIGHT,
    title: 'Contribution streak',
    desc:
      `${formatCount(calendar.total)} contributions in the last year. ` +
      `${formatCount(streak.total)} contributions in total. ` +
      `Current streak: ${streak.current.days} ${plural(streak.current.days, 'day')}${range(streak.current)}. ` +
      `Longest streak: ${streak.longest.days} ${plural(streak.longest.days, 'day')}${range(streak.longest)}.`,
    css,
    body,
  });
}
