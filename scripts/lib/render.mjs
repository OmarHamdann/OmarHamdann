// Turns the fetched profile and the config into every output file: each
// section as an SVG for both color modes and both layouts, and the README.

import { selectProjects } from './projects.mjs';
import { mergeReadme, renderReadmeBlock } from './readme.mjs';
import { renderAbout } from './sections/about.mjs';
import { renderActivity } from './sections/activity.mjs';
import { renderFooter, renderLinkCard } from './sections/footer.mjs';
import { renderHero } from './sections/hero.mjs';
import { renderProjects } from './sections/projects.mjs';
import { renderStack } from './sections/stack.mjs';
import { renderStatsAndLanguages } from './sections/stats.mjs';
import { renderStreak } from './sections/streak.mjs';
import { renderYearsAndWeekdays } from './sections/years.mjs';
import { LAYOUTS, THEMES } from './theme.mjs';

/** The folders the SVGs are written to, one for each color mode and layout. */
export const outputDirectories = () =>
  Object.values(THEMES).flatMap((theme) => Object.values(LAYOUTS).map((layout) => `assets/${theme.id}/${layout.directory}`.replace(/\/$/, '')));

/** Renders every output file into memory: relative path -> content. */
export function renderAll({ config, profile, mosaic, readme, devcard }) {
  const projects = selectProjects({
    login: profile.login,
    settings: config.projects,
    pinned: profile.repositories.pinned,
    featuredLookup: profile.repositories.featured,
    owned: profile.repositories.owned,
    languageColors: profile.languageColors,
  });
  const stats = [
    { label: 'Commits', value: profile.stats.commits },
    { label: 'PRs', value: profile.stats.pullRequests },
    { label: 'Issues', value: profile.stats.issues },
    { label: 'Stars', value: profile.stats.stars },
    { label: 'Public repos', value: profile.stats.repositories },
  ];
  const byBytesOnly = config.languages.sizeWeight === 1 && config.languages.countWeight === 0;
  const languageNote = byBytesOnly ? 'Share of code by size' : 'Weighted by code size and repository count';
  const commits = profile.activity ?? [];
  const history = profile.history ?? { years: [], weekdays: [] };

  const outputs = new Map();
  for (const theme of Object.values(THEMES)) {
    for (const layout of Object.values(LAYOUTS)) {
      const put = (file, svg) => outputs.set(`assets/${theme.id}/${layout.directory}${file}`, svg);
      put('hero.svg', renderHero(theme, layout, { ...config, mosaic }));
      put('about.svg', renderAbout(theme, layout, { timeline: config.timeline }));
      put('stack.svg', renderStack(theme, layout, { groups: config.stack }));
      put('stats-and-langs.svg', renderStatsAndLanguages(theme, layout, { stats, languages: profile.languages, languageNote }));
      put('streak.svg', renderStreak(theme, layout, { calendar: profile.calendar, streak: profile.streak }));
      // An account with no contribution yet has no history to chart.
      if (history.years.length) put('years-and-weekdays.svg', renderYearsAndWeekdays(theme, layout, { history }));
      // With no public commit to show, the card is left out of the README.
      if (commits.length) put('activity.svg', renderActivity(theme, layout, { commits, today: profile.today }));
      put('projects.svg', renderProjects(theme, layout, { projects }));
      put('footer.svg', renderFooter(theme, layout, { steps: config.footer }));
      config.links.forEach((link, index) => {
        put(`link-${link.id}.svg`, renderLinkCard(theme, layout, { link, index, count: config.links.length }));
      });
    }
  }
  outputs.set('README.md', mergeReadme(readme, renderReadmeBlock({ config, profile, projects, devcard })));
  return { outputs, projects };
}
