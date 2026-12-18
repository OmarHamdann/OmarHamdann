#!/usr/bin/env node
// Regenerates the profile: fetches live data from GitHub, renders every SVG
// in a dark and a light version, and refreshes the generated block of
// README.md. Files are only rewritten when their content changes, so a run
// with no new activity leaves the working tree clean.
//
//   node scripts/generate-profile.mjs
//
// Needs Node 20 or newer and no packages. The token comes from GH_STATS_TOKEN
// or GITHUB_TOKEN, or from the GitHub CLI (`gh auth login`) on your machine.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import config from './profile.config.mjs';
import { fetchProfile, resolveToken } from './lib/github.mjs';
import { fallbackMosaic, mosaicFromImage } from './lib/mosaic.mjs';
import { decodePng } from './lib/png.mjs';
import { fullName, selectProjects } from './lib/projects.mjs';
import { mergeReadme, renderReadmeBlock } from './lib/readme.mjs';
import { renderAbout } from './lib/sections/about.mjs';
import { renderFooter, renderLinkCard } from './lib/sections/footer.mjs';
import { HERO_ROWS, renderHero } from './lib/sections/hero.mjs';
import { renderProjects } from './lib/sections/projects.mjs';
import { renderStack } from './lib/sections/stack.mjs';
import { renderStatsAndLanguages } from './lib/sections/stats.mjs';
import { renderStreak } from './lib/sections/streak.mjs';
import { THEMES } from './lib/theme.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AVATAR = 'assets/avatar.png';

/** The avatar mosaic, or the built-in portrait when there is no usable avatar. */
async function loadMosaic() {
  let file;
  try {
    file = await readFile(path.join(ROOT, AVATAR));
  } catch {
    console.log(`No ${AVATAR} found, using the built-in portrait.`);
    return fallbackMosaic(HERO_ROWS);
  }
  try {
    return mosaicFromImage(decodePng(file), HERO_ROWS);
  } catch (error) {
    console.warn(`Could not use ${AVATAR} (${error.message}), using the built-in portrait.`);
    return fallbackMosaic(HERO_ROWS);
  }
}

/** Renders every output file into memory: relative path -> content. */
function renderAll({ profile, mosaic, readme }) {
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

  const outputs = new Map();
  for (const theme of Object.values(THEMES)) {
    const put = (file, svg) => outputs.set(`assets/${theme.id}/${file}`, svg);
    put('hero.svg', renderHero(theme, { ...config, mosaic }));
    put('about.svg', renderAbout(theme, { timeline: config.timeline }));
    put('stack.svg', renderStack(theme, { groups: config.stack }));
    put('stats-and-langs.svg', renderStatsAndLanguages(theme, { stats, languages: profile.languages, languageNote }));
    put('streak.svg', renderStreak(theme, { calendar: profile.calendar, streak: profile.streak }));
    put('projects.svg', renderProjects(theme, { projects }));
    put('footer.svg', renderFooter(theme, { steps: config.footer }));
    config.links.forEach((link, index) => {
      put(`link-${link.id}.svg`, renderLinkCard(theme, { link, index, count: config.links.length }));
    });
  }
  outputs.set('README.md', mergeReadme(readme, renderReadmeBlock({ config, profile, projects })));
  return { outputs, projects };
}

/** Writes the files whose content changed and returns their paths. */
async function writeChanged(outputs) {
  const changed = [];
  for (const [file, content] of outputs) {
    const target = path.join(ROOT, file);
    const current = await readFile(target, 'utf8').catch(() => null);
    if (current === content) continue;
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
    changed.push(file);
  }
  return changed;
}

/** Deletes contact cards left behind by links that were removed from the config. */
async function removeStaleLinkCards(outputs) {
  const removed = [];
  for (const theme of Object.values(THEMES)) {
    const directory = `assets/${theme.id}`;
    const files = await readdir(path.join(ROOT, directory)).catch(() => []);
    for (const file of files) {
      const relative = `${directory}/${file}`;
      if (/^link-.+\.svg$/.test(file) && !outputs.has(relative)) {
        await rm(path.join(ROOT, relative));
        removed.push(relative);
      }
    }
  }
  return removed;
}

async function main() {
  const auth = resolveToken();
  if (!auth) {
    throw new Error(
      'No GitHub token found. Set GH_STATS_TOKEN or GITHUB_TOKEN, or log in with the GitHub CLI (gh auth login).',
    );
  }
  console.log(`Fetching GitHub data for ${config.username} (token from ${auth.source})`);

  const [profile, mosaic, readme] = await Promise.all([
    fetchProfile({
      token: auth.token,
      login: config.username,
      featured: config.projects.featured.map((entry) => fullName(entry.repo, config.username)),
      languages: config.languages,
    }),
    loadMosaic(),
    readFile(path.join(ROOT, 'README.md'), 'utf8').catch(() => null),
  ]);

  // Render everything before touching the disk: a failure above or here
  // leaves the previous, working files in place.
  const { outputs, projects } = renderAll({ profile, mosaic, readme });
  const changed = await writeChanged(outputs);
  const removed = await removeStaleLinkCards(outputs);

  const { stats, streak, calendar } = profile;
  console.log(
    `Stats: ${stats.commits} commits, ${stats.pullRequests} PRs, ${stats.issues} issues, ${stats.stars} stars, ${stats.repositories} public repos`,
  );
  console.log(`Languages: ${profile.languages.map((language) => `${language.name} ${language.percent}%`).join(', ')}`);
  console.log(
    `Contributions: ${calendar.total} in the last year, ${streak.total} in total, current streak ${streak.current.days}, longest ${streak.longest.days}`,
  );
  console.log(`Projects: ${projects.map((project) => `${project.name} (${project.visibility})`).join(', ')}`);
  console.log(
    changed.length || removed.length
      ? `Updated ${changed.length} file(s)${removed.length ? `, removed ${removed.length}` : ''}:\n${[...changed, ...removed].map((file) => `  ${file}`).join('\n')}`
      : 'Everything is already up to date.',
  );
}

main().catch((error) => {
  console.error(`generate-profile failed: ${error.message}`);
  process.exitCode = 1;
});
