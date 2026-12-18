// years-and-weekdays.svg: the whole contribution history added up two ways,
// in two panels that sit side by side on a wide card and one under the other
// on a narrow one. First, a column of squares for every year. Second, a row
// of squares for every day of the week, with the busiest day picked out.
//
// Each panel has one linear scale of its own: its largest count fills a
// track and the others are set against it. The exact count is printed with
// every bar.
//
// On a loop: both commands are typed, the columns rise one year after
// another and each count lands on its column, the rows run out together
// with the longest finishing last, and then the busiest day lights up. After
// the hold both panels are cleared. The empty squares never leave.

import { HEADER_HEIGHT, formatCount, header, n, panel, squaresPath, svgDocument, text, textWidth, turn, typed } from '../svg.mjs';

// `gap` is the space between the two panels, `inset` the space kept clear
// inside a panel's left and right edges, `years` the most columns a panel
// has room for: with a longer history the oldest years are left out.
const GEOMETRY = {
  desktop: { columns: 2, gap: 16, inset: 20, years: 8 },
  phone: { columns: 1, gap: 12, inset: 16, years: 7 },
};
const HEIGHT = 266; // of one panel

const CELL = 10;
const PITCH = 13;
const RADIUS = 2;
const SQUARES = `stroke-width="${2 * RADIUS}" stroke-linejoin="round"`;
// A year: squares up and across, and the most room one takes.
const COLUMN = { rows: 10, across: 2, slot: 76 };
// Where the columns start and end.
const TOP = HEADER_HEIGHT + 46;
const BOTTOM = TOP + COLUMN.rows * PITCH - (PITCH - CELL);
// A day of the week: where the first row starts, the step from one row to the
// next, and the room kept for the day's name. The seven rows sit in the
// middle of the space between the header and the note.
const ROW = { top: HEADER_HEIGHT + 26, pitch: 24, name: 38 };

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const COMMANDS = { years: 'git log --date=format:%Y', weekdays: 'git log --date=format:%a' };
const CYCLE = 18000;
const CLEAR = CYCLE - 1300;
const ROW_EVERY = 60; // ms between the rows of a column
const YEAR_EVERY = 110; // ms from one year setting off to the next
const SQUARE_EVERY = 45; // ms between the squares of a row

/** How many of `squares` a count lights when the largest count lights them all. */
const litSquares = (count, max, squares) => (count > 0 ? Math.max(1, Math.round((count / max) * squares)) : 0);

const tiles = (cells, color, attrs = '') => `<path${attrs} d="${squaresPath(cells, CELL, RADIUS)}" fill="${color}" stroke="${color}"/>`;

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

/** The days of the week with the largest count: one, or several when they tie. */
const busiestDays = (weekdays) => {
  const max = Math.max(...weekdays);
  return weekdays.map((count) => max > 0 && count === max);
};

/**
 * Both charts in words. The picture cannot be asked for its numbers, so this
 * goes into the image for screen readers, and into the README as alt text.
 */
export function describeHistory({ years, weekdays }) {
  const busiest = busiestDays(weekdays);
  return (
    `Contributions per year: ${years.map((entry) => `${entry.year}: ${formatCount(entry.count)}`).join(', ')} (${years.at(-1).year} so far). ` +
    `By day of the week since ${years[0].year}: ${DAY_NAMES.map((name, day) => `${name} ${formatCount(weekdays[day])}`).join(', ')}. ` +
    `Busiest: ${listed(DAY_NAMES.filter((_, day) => busiest[day]))}.`
  );
}

function yearsPanel(theme, { x, width, inset, limit }, years) {
  const shown = years.slice(-limit);
  const max = Math.max(...shown.map((entry) => entry.count), 1);
  const slot = Math.min(COLUMN.slot, (width - 32) / shown.length);
  const first = x + (width - slot * shown.length) / 2;
  const columnWidth = COLUMN.across * PITCH - (PITCH - CELL);
  const counts = shown.map((entry) => formatCount(entry.count));
  // The counts share one size: the largest that lets the widest one sit in its slot.
  let size = 15;
  while (size > 10 && Math.max(...counts.map((count) => textWidth(count, size, 600))) > slot - 8) size -= 0.5;

  const head = header(theme, { x, w: width, title: 'years', command: COMMANDS.years, cycle: CYCLE, key: 'a', inset });
  const start = typed(COMMANDS.years);
  const track = [];
  const rowsInUse = new Set();
  let lit = '';
  let labels = '';
  let css = head.css;

  shown.forEach((entry, index) => {
    // Whole pixels keep the squares sharp where the card is shown at its own size.
    const left = Math.round(first + slot * (index + 0.5) - columnWidth / 2);
    const center = left + columnWidth / 2;
    const squares = litSquares(entry.count, max, COLUMN.rows * COLUMN.across);
    // Every year runs the turn of its rows a little later than the year before.
    const delay = index ? ` style="animation-delay:${index * YEAR_EVERY}ms"` : '';
    for (let row = 0; row < COLUMN.rows; row++) {
      // Row 0 is the bottom of the column; a row fills from the left.
      const cells = Array.from({ length: COLUMN.across }, (_, column) => [left + column * PITCH, BOTTOM - CELL - row * PITCH]);
      track.push(...cells);
      const on = cells.slice(0, Math.max(0, squares - row * COLUMN.across));
      if (on.length === 0) continue;
      rowsInUse.add(row);
      lit += `<path class="r${row}"${delay} d="${squaresPath(on, CELL, RADIUS)}"/>`;
    }
    // The count lands when the top row of its column has lit.
    const rows = Math.ceil(squares / COLUMN.across);
    labels +=
      text(counts[index], {
        x: center,
        y: TOP - 13,
        size,
        weight: 600,
        fill: theme.ink,
        anchor: 'middle',
        attrs: `class="v${index}" style="transform-origin:${n(center)}px ${n(TOP - 18)}px"`,
      }) + text(String(entry.year), { x: center, y: BOTTOM + 20, size: 12, fill: theme.muted, anchor: 'middle' });
    css += turn(`v${index}`, CYCLE, {
      show: start + index * YEAR_EVERY + rows * ROW_EVERY + 60,
      enter: 320,
      hide: CLEAR,
      exit: 160,
      off: 'opacity:0;transform:translateY(5px) scale(.9)',
      on: 'opacity:1;transform:none',
      ease: 'cubic-bezier(.2,.8,.3,1.3)',
    });
  });
  css += [...rowsInUse]
    .map((row) => turn(`r${row}`, CYCLE, { show: start + row * ROW_EVERY, enter: 240, hide: CLEAR + (COLUMN.rows - 1 - row) * 30, exit: 130, late: true }))
    .join('');

  const current = shown.at(-1).year;
  const note =
    shown.length < years.length ? `The last ${shown.length} years of contributions, ${current} so far` : `Contributions per year, ${current} so far`;
  return {
    css,
    body:
      panel(theme, { x, w: width, h: HEIGHT }) +
      head.body +
      `<g ${SQUARES}>${tiles(track, theme.cells[0])}<g fill="${theme.meter}" stroke="${theme.meter}">${lit}</g></g>` +
      labels +
      text(note, { x: x + width / 2, y: HEIGHT - 14, size: 10.5, fill: theme.faint, anchor: 'middle' }),
  };
}

function weekdaysPanel(theme, { x, width, inset }, weekdays, since) {
  const max = Math.max(...weekdays);
  const busiest = busiestDays(weekdays);
  const counts = weekdays.map(formatCount);
  const left = x + inset + ROW.name;
  const right = x + width - inset;
  // As many squares to a row as fit between the names and the counts.
  const countWidth = Math.max(...counts.map((count) => textWidth(count, 13, 600)));
  const squares = Math.max(4, Math.floor((right - countWidth - 12 - left + PITCH - CELL) / PITCH));
  const lit = weekdays.map((count) => litSquares(count, max, squares));
  const top = (day) => ROW.top + day * ROW.pitch;
  const cell = (day, index) => [left + index * PITCH, top(day)];
  const days = DAY_NAMES.map((_, day) => day);

  const track = days.flatMap((day) => Array.from({ length: squares }, (_, index) => cell(day, index)));
  // The rows run out together: square `index` of every row that reaches it.
  const longest = Math.max(...lit);
  const steps = Array.from({ length: longest }, (_, index) => {
    const reached = days.filter((day) => lit[day] > index).map((day) => cell(day, index));
    return `<path class="c${index}" d="${squaresPath(reached, CELL, RADIUS)}"/>`;
  }).join('');
  // The busiest day is drawn once more in the highlight, over its own row.
  const peakCells = days.filter((day) => busiest[day]).flatMap((day) => Array.from({ length: lit[day] }, (_, index) => cell(day, index)));
  const peak = peakCells.length ? `<g class="pk">${tiles(peakCells, theme.iconAccent.hi, ' class="br"')}</g>` : '';

  const labels = days
    .map((day) => {
      const baseline = top(day) + CELL / 2 + 4.3;
      return (
        text(DAY_NAMES[day].slice(0, 3), {
          x: x + inset,
          y: baseline,
          size: 12,
          fill: busiest[day] ? theme.ink : theme.muted,
          weight: busiest[day] ? 600 : undefined,
        }) +
        text(counts[day], {
          x: right,
          y: baseline,
          size: 13,
          weight: busiest[day] ? 600 : 500,
          fill: theme.ink,
          anchor: 'end',
          attrs: `class="u${lit[day]}"`,
        })
      );
    })
    .join('');

  const head = header(theme, { x, w: width, title: 'weekdays', command: COMMANDS.weekdays, cycle: CYCLE, key: 'b', inset });
  const start = typed(COMMANDS.weekdays);
  const css =
    head.css +
    Array.from({ length: longest }, (_, index) =>
      turn(`c${index}`, CYCLE, { show: start + index * SQUARE_EVERY, enter: 220, hide: CLEAR + (longest - 1 - index) * 12, exit: 120 }),
    ).join('') +
    // A count lands when the last square of its row has lit.
    [...new Set(lit)]
      .sort((a, b) => a - b)
      .map((reach) =>
        turn(`u${reach}`, CYCLE, {
          show: start + reach * SQUARE_EVERY + 40,
          enter: 300,
          hide: CLEAR,
          exit: 160,
          off: 'opacity:0;transform:translateX(-6px)',
          on: 'opacity:1;transform:none',
        }),
      )
      .join('') +
    (peak
      ? turn('pk', CYCLE, { show: start + longest * SQUARE_EVERY + 300, enter: 520, hide: CLEAR - 220, exit: 200 }) +
        '.br{animation:br 2.8s ease-in-out infinite}@keyframes br{0%,to{opacity:1}50%{opacity:.72}}'
      : '');

  return {
    css,
    body:
      panel(theme, { x, w: width, h: HEIGHT }) +
      head.body +
      `<g ${SQUARES}>${tiles(track, theme.cells[0])}<g fill="${theme.meter}" stroke="${theme.meter}">${steps}</g>${peak}</g>` +
      labels +
      text(`Contributions by day of the week since ${since}`, { x: x + width / 2, y: HEIGHT - 14, size: 10.5, fill: theme.faint, anchor: 'middle' }),
  };
}

export function renderYearsAndWeekdays(theme, layout, { history }) {
  const g = GEOMETRY[layout.id];
  const sideBySide = g.columns === 2;
  const panelWidth = sideBySide ? (layout.width - g.gap) / 2 : layout.width;
  // The second panel is drawn beside the first, or as it is and moved under it.
  const first = yearsPanel(theme, { x: 0, width: panelWidth, inset: g.inset, limit: g.years }, history.years);
  const second = weekdaysPanel(theme, { x: sideBySide ? panelWidth + g.gap : 0, width: panelWidth, inset: g.inset }, history.weekdays, history.years[0].year);
  const height = sideBySide ? HEIGHT : 2 * HEIGHT + g.gap;

  return svgDocument({
    width: layout.width,
    height,
    title: 'Contributions by year and by day of the week',
    desc: describeHistory(history),
    css: first.css + second.css,
    body: first.body + (sideBySide ? second.body : `<g transform="translate(0 ${HEIGHT + g.gap})">${second.body}</g>`),
  });
}
