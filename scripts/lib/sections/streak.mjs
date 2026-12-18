// streak.svg: the last year of contributions as a heatmap, with three
// counters. A wide card sets the year in one band with the counters beside
// it; a narrow card sets half a year to a band with the counters underneath.
//
// On a loop: the command is typed, the year fills in week by week and the
// counters land, and the grid holds while a slow highlight travels across
// the weeks and the days of the current streak breathe. Then a snake comes
// out of the first day and works its way through the year, down one week
// and up the next, eating the days as it passes. When its tail has gone
// into the last day the year is empty, and the next run fills it again. The
// empty squares never leave.

import { mix } from '../color.mjs';
import { HEADER_HEIGHT, formatCount, header, n, panel, share, square, squaresPath, svgDocument, text, textWidth, turn, typed } from '../svg.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = { 1: 'Mon', 3: 'Wed', 5: 'Fri' };
const DAYS = 7;

const GEOMETRY = {
  desktop: { bands: 1, cell: 10, pitch: 12, radius: 2, inset: 20, left: 50, top: HEADER_HEIGHT + 32, caption: 23 },
  // `between` is the space from one band to the next, which holds the month names.
  phone: { bands: 2, between: 30, cell: 9.4, pitch: 11.2, radius: 1.9, inset: 16, left: 42, top: HEADER_HEIGHT + 30, caption: 22 },
};

const COMMAND = 'git log --since="1 year ago"';
const CYCLE = 24000;
const WEEK_EVERY = 28; // ms between weeks while the year fills in
// The highlight: when it sets off, how long it takes from one week to the
// next, and how long a week stays lit.
const WAVE = { from: 5000, every: 70, pulse: 1100 };
// The snake: its length in squares, the ms it takes from one day to the
// next, and the pause between its tail leaving and the next run.
const SNAKE = { length: 14, every: 30, rest: 800 };

const plural = (count, unit) => `${unit}${count === 1 ? '' : 's'}`;

function formatDay(date) {
  const [year, month, day] = date.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

/**
 * The snake's route as { column, weekday } stops: down the first week, up
 * the second, and so on to the end of the year. The year begins and ends in
 * the middle of a week; the days that are not there are left out of the
 * route, so the snake never leaves the grid.
 */
function route(weeks) {
  const stops = [];
  weeks.forEach((week, column) => {
    const present = new Set(week.map((day) => day.weekday));
    for (let index = 0; index < DAYS; index++) {
      const weekday = column % 2 === 0 ? index : DAYS - 1 - index;
      if (present.has(weekday)) stops.push({ column, weekday });
    }
  });
  return stops;
}

/**
 * Keyframes that move a square along `points`, one point every `every` ms
 * from `from` ms into the cycle. The square is out of sight until its first
 * step and again one step after its last. A straight run takes one pair of
 * keyframes: the timing function cuts it into its steps. `usual` is the
 * animation's own timing function, as a number of steps, so that the many
 * runs of that length do not have to name it.
 */
function walk(points, { from, every, cycle, usual }) {
  const at = (index) => `${Math.round(((from + index * every) / cycle) * 1e5) / 1e3}%`;
  const shift = (index) => `transform:translate(${n(points[index][0] - points[0][0])}px,${n(points[index][1] - points[0][1])}px)`;
  const timing = (steps) => (steps === usual ? '' : `;animation-timing-function:steps(${steps})`);
  const delta = (index) => `${n(points[index + 1][0] - points[index][0])},${n(points[index + 1][1] - points[index][1])}`;
  const last = points.length - 1;
  let frames = `0%{opacity:0;${shift(0)}${timing(1)}}`;
  for (let index = 0, end; index < last; index = end) {
    end = index + 1;
    while (end < last && delta(end) === delta(index)) end++;
    frames += `${at(index)}{${index === 0 ? 'opacity:1;' : ''}${shift(index)}${timing(end - index)}}`;
  }
  return frames + `${at(last)}{opacity:1;${shift(last)}${timing(1)}}${at(last + 1)},to{opacity:0;${shift(last)}}`;
}

export function renderStreak(theme, layout, { calendar, streak }) {
  const g = GEOMETRY[layout.id];
  const width = layout.width;
  const weeks = calendar.weeks;
  const gap = g.pitch - g.cell;

  // The year is cut into bands of whole weeks, set one under the other.
  const perBand = Math.ceil(weeks.length / g.bands);
  const bandHeight = DAYS * g.pitch - gap;
  const bandTop = (band) => g.top + band * (bandHeight + (g.between ?? 0));
  const place = (column, weekday) => [g.left + (column % perBand) * g.pitch, bandTop(Math.floor(column / perBand)) + weekday * g.pitch];
  const gridRight = g.left + Math.min(perBand, weeks.length) * g.pitch - gap;
  const gridBottom = bandTop(g.bands - 1) + bandHeight;

  // The empty year is one path that never moves. Every week then lays its
  // active days over it, one path per level.
  const columns = weeks.map((week, column) => week.map((day) => place(column, day.weekday)));
  const empty = `<path d="${squaresPath(columns.flat(), g.cell, g.radius)}" fill="${theme.cells[0]}" stroke="${theme.cells[0]}"/>`;
  const activeWeeks = [];
  const cells = weeks
    .map((week, column) => {
      const paths = [1, 2, 3, 4]
        .map((level) => {
          const days = week.filter((day) => day.level === level).map((day) => place(column, day.weekday));
          return days.length
            ? `<path d="${squaresPath(days, g.cell, g.radius)}" fill="${theme.cells[level]}" stroke="${theme.cells[level]}"/>`
            : '';
        })
        .join('');
      if (!paths) return '';
      activeWeeks.push(column);
      return `<g class="w${column}">${paths}</g>`;
    })
    .join('');

  // The highlight: one translucent copy of each week, lit in turn once a run.
  const shimmer = columns
    .map(
      (column, index) =>
        `<path class="s" style="animation-delay:${WAVE.from + index * WAVE.every}ms" d="${squaresPath(column, g.cell, g.radius)}" opacity="0"/>`,
    )
    .join('');

  // The days of the current streak breathe while the year holds.
  const inStreak = (day) => streak.current.days > 0 && day.date >= streak.current.start && day.date <= streak.current.end;
  const streakDays = weeks.flatMap((week, column) => week.filter(inStreak).map((day) => place(column, day.weekday)));
  const breath = streakDays.length
    ? `<g class="live" opacity="0"><path class="now" d="${squaresPath(streakDays, g.cell, g.radius)}" fill="${theme.iconAccent.hi}" stroke="${theme.iconAccent.hi}"/></g>`
    : '';

  // The snake: a bright head and a body that dims toward the tail. Every
  // square follows the same route, each one step behind the square before it.
  const stops = route(weeks);
  const steps = stops.length - 1 + SNAKE.length; // from the head's first day to the tail's leaving
  const snakeFrom = CYCLE - SNAKE.rest - steps * SNAKE.every;
  const [headX, headY] = stops.length ? place(stops[0].column, stops[0].weekday) : [0, 0];
  const snake = stops.length
    ? Array.from({ length: SNAKE.length }, (_, index) => {
        const tone = mix(theme.iconNeutral.hi, theme.iconNeutral.main, index / (SNAKE.length - 1));
        const delay = index ? ` style="animation-delay:${index * SNAKE.every}ms"` : '';
        return `<rect class="sn"${delay} x="${n(headX)}" y="${n(headY)}" width="${g.cell}" height="${g.cell}" rx="${g.radius}" fill="${tone}" opacity="0"/>`;
      }).join('')
    : '';
  // A week goes dark when the head moves on from it: the body, longer than a
  // week, is lying over all of its days at that moment.
  const eatenAt = (column) => {
    const next = stops.findIndex((stop) => stop.column > column);
    return snakeFrom + (next === -1 ? stops.length - 1 : next) * SNAKE.every;
  };

  // Month names sit over the first week that starts in that month. A band
  // that opens late in a month leaves the name to the month that follows.
  const monthOf = (column) => Number(weeks[column][0].date.slice(5, 7));
  let lastLabel = -4;
  const monthLabels = weeks
    .map((_, column) => {
      const inBand = column % perBand;
      const bandEnd = Math.min(weeks.length, column - inBand + perBand);
      const changed = inBand === 0 || monthOf(column) !== monthOf(column - 1);
      if (inBand === 0) lastLabel = column - 4;
      if (!changed || column - lastLabel < 3 || column > bandEnd - 2) return '';
      if (inBand === 0) {
        let next = column + 1;
        while (next < bandEnd && monthOf(next) === monthOf(column)) next++;
        if (next < bandEnd && next - column < 3) return '';
      }
      lastLabel = column;
      const [x, y] = place(column, 0);
      return text(MONTHS[monthOf(column) - 1], { x, y: y - 9, size: 10, fill: theme.muted });
    })
    .join('');

  const dayLabels = Array.from({ length: g.bands }, (_, band) =>
    Object.entries(DAY_LABELS)
      .map(([weekday, label]) =>
        text(label, { x: g.inset, y: bandTop(band) + Number(weekday) * g.pitch + g.cell * 0.85, size: 10, fill: theme.muted }),
      )
      .join(''),
  ).join('');

  // Caption and scale legend under the grid, the way GitHub lays them out.
  // A narrow card has no room for the whole caption beside the legend.
  const captionBaseline = gridBottom + g.caption;
  const moreWidth = textWidth('More', 10);
  const scaleRight = gridRight - moreWidth - 6;
  const scaleLeft = scaleRight - (5 * g.pitch - gap);
  const caption = `${formatCount(calendar.total)} ${plural(calendar.total, 'contribution')}${g.bands === 1 ? ' in the last year' : ''}`;
  const footer =
    text(caption, { x: g.bands === 1 ? g.left : g.inset, y: captionBaseline, size: 12, fill: theme.muted }) +
    text('Less', { x: scaleLeft - 6, y: captionBaseline, size: 10, fill: theme.muted, anchor: 'end' }) +
    theme.cells.map((color, level) => square(scaleLeft + level * g.pitch, captionBaseline - 9, g.cell, color, { rx: g.radius })).join('') +
    text('More', { x: gridRight, y: captionBaseline, size: 10, fill: theme.muted, anchor: 'end' });

  // Counters: in a column beside the year, or in a row under it.
  const beside = g.bands === 1;
  const ruleY = captionBaseline + 13.5;
  const height = beside ? 198 : Math.round(ruleY + 29 + 16 + 15);
  const counters = [
    { value: formatCount(streak.total), unit: '', label: 'Total contributions' },
    { value: formatCount(streak.current.days), unit: plural(streak.current.days, 'day'), label: 'Current streak' },
    { value: formatCount(streak.longest.days), unit: plural(streak.longest.days, 'day'), label: 'Longest streak' },
  ]
    .map((counter, index, all) => {
      const x = beside ? gridRight + 26 : g.inset + (index * (width - 2 * g.inset)) / all.length;
      const baseline = beside ? HEADER_HEIGHT + 37 + index * 45 : ruleY + 29;
      const value =
        `<tspan font-size="20" font-weight="600" fill="${theme.ink}">${counter.value}</tspan>` +
        (counter.unit ? `<tspan dx="5" font-size="12" fill="${theme.muted}">${counter.unit}</tspan>` : '');
      return (
        `<g class="q${index}">` +
        text(value, { x, y: baseline, size: 12, fill: theme.muted }) +
        text(counter.label, { x, y: baseline + 16, size: 11.5, fill: theme.muted }) +
        '</g>'
      );
    })
    .join('');
  const divider = beside
    ? `<line x1="${n(gridRight + 13.5)}" y1="${HEADER_HEIGHT + 18}" x2="${n(gridRight + 13.5)}" y2="${height - 18}" stroke="${theme.rule}"/>`
    : `<line x1="${g.inset}" y1="${n(ruleY)}" x2="${width - g.inset}" y2="${n(ruleY)}" stroke="${theme.rule}"/>`;

  const head = header(theme, { w: width, title: 'streak', command: COMMAND, cycle: CYCLE, inset: g.inset });
  const start = typed(COMMAND);
  const filled = start + weeks.length * WEEK_EVERY;
  const css =
    head.css +
    activeWeeks
      .map((column) => turn(`w${column}`, CYCLE, { show: start + column * WEEK_EVERY, enter: 280, hide: eatenAt(column), exit: 40 }))
      .join('') +
    [0, 1, 2]
      .map((index) =>
        turn(`q${index}`, CYCLE, {
          show: filled - 500 + index * 170,
          enter: 340,
          hide: CYCLE - SNAKE.rest + 80 + index * 60,
          exit: 160,
          off: 'opacity:0;transform:translateX(-6px)',
          on: 'opacity:1;transform:none',
        }),
      )
      .join('') +
    `.s{fill:${theme.shimmer};stroke:${theme.shimmer};animation:s ${CYCLE}ms linear infinite}` +
    `@keyframes s{0%,${share(WAVE.pulse, CYCLE)},to{opacity:0}${share(WAVE.pulse / 2, CYCLE)}{opacity:${theme.shimmerPeak}}}` +
    turn('live', CYCLE, { show: filled + 200, enter: 600, hide: snakeFrom - 400, exit: 300 }) +
    '.now{animation:now 2.6s ease-in-out infinite}@keyframes now{0%,100%{opacity:0}50%{opacity:.7}}' +
    (stops.length
      ? `.sn{animation:sn ${CYCLE}ms steps(${DAYS - 1}) infinite}` +
        `@keyframes sn{${walk(stops.map((stop) => place(stop.column, stop.weekday)), { from: snakeFrom, every: SNAKE.every, cycle: CYCLE, usual: DAYS - 1 })}}`
      : '');

  const body =
    panel(theme, { w: width, h: height }) +
    head.body +
    monthLabels +
    dayLabels +
    `<g stroke-width="${2 * g.radius}" stroke-linejoin="round">${empty}${cells}${breath}${shimmer}</g>` +
    snake +
    footer +
    divider +
    counters;

  const range = (run) => (run.days ? ` (${formatDay(run.start)} to ${formatDay(run.end)})` : '');
  return svgDocument({
    width,
    height,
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
