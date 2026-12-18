// activity.svg: the newest commit in each of the public repositories that
// were pushed to most recently, set like `git log --oneline`: hash,
// repository, message and date. Each line opens with a square that burns
// brighter the newer the commit is, like a day on a contribution graph.
//
// On a loop: the command is typed, the commits print one after another, the
// log holds while a glint runs down the squares, and it is cleared.

import { HEADER_HEIGHT, MONO_ADVANCE, esc, fitText, header, n, panel, share, svgDocument, text, textWidth, turn, typed, wrapText } from '../svg.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NODE = 9;
const HASH_KEYS = 7;
const REPO_KEYS = 28; // a longer repository name is cut

// `toHash` and `toRepo` are the gaps before the hash and the repository.
const GEOMETRY = {
  // One line to a commit, in four columns; `row` is its height.
  desktop: { inset: 20, top: 14, bottom: 10, mono: 12, message: 13, date: 12, toHash: 11, toRepo: 14, row: 31 },
  // Hash, repository and date on one line, the message on up to two lines under it.
  phone: { inset: 16, top: 20, bottom: 4, mono: 11.5, message: 13, date: 11.5, toHash: 9, toRepo: 10, messageLines: 2, toMessage: 21, leading: 18, toNext: 23 },
};

const CYCLE = 16000;
const CLEAR = CYCLE - 1300;
const BETWEEN_COMMITS = 300; // ms from one commit printing to the next
const GLINTS = [5200, 10200]; // when the two glints set off, both inside the hold
const GLINT = { down: 150, bump: 520 }; // ms from one square to the next, and for a square to rise and settle

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** How brightly a commit's square burns, from its age in days. */
const levelFor = (age) => (age <= 7 ? 4 : age <= 31 ? 3 : age <= 92 ? 2 : 1);

/** "Dec 12" for a commit of the last ten months, "May 2024" for an older one. */
function dateLabel(date, age) {
  const [year, month, day] = date.split('-').map(Number);
  return age < 300 ? `${MONTHS[month - 1]} ${day}` : `${MONTHS[month - 1]} ${year}`;
}

const cutKeys = (value, keys) => (value.length > keys ? `${value.slice(0, keys - 1)}…` : value);

export function renderActivity(theme, layout, { commits, today }) {
  const g = GEOMETRY[layout.id];
  const width = layout.width;
  const advance = g.mono * MONO_ADVANCE;
  const command = `git log --oneline -${commits.length}`;
  const rows = commits.map((commit) => {
    const age = Math.max(0, daysBetween(commit.date, today));
    return { ...commit, level: levelFor(age), when: dateLabel(commit.date, age) };
  });

  const hashX = g.inset + NODE + g.toHash;
  const repoX = hashX + HASH_KEYS * advance + g.toRepo;
  const dateWidth = Math.max(...rows.map((row) => textWidth(row.when, g.date)));
  const mono = (content, x, y, fill) => text(esc(content), { x, y, size: g.mono, fill, mono: true, attrs: `textLength="${n(content.length * advance)}"` });
  const date = (row, y) => text(row.when, { x: width - g.inset, y, size: g.date, fill: theme.muted, anchor: 'end' });

  // Lay the commits out from the header down. `y` is the middle of a
  // commit's first line, where its square sits.
  let cursor = HEADER_HEIGHT + g.top;
  const lines = rows.map((row) => {
    if (g.row) {
      const y = cursor + g.row / 2;
      cursor += g.row;
      const repo = cutKeys(row.repo, REPO_KEYS);
      const messageX = repoX + Math.min(REPO_KEYS, Math.max(...rows.map((other) => other.repo.length))) * advance + 16;
      const message = fitText(row.message, { maxWidth: width - g.inset - dateWidth - 18 - messageX, size: g.message });
      return {
        y,
        markup:
          mono(row.hash, hashX, y + 4.2, theme.faint) +
          mono(repo, repoX, y + 4.2, theme.accentInk) +
          text(esc(message), { x: messageX, y: y + 4.5, size: g.message, fill: theme.ink }) +
          date(row, y + 4.2),
      };
    }
    const y = cursor;
    const repo = cutKeys(row.repo, Math.max(4, Math.floor((width - g.inset - dateWidth - 10 - repoX) / advance)));
    const message = wrapText(row.message, { maxWidth: width - g.inset - hashX, size: g.message, maxLines: g.messageLines });
    cursor += g.toMessage + (message.length - 1) * g.leading + g.toNext;
    return {
      y,
      markup:
        mono(row.hash, hashX, y + 4, theme.faint) +
        mono(repo, repoX, y + 4, theme.accentInk) +
        date(row, y + 4) +
        message
          .map((line, index) => text(esc(line), { x: hashX, y: y + 4 + g.toMessage + index * g.leading, size: g.message, fill: theme.ink }))
          .join(''),
    };
  });
  const height = Math.round(cursor + g.bottom);

  // A square scales about its own middle, so it sits in a group of its own
  // there; the glint is a second, inner beat.
  const head = header(theme, { w: width, title: 'activity', command, cycle: CYCLE, inset: g.inset });
  const start = typed(command);
  const second = GLINTS[1] - GLINTS[0];
  const body =
    panel(theme, { w: width, h: height }) +
    head.body +
    lines
      .map(
        ({ y, markup }, index) =>
          `<g transform="translate(${n(g.inset + NODE / 2)} ${n(y)})"><g class="k${index}">` +
          `<rect class="gl" style="animation-delay:${GLINTS[0] + index * GLINT.down}ms" x="${-NODE / 2}" y="${-NODE / 2}" width="${NODE}" height="${NODE}" rx="2.5" fill="${theme.cells[rows[index].level]}"/>` +
          `</g></g><g class="c${index}">${markup}</g>`,
      )
      .join('');
  const css =
    head.css +
    lines
      .map((_, index) => {
        const moment = { show: start + index * BETWEEN_COMMITS, hide: CLEAR + index * 70, exit: 180 };
        return (
          turn(`c${index}`, CYCLE, { ...moment, enter: 360, off: 'opacity:0;transform:translateX(-8px)', on: 'opacity:1;transform:none' }) +
          turn(`k${index}`, CYCLE, { ...moment, enter: 460, off: 'opacity:0;transform:scale(.2)', on: 'opacity:1;transform:none', ease: 'cubic-bezier(.2,.8,.3,1.3)' })
        );
      })
      .join('') +
    `.gl{animation:gl ${CYCLE}ms ease-in-out infinite}` +
    `@keyframes gl{0%,${share(GLINT.bump, CYCLE)},${share(second, CYCLE)},${share(second + GLINT.bump, CYCLE)},to{transform:none}` +
    `${share(GLINT.bump * 0.4, CYCLE)},${share(second + GLINT.bump * 0.4, CYCLE)}{transform:scale(1.45)}}`;

  return svgDocument({
    width,
    height,
    title: 'Recent public commits',
    desc: rows.map((row) => `${row.repo}: ${row.message} (${row.when}).`).join(' '),
    css,
    body,
  });
}
