// Everything about the profile that is written by hand lives here. Live
// numbers (stats, languages, streak, pinned repositories) come from GitHub.
// After editing, run: node scripts/generate-profile.mjs

export default {
  username: 'OmarHamdann',
  name: 'Omar Hamdan',
  location: 'Amman, Jordan',
  role: 'Full Stack & AI Engineer',
  focus: 'Agentic AI, RAG, Knowledge Graphs & Scalable Web Systems',

  // about.svg: newest first, like `git log`. Kept company-agnostic on purpose:
  // roles and scope only, no employer or client names.
  timeline: [
    {
      ref: 'HEAD -> main',
      title: 'Full Stack & AI Engineer',
      body: 'Architecting Agentic AI systems, RAG pipelines, Neo4j knowledge graphs, vector search, and LLM-powered full-stack applications',
    },
    {
      ref: 'feat(frontend)',
      title: 'Senior Frontend & Systems Engineer',
      body: 'Leading enterprise-scale Next.js / TypeScript platforms, monorepo architectures, real-time async workflows, and hardware integrations',
    },
    {
      ref: 'feat(lead)',
      title: 'Frontend Team Lead & Core Architect',
      body: 'Built core enterprise logistics platforms from scratch and led frontend engineering teams (3.5+ years)',
    },
    {
      ref: 'init(edu)',
      title: 'B.Sc. in Computer Science & Certifications',
      body: 'Computer Science degree (3.8 GPA, Excellent), University of Helsinki Full Stack Open (15 ECTS credits), and Anthropic Academy certifications',
    },
  ],

  // stack.svg: `icon` names a pixel icon in scripts/lib/glyphs.mjs.
  stack: [
    {
      name: 'AI & Data',
      items: [
        { name: 'Agentic AI', icon: 'agent' },
        { name: 'RAG Pipelines', icon: 'retrieval' },
        { name: 'LLMs', icon: 'spark' },
        { name: 'Neo4j / Graph DB', icon: 'graph' },
        { name: 'Vector DBs & Embeddings', icon: 'vector' },
        { name: 'MCP & Tool Use', icon: 'plug' },
        { name: 'Python', icon: 'python' },
        { name: 'OpenCV', icon: 'vision' },
      ],
    },
    {
      name: 'Full Stack & Cloud',
      items: [
        { name: 'TypeScript', icon: 'typescript' },
        { name: 'React', icon: 'react' },
        { name: 'Next.js', icon: 'next' },
        { name: 'Node.js', icon: 'node' },
        { name: 'Bun', icon: 'bun' },
        { name: 'GraphQL', icon: 'graphql' },
        { name: 'PostgreSQL', icon: 'database' },
        { name: 'Docker', icon: 'docker' },
        { name: 'Tailwind CSS', icon: 'tailwind' },
        { name: 'GitHub Actions', icon: 'actions' },
      ],
    },
  ],

  // stats-and-langs.svg: how the language waffle is ranked.
  //   sizeWeight 1, countWeight 0  ranks purely by bytes of code
  //   sizeWeight 0.5, countWeight 0.5  balances bytes with how many repositories use the language
  languages: { top: 5, sizeWeight: 0.5, countWeight: 0.5, exclude: [] },

  // projects.svg: up to `limit` cards. Featured projects are shown in order;
  // up to `maxPinned` slots go to repositories pinned on the GitHub profile.
  // For a featured repository, `description` and `language` are used when
  // GitHub has none, or while the repository is not public yet.
  projects: {
    limit: 4,
    maxPinned: 2,
    // 'self' shows only pins from this account; 'any' also shows pins owned by organizations.
    pinnedOwners: 'self',
    featured: [
      {
        repo: 'VanishCam',
        description: 'Real-time computer vision built with OpenCV.',
        language: 'Python',
      },
      {
        repo: 'mouse_jiggler',
        description: 'Idle-aware Python script that keeps your computer awake and pauses the moment you touch the mouse.',
      },
      {
        repo: 'GraphQL-NestJS',
        description: 'GraphQL API built with NestJS, Apollo and TypeORM: resolvers, DTOs and a code-first schema.',
      },
      {
        repo: 'figma-json-to-i18n-json',
        description: 'Turns Figma JSON exports into i18n locale files, one per language (EN.json, AR.json).',
      },
    ],
  },

  // Footer contact cards, left to right. `id` names the SVG file (link-<id>.svg).
  links: [
    { id: 'portfolio', label: 'Portfolio', icon: 'window', url: 'https://omarhamdanportfolio.netlify.app/' },
    { id: 'linkedin', label: 'LinkedIn', icon: 'linkedin', url: 'https://linkedin.com/in/omarhaamdan' },
    { id: 'email', label: 'Email', icon: 'mail', url: 'mailto:omar.haamdan@gmail.com' },
    { id: 'codepen', label: 'CodePen', icon: 'cube', url: 'https://codepen.io/omar-labib' },
    { id: 'codewars', label: 'Codewars', icon: 'sword', url: 'https://www.codewars.com/users/OmarHaamdan' },
    { id: 'hackerrank', label: 'HackerRank', icon: 'letterH', url: 'https://www.hackerrank.com/omarlabibhamdan' },
  ],

  // footer.svg: the three lines the status bar plays.
  // The DevCard is drawn and refreshed by its own workflow
  // (.github/workflows/main.yml). The README shows that file as it is, linked
  // to the profile it describes. Set this to null to leave the card out.
  devcard: {
    file: 'devcard.svg',
    url: 'https://app.daily.dev/omarhamdann',
    width: 250,
  },

  footer: ['git push origin main', 'Writing objects: 100%, done.', 'Everything up-to-date'],
};
