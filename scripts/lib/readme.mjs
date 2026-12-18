// Builds the README block that embeds the SVGs. The generator owns everything
// between the two markers and leaves the rest of README.md alone.

import { linksPerRow } from './sections/footer.mjs';
import { describeHistory } from './sections/years.mjs';
import { esc, formatCount } from './svg.mjs';
import { LAYOUTS } from './theme.mjs';

export const README_START = '<!-- profile:start -->';
export const README_END = '<!-- profile:end -->';

// The screens that get the wide cards. A picture is chosen by the width of
// the screen, not of the README column, and the column does not simply grow
// with the screen: GitHub gives the profile sidebar a share of it from 768px
// and a larger one from 1012px. Measured on the profile page, screen to
// column, in px:
//   390: 308   640: 558   767: 685   768: 398   920: 550   1011: 641   1012: 578   1280 and wider: 846
// The narrow cards are drawn for 360px and the wide ones for 846px, so the
// wide cards are used where the column is wider than about 550px: that is
// between the two breaks, and past the second.
const WIDE_SCREENS = ['(min-width: 641px) and (max-width: 767px)', '(min-width: 921px)'];

/**
 * The sources of a picture that follows the reader's color mode and screen:
 * the wide card on the screens above, the narrow card everywhere else.
 *
 * The order matters. For a reader who has picked a fixed theme in their
 * settings, GitHub rewrites the sources: every one that names that theme
 * gets a media query that always matches, and the others one that never
 * does. The first source of the theme then wins whatever the screen. That
 * has to be the wide card, which is what every reader got before there were
 * narrow cards; a reader on the default setting gets the card for their screen.
 *
 * `widths` gives the wide and the narrow sources a width of their own. A
 * browser sizes the image by the width of the source it chose, in place of
 * the image's, so the two cards can take different shares of a row.
 */
function sources(file, widths = {}) {
  const wide = (scheme) => WIDE_SCREENS.map((screens) => `(prefers-color-scheme: ${scheme}) and ${screens}`).join(', ');
  const narrow = LAYOUTS.phone.directory;
  const sized = (width) => (width ? ` width="${width}"` : '');
  return [
    `<source media="${wide('dark')}" srcset="assets/dark/${file}"${sized(widths.wide)}>`,
    `<source media="${wide('light')}" srcset="assets/light/${file}"${sized(widths.wide)}>`,
    `<source media="(prefers-color-scheme: dark)" srcset="assets/dark/${narrow}${file}"${sized(widths.narrow)}>`,
    `<source media="(prefers-color-scheme: light)" srcset="assets/light/${narrow}${file}"${sized(widths.narrow)}>`,
  ];
}

function picture(file, alt, width, indent) {
  const pad = ' '.repeat(indent);
  return [
    `${pad}<picture>`,
    ...sources(file).map((source) => `${pad}  ${source}`),
    `${pad}  <img src="assets/dark/${file}" width="${width}" alt="${esc(alt)}">`,
    `${pad}</picture>`,
  ].join('\n');
}

const section = (file, alt, href) =>
  href
    ? `<p align="center">\n  <a href="${esc(href)}">\n${picture(file, alt, '100%', 4)}\n  </a>\n</p>`
    : `<p align="center">\n${picture(file, alt, '100%', 2)}\n</p>`;

/**
 * The contact cards share one paragraph with no whitespace between the tags:
 * any space would add width and push the last card of a row onto the next.
 * Every card is an equal share of its row wide. The wide cards all fit one
 * row; the narrow ones are drawn for fewer to a row, so they wrap into rows
 * of that many.
 */
function linkRow(links) {
  // Two decimals, rounded down, so the widths in a row can never add up to more than 100%.
  const share = (layout) => `${Math.floor(10000 / linksPerRow(layout, links.length)) / 100}%`;
  const widths = { wide: share(LAYOUTS.desktop), narrow: share(LAYOUTS.phone) };
  const cards = links
    .map(
      (link) =>
        `<a href="${esc(link.url)}"><picture>` +
        sources(`link-${link.id}.svg`, widths).join('') +
        `<img src="assets/dark/link-${link.id}.svg" width="${widths.wide}" alt="${esc(link.label)}">` +
        `</picture></a>`,
    )
    .join('');
  return `<p align="center">${cards}</p>`;
}

/** The DevCard: an image another workflow maintains, shown as it is. */
const devcardBlock = (devcard, alt) =>
  `<p align="center">\n  <a href="${esc(devcard.url)}">\n` +
  `    <img src="${esc(devcard.file)}" width="${devcard.width}" alt="${esc(alt)}">\n  </a>\n</p>`;

const counted = (value, unit) => `${formatCount(value)} ${unit}${value === 1 ? '' : 's'}`;

/**
 * Alt text for each image. The README is made of pictures, so this is all a
 * screen reader gets: each one states what its picture says, not what it
 * looks like.
 */
function altTexts({ config, profile, projects }) {
  const { stats, languages, calendar, streak, history, activity = [] } = profile;
  return {
    hero: `${config.name}: ${config.role}. ${config.focus}. ${config.location}.`,
    about: `About, as a commit log, newest first: ${config.timeline.map((entry) => entry.title).join('; ')}.`,
    stack: `Stack. ${config.stack.map((group) => `${group.name}: ${group.items.map((item) => item.name).join(', ')}`).join('. ')}.`,
    stats:
      `GitHub stats: ${counted(stats.commits, 'commit')}, ${counted(stats.pullRequests, 'pull request')}, ` +
      `${counted(stats.issues, 'issue')}, ${counted(stats.stars, 'star')}, ${counted(stats.repositories, 'public repo')}. ` +
      `Top languages: ${languages.map((language) => `${language.name} ${language.percent}%`).join(', ')}.`,
    streak:
      `${counted(calendar.total, 'contribution')} in the last year, ${formatCount(streak.total)} in total. ` +
      `Current streak: ${counted(streak.current.days, 'day')}. Longest streak: ${counted(streak.longest.days, 'day')}.`,
    history: history?.years.length ? describeHistory(history) : '',
    activity: `Latest public commits, newest first: ${activity.map((commit) => `${commit.repo}: ${commit.message}`).join('; ')}.`,
    projects: `Projects: ${projects.map((project) => project.name).join(', ')}.`,
    devcard: `DevCard: ${config.name}'s reading activity and favorite topics.`,
    footer: `Terminal: $ ${config.footer[0]}. ${config.footer.slice(1).join(' ')}.`,
  };
}

export function renderReadmeBlock({ config, profile, projects, devcard = null }) {
  const { username, links } = config;
  const alt = altTexts({ config, profile, projects });
  const repositories = `https://github.com/${username}?tab=repositories`;
  return [
    README_START,
    '<!-- Generated by scripts/generate-profile.mjs. Edit scripts/profile.config.mjs, then run the script. -->',
    '',
    section('hero.svg', alt.hero),
    '',
    section('about.svg', alt.about),
    '',
    section('stack.svg', alt.stack),
    '',
    section('stats-and-langs.svg', alt.stats),
    '',
    section('streak.svg', alt.streak),
    ...(alt.history ? ['', section('years-and-weekdays.svg', alt.history)] : []),
    ...(profile.activity?.length ? ['', section('activity.svg', alt.activity, repositories)] : []),
    '',
    section('projects.svg', alt.projects, repositories),
    ...(devcard ? ['', devcardBlock(devcard, alt.devcard)] : []),
    ...(links.length ? ['', linkRow(links)] : []),
    '',
    section('footer.svg', alt.footer),
    '',
    README_END,
  ].join('\n');
}

/**
 * Replaces the generated block inside an existing README, or returns a fresh
 * README when the file has no markers yet.
 */
export function mergeReadme(existing, block) {
  const start = existing?.indexOf(README_START) ?? -1;
  const end = existing?.indexOf(README_END) ?? -1;
  if (start === -1 || end === -1 || end < start) return `${block}\n`;
  return existing.slice(0, start) + block + existing.slice(end + README_END.length);
}
