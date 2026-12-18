// Chooses which repositories fill the projects grid and shapes them into
// cards. Featured projects come from the config; pinned repositories come
// from GitHub; the user's own top repositories fill any slot still empty.

// GitHub's colors for common languages, used when a featured project is not
// public yet and the API cannot tell us its language color.
const LANGUAGE_COLORS = {
  Python: '#3572A5',
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Swift: '#F05138',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  Kotlin: '#A97BFF',
  'C#': '#178600',
  'C++': '#f34b7d',
  HTML: '#e34c26',
  CSS: '#663399',
  Shell: '#89e051',
  'Jupyter Notebook': '#DA5B0B',
};

const key = (fullName) => fullName.toLowerCase();

/** "name" means a repository of the profile owner; "owner/name" is taken as is. */
export const fullName = (repo, login) => (repo.includes('/') ? repo : `${login}/${repo}`);

function liveCard(repository, login, fallback = {}) {
  return {
    name: repository.owner.login.toLowerCase() === login.toLowerCase() ? repository.name : repository.nameWithOwner,
    description: repository.description || fallback.description || '',
    language: repository.primaryLanguage ?? null,
    stars: repository.stargazerCount,
    forks: repository.forkCount,
    visibility: repository.isArchived ? 'Public archive' : 'Public',
    url: repository.url,
  };
}

/**
 * Returns up to `limit` cards. Up to `maxPinned` slots are held for pinned
 * repositories, featured projects take the others in config order, and
 * leftovers are filled first with more pins, then with the user's most
 * starred public repositories.
 */
export function selectProjects({ login, settings, pinned, featuredLookup, owned, languageColors = new Map() }) {
  const limit = settings.limit ?? 4;
  const taken = new Set();
  const take = (id, card) => {
    if (taken.has(id)) return null;
    taken.add(id);
    return card;
  };

  const featuredCards = (settings.featured ?? [])
    .map((entry) => {
      const id = key(fullName(entry.repo, login));
      const repository = featuredLookup.get(id);
      if (repository && !repository.isPrivate) return { id, card: liveCard(repository, login, entry) };
      // Not on GitHub yet, or private: show the config text and never the
      // private repository's own details.
      if (!entry.description) return null;
      const color = languageColors.get(entry.language) ?? LANGUAGE_COLORS[entry.language] ?? null;
      return {
        id,
        card: {
          name: entry.repo.split('/').pop(),
          description: entry.description,
          language: entry.language ? { name: entry.language, color } : null,
          stars: 0,
          forks: 0,
          visibility: 'Private',
          url: null,
        },
      };
    })
    .filter(Boolean);

  const pinnedCards = pinned
    .filter((repository) => !repository.isPrivate)
    .filter((repository) => settings.pinnedOwners === 'any' || repository.owner.login.toLowerCase() === login.toLowerCase())
    .map((repository) => ({ id: key(repository.nameWithOwner), card: liveCard(repository, login) }));

  const ownCards = owned
    .filter((repository) => !repository.isPrivate && !repository.isFork && !repository.isArchived)
    .filter((repository) => key(repository.nameWithOwner) !== key(`${login}/${login}`))
    .sort((a, b) => b.stargazerCount - a.stargazerCount || b.pushedAt.localeCompare(a.pushedAt))
    .map((repository) => ({ id: key(repository.nameWithOwner), card: liveCard(repository, login) }));

  const reserved = Math.min(pinnedCards.length, settings.maxPinned ?? 2, limit);
  const cards = [];
  const add = (candidates, room) => {
    for (const { id, card } of candidates) {
      if (cards.length >= room) break;
      const taking = take(id, card);
      if (taking) cards.push(taking);
    }
  };
  add(featuredCards, limit - reserved);
  add(pinnedCards, limit);
  add(featuredCards, limit);
  add(ownCards, limit);
  return cards;
}
