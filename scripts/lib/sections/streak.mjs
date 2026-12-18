// streak.svg: the last year of contributions as a heatmap, with three
// counters beside it.
//
// On a loop: the command is typed, the year fills in week by week from the
// left and the counters land, then the grid holds while a slow highlight
// travels across the weeks and the days of the current streak breathe, and
// the year is swept clean again. The empty squares never leave.

import { WIDTH } from '../theme.mjs';
import { HEADER_HEIGHT, formatCount, header, n, panel, square, squaresPath, svgDocument, text, textWidth, turn, typed } from '../svg.mjs';

const CELL = 10;
const PITCH = 12;
const RADIUS = 2;
const GRID_LEFT = 50;
const GRID_TOP = HEADER_HEIGHT + 32;
const HEIGHT = 198;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = { 1: 'Mon', 3: 'Wed', 5: 'Fri' };

const COMMAND = 'git log --since="1 year ago"';
const WAVE = 7000; // one pass of the highlight, with its pause
const CYCLE = 3 * WAVE; // the highlight fits the hold twice
const CLEAR = CYCLE - 1300;
const WEEK_EVERY = 28; // ms between weeks while the year fills in

const plural = (count, unit) => `${unit}${count === 1 ? '' : 's'}`;

function formatDay(date) {
  const [year, month, day] = date.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function renderStreak(theme, { calendar, streak }) {
  const weeks = calendar.weeks;
  const gridRight = GRID_LEFT + weeks.length * PITCH - (PITCH - CELL);
  const gridBottom = GRID_TOP + 7 * PITCH - (PITCH - CELL);

  // The empty year is one path that never moves. Every week then lays its
  // active days over it, one path per level.
  const place = (column, day) => [GRID_LEFT + column * PITCH, GRID_TOP + day.weekday * PITCH];
  const columns = weeks.map((week, column) => week.map((day) => place(column, day)));
  const empty = `<path d="${squaresPath(columns.flat(), CELL, RADIUS)}" fill="${theme.cells[0]}" stroke="${theme.cells[0]}"/>`;
  const activeWeeks = [];
  const cells = weeks
    .map((week, column) => {
      const paths = [1, 2, 3, 4]
        .map((level) => {
          const days = week.filter((day) => day.level === level).map((day) => place(column, day));
          return days.length
            ? `<path d="${squaresPath(days, CELL, RADIUS)}" fill="${theme.cells[level]}" stroke="${theme.cells[level]}"/>`
            : '';
        })
        .join('');
      if (!paths) return '';
      activeWeeks.push(column);
      return `<g class="w${column}">${paths}</g>`;
    })
    .join('');

  // The highlight: one translucent copy of each week, pulsed in turn. It runs
  // on its own clock, and its group lets it show only while the year holds.
  const firstWave = 5500;
  const shimmer =
    '<g class="hold" opacity="0">' +
    columns
      .map(
        (column, index) =>
          `<path class="s" style="animation-delay:${firstWave + index * 70}ms" d="${squaresPath(column, CELL, RADIUS)}" opacity="0"/>`,
      )
      .join('') +
    '</g>';

  // The days of the current streak breathe while the year holds.
  const inStreak = (day) => streak.current.days > 0 && day.date >= streak.current.start && day.date <= streak.current.end;
  const streakDays = weeks.flatMap((week, column) => week.filter(inStreak).map((day) => place(column, day)));
  const breath = streakDays.length
    ? `<g class="live" opacity="0"><path class="now" d="${squaresPath(streakDays, CELL, RADIUS)}" fill="${theme.iconAccent.hi}" stroke="${theme.iconAccent.hi}"/></g>`
    : '';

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
        `<g class="q${index}">` +
        text(value, { x: counterLeft, y: baseline, size: 12, fill: theme.muted }) +
        text(counter.label, { x: counterLeft, y: baseline + 16, size: 11.5, fill: theme.muted }) +
        '</g>'
      );
    })
    .join('');
  const divider = `<line x1="${n(gridRight + 13.5)}" y1="${HEADER_HEIGHT + 18}" x2="${n(gridRight + 13.5)}" y2="${HEIGHT - 18}" stroke="${theme.rule}"/>`;

  const head = header(theme, { w: WIDTH, title: 'streak', command: COMMAND, cycle: CYCLE });
  const start = typed(COMMAND);
  const filled = start + weeks.length * WEEK_EVERY;
  const css =
    head.css +
    activeWeeks
      .map((column) => turn(`w${column}`, CYCLE, { show: start + column * WEEK_EVERY, enter: 280, hide: CLEAR + column * 7, exit: 150 }))
      .join('') +
    [0, 1, 2]
      .map((index) =>
        turn(`q${index}`, CYCLE, {
          show: filled - 500 + index * 170,
          enter: 340,
          hide: CLEAR + index * 60,
          exit: 160,
          off: 'opacity:0;transform:translateX(-6px)',
          on: 'opacity:1;transform:none',
        }),
      )
      .join('') +
    turn('hold', CYCLE, { show: firstWave - 500, enter: 300, hide: CLEAR - 1700, exit: 300 }) +
    `.s{fill:${theme.shimmer};stroke:${theme.shimmer};animation:s ${WAVE}ms linear infinite}` +
    `@keyframes s{0%,16%,100%{opacity:0}8%{opacity:${theme.shimmerPeak}}}` +
    turn('live', CYCLE, { show: filled + 200, enter: 600, hide: CLEAR - 300, exit: 250 }) +
    '.now{animation:now 2.6s ease-in-out infinite}@keyframes now{0%,100%{opacity:0}50%{opacity:.7}}';

  const body =
    panel(theme, { w: WIDTH, h: HEIGHT }) +
    head.body +
    monthLabels +
    dayLabels +
    `<g stroke-width="${2 * RADIUS}" stroke-linejoin="round">${empty}${cells}${breath}${shimmer}</g>` +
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
