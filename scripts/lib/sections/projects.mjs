// projects.svg: repository cards laid out like the pinned cards on a GitHub
// profile (name, visibility pill, description, language), in two columns on
// a wide card and one on a narrow card.
//
// On a loop: the command is typed, then every card is filled in turn, its
// name first and its description and language a beat later; the list holds
// and is cleared. The empty cards never leave.

import { HEADER_HEIGHT, esc, fitText, formatCount, header, n, panel, svgDocument, text, textWidth, turn, typed, wrapText } from '../svg.mjs';

// `side` is the space around the cards, `gap` the space between them, and
// `lines` how many lines a description may take: a narrow card fits fewer
// words on a line. Cards that share a row are all as tall as `lines` allows;
// in a single column every card is as tall as its own description.
const GEOMETRY = {
  desktop: { inset: 20, side: 20, gap: 14, columns: 2, lines: 2 },
  phone: { inset: 16, side: 14, gap: 12, columns: 1, lines: 3 },
};
const LEADING = 18; // of the description
const CARD_HEIGHT = 80; // without the description

const COMMAND = 'gh repo list --pinned';
const CYCLE = 18000;
const CLEAR = CYCLE - 1300;
const CARD_EVERY = 380; // ms between cards

// Octicons (MIT), 16px grid.
const ICON_REPO =
  'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z';
const ICON_STAR =
  'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z';
const ICON_FORK =
  'M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z';

const octicon = (d, x, y, fill, scale = 1) =>
  `<path transform="translate(${n(x)} ${n(y)})${scale === 1 ? '' : ` scale(${scale})`}" d="${d}" fill="${fill}"/>`;

const DESCRIPTION = { size: 12.5 };
const describe = (project, width, lines) =>
  wrapText(project.description || 'No description yet.', { maxWidth: width - 32, size: DESCRIPTION.size, maxLines: lines });

function card(theme, project, { x, y, width, height, description }, index) {
  const pillLabel = project.visibility;
  const pillWidth = Math.round(textWidth(pillLabel, 11.5, 500) + 16);
  const nameMax = width - 40 - 8 - pillWidth - 16;
  const name = fitText(project.name, { maxWidth: nameMax, size: 14, weight: 600 });
  // textLength pins the name to this width in every font, so the pill always
  // sits the same distance after it.
  const nameWidth = Math.round(textWidth(name, 14, 600));
  const pillX = x + 40 + nameWidth + 8;

  // Meta row: language, then stars and forks when there are any.
  const baseline = y + height - 17;
  let cursor = x + 16;
  let meta = '';
  if (project.language) {
    meta +=
      `<circle cx="${n(cursor + 6)}" cy="${n(baseline - 4)}" r="6" fill="${project.language.color ?? theme.otherSwatch}"/>` +
      text(esc(project.language.name), { x: cursor + 18, y: baseline, size: 12, fill: theme.muted });
    cursor += 18 + textWidth(project.language.name, 12) + 18;
  }
  for (const [icon, count] of [
    [ICON_STAR, project.stars],
    [ICON_FORK, project.forks],
  ]) {
    if (!count) continue;
    const label = formatCount(count);
    meta += octicon(icon, cursor, baseline - 11.5, theme.muted, 0.875) + text(label, { x: cursor + 18, y: baseline, size: 12, fill: theme.muted });
    cursor += 18 + textWidth(label, 12) + 16;
  }

  return (
    `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(width - 1)}" height="${height - 1}" rx="8" fill="${theme.card}" stroke="${theme.line}"/>` +
    `<g class="a${index}">` +
    octicon(ICON_REPO, x + 16, y + 17, theme.muted) +
    text(esc(name), { x: x + 40, y: y + 30, size: 14, weight: 600, fill: theme.accentInk, attrs: `textLength="${nameWidth}"` }) +
    `<rect x="${n(pillX + 0.5)}" y="${n(y + 15.5)}" width="${pillWidth - 1}" height="20" rx="10" stroke="${theme.line}"/>` +
    text(esc(pillLabel), {
      x: pillX + pillWidth / 2,
      y: y + 29.5,
      size: 11.5,
      weight: 500,
      fill: theme.muted,
      anchor: 'middle',
    }) +
    '</g>' +
    `<g class="b${index}">` +
    description
      .map((line, row) => text(esc(line), { x: x + 16, y: y + 57 + row * LEADING, size: DESCRIPTION.size, fill: theme.muted }))
      .join('') +
    meta +
    '</g>'
  );
}

export function renderProjects(theme, layout, { projects }) {
  const g = GEOMETRY[layout.id];
  const width = layout.width;
  const cardWidth = (width - 2 * g.side - (g.columns - 1) * g.gap) / g.columns;
  const top = HEADER_HEIGHT + g.side;

  // Place the cards row by row; the next row starts under the tallest card.
  const boxes = [];
  let y = top;
  for (let first = 0; first < projects.length; first += g.columns) {
    const row = projects.slice(first, first + g.columns).map((project) => describe(project, cardWidth, g.lines));
    const lines = g.columns === 1 ? row[0].length : g.lines;
    const rowHeight = CARD_HEIGHT + lines * LEADING;
    row.forEach((description, column) =>
      boxes.push({ x: g.side + column * (cardWidth + g.gap), y, width: cardWidth, height: rowHeight, description }),
    );
    y += rowHeight + g.gap;
  }
  const height = (boxes.length ? y - g.gap : top + CARD_HEIGHT + g.lines * LEADING) + g.side;

  const cards = projects.map((project, index) => card(theme, project, boxes[index], index)).join('');

  const head = header(theme, { w: width, title: 'projects', command: COMMAND, cycle: CYCLE, inset: g.inset });
  const start = typed(COMMAND);
  const rise = { off: 'opacity:0;transform:translateY(5px)', on: 'opacity:1;transform:none' };
  const css =
    head.css +
    projects
      .map((_, index) => {
        const show = start + index * CARD_EVERY;
        const hide = CLEAR + index * 70;
        return (
          turn(`a${index}`, CYCLE, { show, enter: 320, hide, exit: 170, ...rise }) +
          turn(`b${index}`, CYCLE, { show: show + 170, enter: 380, hide: hide + 40, exit: 170, ...rise })
        );
      })
      .join('');

  const body = panel(theme, { w: width, h: height }) + head.body + cards;

  return svgDocument({
    width,
    height,
    title: 'Projects',
    desc: projects
      .map(
        (project) =>
          `${project.name} (${project.visibility}${project.language ? `, ${project.language.name}` : ''}): ${project.description || 'No description yet.'}`,
      )
      .join(' '),
    css,
    body,
  });
}
