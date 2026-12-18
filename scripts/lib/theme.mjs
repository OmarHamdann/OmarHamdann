// Design tokens for the two GitHub color modes.
//
// `cells` is the contribution ramp: index 0 is an empty day, 1 to 4 rise in
// intensity. Every square in every section is drawn from this ramp, which is
// what keeps the seven SVGs reading as one system.

export const THEMES = {
  dark: {
    id: 'dark',
    canvas: '#0d1117',
    card: '#161b22',
    line: '#30363d',
    rule: '#21262d',
    ink: '#e6edf3',
    muted: '#8b949e',
    faint: '#6e7681',
    accent: '#ff3b3b',
    accentInk: '#ff6b6b',
    cells: ['#161b22', '#571325', '#9f1239', '#e11d48', '#ff3b3b'],
    // For avatars ranked by brightness (photos, cut-outs): rank 1 dark .. 4
    // bright to contribution level. On a dark canvas the bright parts glow; on
    // a light canvas the dark parts carry the ink, so both modes show a
    // positive image. Avatars ranked by contrast do not use this table.
    mosaicLevels: [0, 1, 2, 3, 4],
    meter: '#e11d48',
    iconAccent: { dim: '#9f1239', main: '#ff3b3b', hi: '#ffd0d0' },
    iconNeutral: { dim: '#484f58', main: '#8b949e', hi: '#e6edf3' },
    otherSwatch: '#6e7681',
    // Language colors: the lightness range that reads on this canvas, and
    // which way a color moves when it sits too close to another one.
    chart: { band: [0.5, 0.9], prefer: 1 },
    // Brand colors of the stack marks: dark ones are lifted until they read here.
    markBand: [0.62, 1],
    shimmer: '#ffffff',
    shimmerPeak: 0.22,
    glow: true,
  },
  light: {
    id: 'light',
    canvas: '#ffffff',
    card: '#f6f8fa',
    line: '#d0d7de',
    rule: '#d8dee4',
    ink: '#1f2328',
    muted: '#656d76',
    faint: '#8c959f',
    accent: '#e5383b',
    accentInk: '#cf222e',
    cells: ['#ebedf0', '#ffcfc7', '#ff9f90', '#ff6b5c', '#e5383b'],
    mosaicLevels: [0, 4, 3, 2, 1],
    meter: '#e5383b',
    iconAccent: { dim: '#ff9f90', main: '#e5383b', hi: '#8f1d2c' },
    iconNeutral: { dim: '#afb8c1', main: '#6e7781', hi: '#24292f' },
    otherSwatch: '#8c959f',
    chart: { band: [0.42, 0.84], prefer: -1 },
    // Pale brand colors are deepened until they read on white.
    markBand: [0, 0.7],
    shimmer: '#ffffff',
    shimmerPeak: 0.45,
    glow: false,
  },
};

// Every section is drawn twice, for two widths of the README column. All the
// SVGs of a layout share its canvas width, so the sections line up.
export const LAYOUTS = {
  // 846px is the width of the profile README column on a desktop GitHub page,
  // which keeps the squares on whole pixels there.
  desktop: { id: 'desktop', width: 846, directory: '' },
  // Where the column is narrow (a phone, or a tablet that gives part of its
  // width to the profile sidebar) the desktop cards would shrink until their
  // small type is unreadable. These are drawn for 360px instead: the same
  // content, set taller. readme.mjs decides which screens get them.
  phone: { id: 'phone', width: 360, directory: 'phone/' },
};
