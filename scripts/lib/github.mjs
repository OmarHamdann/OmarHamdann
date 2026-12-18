// Everything that talks to GitHub: token lookup, the GraphQL queries, and the
// arithmetic that turns raw API data into the numbers the SVGs print.

import { execFileSync } from 'node:child_process';

const ENDPOINT = 'https://api.github.com/graphql';
const USER_AGENT = 'profile-readme-generator';
const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const REPO_FIELDS = `
  name
  nameWithOwner
  description
  url
  isPrivate
  isFork
  isArchived
  stargazerCount
  forkCount
  pushedAt
  owner { login }
  primaryLanguage { name color }
`;

/**
 * The tokens to try, best first. GH_STATS_TOKEN (a personal token, optional)
 * also sees private activity; GITHUB_TOKEN (what Actions provides) sees
 * public data. On a developer machine the GitHub CLI login is used when no
 * token is set. The caller moves on to the next token when GitHub rejects one.
 */
export function resolveTokens(env = process.env) {
  const tokens = [];
  for (const name of ['GH_STATS_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN']) {
    if (env[name] && !tokens.some((entry) => entry.token === env[name])) tokens.push({ token: env[name], source: name });
  }
  if (tokens.length > 0) return tokens;
  try {
    const token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (token) tokens.push({ token, source: 'gh auth token' });
  } catch {
    // The GitHub CLI is not installed or not logged in.
  }
  return tokens;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs one GraphQL query, retrying transient failures a couple of times. */
async function graphql(token, query, variables = {}, { tolerateNotFound = false } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 401) {
        throw Object.assign(new Error('GitHub rejected the token (HTTP 401). It is invalid, expired or revoked.'), { fatal: true, badToken: true });
      }
      if (!response.ok) throw new Error(`GitHub API responded with HTTP ${response.status}`);
      const payload = await response.json();
      const errors = (payload.errors ?? []).filter((error) => !(tolerateNotFound && error.type === 'NOT_FOUND'));
      if (errors.length) {
        // A token without the scopes or the access this query needs will not
        // start working on a retry, but another token may still succeed.
        const badToken = errors.some((error) => error.type === 'INSUFFICIENT_SCOPES' || error.type === 'FORBIDDEN');
        throw Object.assign(new Error(`GitHub API error: ${errors.map((error) => error.message).join('; ')}`), {
          fatal: badToken || errors.some((error) => error.type === 'NOT_FOUND'),
          badToken,
        });
      }
      return payload.data;
    } catch (error) {
      if (error.fatal) throw error;
      lastError = error;
      if (attempt < 3) await sleep(1500 * attempt);
    }
  }
  throw lastError;
}

async function fetchOverview(token, login) {
  const data = await graphql(
    token,
    `query Overview($login: String!) {
      user(login: $login) {
        login
        name
        pullRequests { totalCount }
        issues { totalCount }
        publicRepositories: repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
        contributionsCollection {
          contributionYears
          contributionCalendar {
            totalContributions
            weeks { contributionDays { date weekday contributionCount contributionLevel } }
          }
        }
        pinnedItems(first: 6, types: REPOSITORY) { nodes { ... on Repository { ${REPO_FIELDS} } } }
      }
    }`,
    { login },
  );
  if (!data.user) throw new Error(`GitHub user "${login}" was not found`);
  return data.user;
}

/** Every repository the user owns, forks included, with language sizes. */
async function fetchRepositories(token, login) {
  const repositories = [];
  let cursor = null;
  do {
    const data = await graphql(
      token,
      `query Repositories($login: String!, $cursor: String) {
        user(login: $login) {
          repositories(ownerAffiliations: OWNER, first: 100, after: $cursor, orderBy: { field: STARGAZERS, direction: DESC }) {
            pageInfo { hasNextPage endCursor }
            nodes {
              ${REPO_FIELDS}
              languages(first: 12, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
            }
          }
        }
      }`,
      { login, cursor },
    );
    const page = data.user.repositories;
    repositories.push(...page.nodes);
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);
  return repositories;
}

/** Contribution totals and day counts for each year the account has activity. */
async function fetchYears(token, login, years) {
  const results = [];
  for (let start = 0; start < years.length; start += 4) {
    const batch = years.slice(start, start + 4);
    const fields = batch
      .map(
        (year) => `y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") {
          totalCommitContributions
          restrictedContributionsCount
          contributionCalendar { weeks { contributionDays { date contributionCount } } }
        }`,
      )
      .join('\n');
    const data = await graphql(token, `query Years($login: String!) { user(login: $login) { ${fields} } }`, { login });
    for (const year of batch) results.push(data.user[`y${year}`]);
  }
  return results;
}

/** Looks up specific repositories by "owner/name"; missing or private ones come back as null. */
async function fetchRepositoriesByName(token, names) {
  const valid = names.filter((name) => /^[\w.-]+\/[\w.-]+$/.test(name));
  if (valid.length === 0) return new Map();
  const fields = valid
    .map((fullName, index) => {
      const [owner, name] = fullName.split('/');
      return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${REPO_FIELDS} }`;
    })
    .join('\n');
  const data = await graphql(token, `query Featured { ${fields} }`, {}, { tolerateNotFound: true });
  return new Map(valid.map((fullName, index) => [fullName.toLowerCase(), data?.[`r${index}`] ?? null]));
}

const MERGE = /^Merge (pull request|branch|remote-tracking branch|tag) /i;

/**
 * The newest commit of the user's own in each of their public repositories,
 * newest first, up to `limit`. Forks and private repositories are never
 * read. Merge commits are passed over, and so are commits by anyone else,
 * such as the bots that keep generated files fresh. `exclude` names
 * repositories to leave out; the profile repository itself always is.
 */
async function fetchActivity(token, login, name, { limit = 5, exclude = [] } = {}) {
  if (limit <= 0) return [];
  const data = await graphql(
    token,
    `query Activity($login: String!) {
      user(login: $login) {
        repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 20, orderBy: { field: PUSHED_AT, direction: DESC }) {
          nodes {
            name
            isPrivate
            defaultBranchRef { target { ... on Commit { history(first: 20) { nodes { oid message committedDate author { name user { login } } } } } } }
          }
        }
      }
    }`,
    { login },
  );
  const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  const skipped = new Set([login, ...exclude].map((repo) => repo.toLowerCase()));
  // A commit made under an e-mail address that is not on the account has no
  // user; the author name then has to match the profile name.
  const own = (author) => (author?.user ? same(author.user.login, login) : Boolean(name) && same(author?.name, name));
  return data.user.repositories.nodes
    .filter((repository) => !repository.isPrivate && !skipped.has(repository.name.toLowerCase()))
    .flatMap((repository) => {
      const commits = repository.defaultBranchRef?.target?.history?.nodes ?? [];
      const commit = commits.find((entry) => own(entry.author) && !MERGE.test(entry.message));
      if (!commit) return [];
      return [{ repo: repository.name, hash: commit.oid.slice(0, 7), message: commit.message.split('\n')[0].trim(), date: commit.committedDate.slice(0, 10) }];
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

/**
 * Ranks languages across the user's own (non-fork) repositories and returns
 * whole percentages that add up to 100, with the tail folded into "Other".
 *
 * score = bytes ^ sizeWeight * repositories ^ countWeight. Pure byte counts
 * (1, 0) let a single large repository swamp everything; the default (0.5,
 * 0.5) balances how much code there is with how often the language is used.
 */
export function rankLanguages(repositories, { sizeWeight = 0.5, countWeight = 0.5, top = 5, exclude = [] } = {}) {
  const excluded = new Set(exclude.map((name) => name.toLowerCase()));
  const totals = new Map();
  for (const repository of repositories) {
    if (repository.isFork) continue;
    for (const edge of repository.languages?.edges ?? []) {
      const { name, color } = edge.node;
      if (excluded.has(name.toLowerCase())) continue;
      const entry = totals.get(name) ?? { name, color, size: 0, count: 0 };
      entry.size += edge.size;
      entry.count += 1;
      totals.set(name, entry);
    }
  }
  const ranked = [...totals.values()]
    .map((entry) => ({ ...entry, score: entry.size ** sizeWeight * entry.count ** countWeight }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  if (ranked.length === 0) return [];

  const shown = ranked.slice(0, top).map(({ name, color, score }) => ({ name, color, score }));
  const tail = ranked.slice(top).reduce((sum, entry) => sum + entry.score, 0);
  if (tail > 0) shown.push({ name: 'Other', color: null, score: tail });

  // Largest remainder rounding keeps the total at exactly 100.
  const total = shown.reduce((sum, entry) => sum + entry.score, 0);
  const exact = shown.map((entry) => (entry.score / total) * 100);
  const percents = exact.map(Math.floor);
  const byRemainder = exact.map((value, index) => [value - Math.floor(value), index]).sort((a, b) => b[0] - a[0]);
  for (let i = 0, missing = 100 - percents.reduce((sum, value) => sum + value, 0); i < missing; i++) {
    percents[byRemainder[i % byRemainder.length][1]] += 1;
  }
  // Anything listed gets at least one square, taken from the largest share.
  percents.forEach((value, index) => {
    if (value === 0) {
      percents[index] = 1;
      percents[percents.indexOf(Math.max(...percents))] -= 1;
    }
  });
  return shown.map(({ name, color }, index) => ({ name, color, percent: percents[index] }));
}

/**
 * Current and longest runs of consecutive days with at least one
 * contribution. `days` is sorted by date and ends today; a quiet today does
 * not break the current streak until the day is over.
 */
export function computeStreaks(days) {
  const empty = { days: 0, start: null, end: null };
  let longest = empty;
  let run = empty;
  for (const day of days) {
    if (day.count > 0) {
      run = run.days ? { days: run.days + 1, start: run.start, end: day.date } : { days: 1, start: day.date, end: day.date };
      if (run.days > longest.days) longest = run;
    } else {
      run = empty;
    }
  }

  let current = empty;
  let index = days.length - 1;
  if (index >= 0 && days[index].count === 0) index -= 1;
  for (; index >= 0 && days[index].count > 0; index--) {
    current = { days: current.days + 1, start: days[index].date, end: current.end ?? days[index].date };
  }
  return { current, longest };
}

/**
 * The day-by-day history added up two ways: by calendar year, from the first
 * year with a contribution to the year of the last day, and by day of the
 * week, Sunday first as on the contribution graph. A year with nothing in it
 * keeps its place between two active ones. With no contribution at all there
 * are no years.
 */
export function summarizeHistory(days) {
  const perYear = new Map();
  const weekdays = Array(7).fill(0);
  for (const { date, count } of days) {
    const year = Number(date.slice(0, 4));
    perYear.set(year, (perYear.get(year) ?? 0) + count);
    weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()] += count;
  }
  const active = [...perYear].filter(([, count]) => count > 0).map(([year]) => year);
  const years = [];
  if (active.length) {
    const last = Number(days.at(-1).date.slice(0, 4));
    for (let year = Math.min(...active); year <= last; year++) years.push({ year, count: perYear.get(year) ?? 0 });
  }
  return { years, weekdays };
}

/** Fetches everything the profile needs and reduces it to render-ready data. */
export async function fetchProfile({ token, login, featured = [], languages = {}, activity = {} }) {
  const overview = await fetchOverview(token, login);
  const collection = overview.contributionsCollection;
  const [repositories, years, featuredByName, commits] = await Promise.all([
    fetchRepositories(token, login),
    fetchYears(token, login, collection.contributionYears),
    fetchRepositoriesByName(token, featured),
    fetchActivity(token, login, overview.name, activity),
  ]);

  const weeks = collection.contributionCalendar.weeks.map((week) =>
    week.contributionDays.map((day) => ({
      date: day.date,
      weekday: day.weekday,
      count: day.contributionCount,
      level: LEVELS[day.contributionLevel] ?? 0,
    })),
  );
  const today = weeks.at(-1).at(-1).date;

  // Merge the yearly calendars into one day-by-day history up to today.
  const history = new Map();
  for (const year of years) {
    for (const week of year.contributionCalendar.weeks) {
      for (const day of week.contributionDays) {
        if (day.date <= today) history.set(day.date, Math.max(history.get(day.date) ?? 0, day.contributionCount));
      }
    }
  }
  const days = [...history.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));

  return {
    login: overview.login,
    name: overview.name,
    stats: {
      // Private activity is only reported by GitHub as one combined count, so
      // it is added to the commit total (most private contributions are commits).
      commits: years.reduce((sum, year) => sum + year.totalCommitContributions + year.restrictedContributionsCount, 0),
      pullRequests: overview.pullRequests.totalCount,
      issues: overview.issues.totalCount,
      stars: repositories.reduce((sum, repository) => sum + repository.stargazerCount, 0),
      repositories: overview.publicRepositories.totalCount,
    },
    languages: rankLanguages(repositories, languages),
    languageColors: new Map(
      repositories.flatMap((repository) => (repository.languages?.edges ?? []).map((edge) => [edge.node.name, edge.node.color])),
    ),
    calendar: { total: collection.contributionCalendar.totalContributions, weeks },
    streak: { total: days.reduce((sum, day) => sum + day.count, 0), ...computeStreaks(days) },
    history: summarizeHistory(days),
    activity: commits,
    today,
    repositories: {
      pinned: overview.pinnedItems.nodes.filter(Boolean),
      featured: featuredByName,
      owned: repositories,
    },
  };
}
