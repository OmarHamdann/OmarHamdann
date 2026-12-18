// Everything about the profile that is written by hand lives here. Live
// numbers (stats, languages, streak, contributions by year and by weekday,
// pinned repositories) come from GitHub.
// After editing, run: node scripts/generate-profile.mjs

export default {
  username: 'OmarHamdann',
  name: 'Omar Hamdan',
  location: 'Amman, Jordan',
  role: 'Full Stack & AI Engineer',
  focus: 'Agentic AI, RAG, Knowledge Graphs & Scalable Web Systems',
  // hero.svg: the line under the name types these in turn, after the focus
  // itself where it fits on one line. An empty list keeps the line still.
  taglines: ['Agentic AI systems', 'RAG pipelines', 'Knowledge graphs', 'Scalable web systems'],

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

  // stack.svg: `icon` names a mark in scripts/lib/logos.mjs; a name with no
  // mark there is drawn as a tile with the item's first letter. A group with
  // `size: 'large'` is set as one row of bigger boards (up to eight items);
  // the other groups run in rows of ten.
  stack: [
    {
      name: 'AI & Data',
      size: 'large',
      items: [
        { name: 'Agentic AI', icon: 'agent' },
        { name: 'RAG Pipelines', icon: 'retrieval' },
        { name: 'LLMs', icon: 'spark' },
        { name: 'Neo4j / Graph DB', icon: 'neo4j' },
        { name: 'Vector DBs & Embeddings', icon: 'vector' },
        { name: 'MCP & Tool Use', icon: 'mcp' },
        { name: 'Python', icon: 'python' },
        { name: 'OpenCV', icon: 'opencv' },
      ],
    },
    {
      name: 'Full Stack & Cloud',
      items: [
        { name: 'TypeScript', icon: 'typescript' },
        { name: 'JavaScript', icon: 'javascript' },
        { name: 'React', icon: 'react' },
        { name: 'Next.js', icon: 'nextjs' },
        { name: 'Node.js', icon: 'nodejs' },
        { name: 'NestJS', icon: 'nestjs' },
        { name: 'Express', icon: 'express' },
        { name: 'Bun', icon: 'bun' },
        { name: 'GraphQL', icon: 'graphql' },
        { name: 'Socket.io', icon: 'socketio' },

        { name: 'Redux', icon: 'redux' },
        { name: 'React Query', icon: 'reactquery' },
        { name: 'React Router', icon: 'reactrouter' },
        { name: 'Tailwind CSS', icon: 'tailwind' },
        { name: 'Sass', icon: 'sass' },
        { name: 'Bootstrap', icon: 'bootstrap' },
        { name: 'HTML', icon: 'html' },
        { name: 'CSS', icon: 'css' },
        { name: 'D3.js', icon: 'd3' },
        { name: 'Vite', icon: 'vite' },

        { name: 'PostgreSQL', icon: 'postgresql' },
        { name: 'MySQL', icon: 'mysql' },
        { name: 'MongoDB', icon: 'mongodb' },
        { name: 'Redis', icon: 'redis' },
        { name: 'SQL Server', icon: 'sqlserver' },
        { name: 'C#', icon: 'csharp' },
        { name: 'ASP.NET Core', icon: 'dotnet' },
        { name: 'Java', icon: 'java' },
        { name: 'ColdFusion', icon: 'coldfusion' },
        { name: 'Passport', icon: 'passport' },

        { name: 'Flutter', icon: 'flutter' },
        { name: 'Dart', icon: 'dart' },
        { name: 'jQuery', icon: 'jquery' },
        { name: 'Pug', icon: 'pug' },
        { name: 'Figma', icon: 'figma' },
        { name: 'Adobe XD', icon: 'adobexd' },
        { name: 'Docker', icon: 'docker' },
        { name: 'GitHub Actions', icon: 'githubactions' },
        { name: 'Git', icon: 'git' },
        { name: 'GitHub', icon: 'github' },

        { name: 'Linux', icon: 'linux' },
        { name: 'Ubuntu', icon: 'ubuntu' },
        { name: 'Bash', icon: 'bash' },
        { name: 'Postman', icon: 'postman' },
        { name: 'Heroku', icon: 'heroku' },
        { name: 'VS Code', icon: 'vscode' },
        { name: 'ESLint', icon: 'eslint' },
        { name: 'Prettier', icon: 'prettier' },
        { name: 'Mocha', icon: 'mocha' },
        { name: 'Chai', icon: 'chai' },
      ],
    },
  ],

  // stats-and-langs.svg: how the language waffle is ranked.
  //   sizeWeight 1, countWeight 0  ranks purely by bytes of code
  //   sizeWeight 0.5, countWeight 0.5  balances bytes with how many repositories use the language
  languages: { top: 5, sizeWeight: 0.5, countWeight: 0.5, exclude: [] },

  // activity.svg: your newest commit in each of your public repositories,
  // the `limit` most recent. Forks, private repositories and this profile
  // repository are never shown; `exclude` names others to leave out. The
  // messages are shown as they were written.
  activity: { limit: 5, exclude: [] },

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

  // Footer contact cards, left to right. `id` names the SVG file
  // (link-<id>.svg), `icon` a mark in scripts/lib/logos.mjs.
  links: [
    { id: 'portfolio', label: 'Portfolio', icon: 'portfolio', url: 'https://omarhamdanportfolio.netlify.app/' },
    { id: 'linkedin', label: 'LinkedIn', icon: 'linkedin', url: 'https://linkedin.com/in/omarhaamdan' },
    { id: 'email', label: 'Email', icon: 'mail', url: 'mailto:omar.haamdan@gmail.com' },
    { id: 'codepen', label: 'CodePen', icon: 'codepen', url: 'https://codepen.io/omar-labib' },
    { id: 'codewars', label: 'Codewars', icon: 'codewars', url: 'https://www.codewars.com/users/OmarHaamdan' },
    { id: 'hackerrank', label: 'HackerRank', icon: 'hackerrank', url: 'https://www.hackerrank.com/omarlabibhamdan' },
  ],

  // The DevCard is drawn and refreshed by its own workflow
  // (.github/workflows/main.yml). The README shows that file as it is, linked
  // to the profile it describes. Set this to null to leave the card out.
  devcard: {
    file: 'devcard.svg',
    url: 'https://app.daily.dev/omarhamdann',
    width: 250,
  },

  // footer.svg: the three lines the status bar plays.
  footer: ['git push origin main', 'Writing objects: 100%, done.', 'Everything up-to-date'],
};
