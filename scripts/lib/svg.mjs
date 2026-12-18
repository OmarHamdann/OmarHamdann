// Small SVG toolkit shared by every section: escaping, text metrics, the
// rounded-square path builder, and the panel chrome (border, header strip).

import { createHash } from 'node:crypto';

export const SANS =
  "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif";
export const MONO =
  "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";

// Average advance of the monospace stacks above, in em.
const MONO_ADVANCE = 0.602;

// Escapes text for SVG and HTML. Long dashes are also replaced with a plain
// hyphen here, so text that arrives from GitHub (repository descriptions) can
// never bring one into the generated files.
export const esc = (value) =>
  String(value)
    .replace(/\s*[\u2013\u2014]\s*/g, ' - ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Formats a coordinate with at most two decimals and no trailing zeros. */
export const n = (value) => {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

export const formatCount = (value) => Math.round(value).toLocaleString('en-US');

/** Deterministic PRNG (mulberry32) so repeated runs produce identical SVGs. */
export function prng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable, commit-looking short hash derived from any text. */
export const shortHash = (text) => createHash('sha1').update(text).digest('hex').slice(0, 7);

// ---------------------------------------------------------------------------
// Text metrics
// ---------------------------------------------------------------------------
// SVGs embedded with <img> cannot measure text, so wrapping and truncation use
// Helvetica advance widths (per 1000 units, ASCII 32 to 126), widened a little
// because the system UI fonts GitHub visitors see (San Francisco, Segoe UI,
// Noto Sans) run slightly wider at small sizes.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const SYSTEM_FONT_ALLOWANCE = 1.06;

export function textWidth(text, size, weight = 400) {
  let units = 0;
  for (const char of String(text)) {
    const code = char.codePointAt(0);
    units += code >= 32 && code <= 126 ? HELVETICA[code - 32] : 600;
  }
  return (units / 1000) * size * SYSTEM_FONT_ALLOWANCE * (weight >= 600 ? 1.06 : 1);
}

export const monoWidth = (text, size) => String(text).length * size * MONO_ADVANCE;

/**
 * Greedy word wrap against an estimated pixel width. When the text does not
 * fit in `maxLines`, the last line is cut at a word boundary and given an
 * ellipsis. A lone short word on the last line is pulled together with the
 * word before it, so paragraphs never end on an orphan.
 */
export function wrapText(text, { maxWidth, size, weight = 400, maxLines = Infinity }) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const fits = (line) => textWidth(line, size, weight) <= maxWidth;
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || fits(candidate)) current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.includes(' ') && !fits(`${last}…`)) last = last.slice(0, last.lastIndexOf(' '));
    kept[maxLines - 1] = `${last.replace(/[\s.,;:]+$/, '')}…`;
    return kept;
  }

  if (lines.length > 1) {
    const last = lines[lines.length - 1];
    const previous = lines[lines.length - 2];
    if (!last.includes(' ') && previous.includes(' ') && textWidth(last, size, weight) < maxWidth * 0.18) {
      const cut = previous.lastIndexOf(' ');
      lines[lines.length - 2] = previous.slice(0, cut);
      lines[lines.length - 1] = `${previous.slice(cut + 1)} ${last}`;
    }
  }
  return lines;
}

/** Cuts a single line to fit a width, adding an ellipsis when it had to. */
export function fitText(text, { maxWidth, size, weight = 400 }) {
  let value = String(text);
  if (textWidth(value, size, weight) <= maxWidth) return value;
  while (value.length > 1 && textWidth(`${value}…`, size, weight) > maxWidth) value = value.slice(0, -1);
  return `${value.trimEnd()}…`;
}

// ---------------------------------------------------------------------------
// Drawing primitives
// ---------------------------------------------------------------------------

/**
 * Path data for many rounded squares at once. Each square is drawn as a
 * smaller sharp square; a round-joined stroke of width 2 * radius, in the fill
 * color, grows it back to full size with rounded corners. One <path> can then
 * carry hundreds of tiles, and animating its stroke width makes them all pop.
 */
export function squaresPath(cells, size, radius) {
  const inner = n(size - 2 * radius);
  let d = '';
  for (const [x, y] of cells) d += `M${n(x + radius)} ${n(y + radius)}h${inner}v${inner}h-${inner}z`;
  return d;
}

export function square(x, y, size, fill, { rx = 2, attrs = '' } = {}) {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="${n(rx)}" fill="${fill}"${attrs ? ` ${attrs}` : ''}/>`;
}

export function text(content, { x, y, size, fill, weight, anchor, mono = false, attrs = '' }) {
  return (
    `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" fill="${fill}"` +
    (weight ? ` font-weight="${weight}"` : '') +
    (anchor ? ` text-anchor="${anchor}"` : '') +
    (mono ? ` font-family="${MONO}"` : '') +
    (attrs ? ` ${attrs}` : '') +
    `>${content}</text>`
  );
}

/** Bordered, rounded panel that every section sits on. */
export function panel(theme, { x = 0, y = 0, w, h }) {
  return `<rect x="${n(x + 0.5)}" y="${n(y + 0.5)}" width="${n(w - 1)}" height="${n(h - 1)}" rx="10" fill="${theme.canvas}" stroke="${theme.line}"/>`;
}

export const HEADER_HEIGHT = 40;

/**
 * Terminal-style header strip: an accent square and the section name on the
 * left, the shell command that "produced" the section on the right, and an
 * optional output pill after the command.
 */
export function header(theme, { x = 0, y = 0, w, title, command, output }) {
  const parts = [
    square(x + 20, y + 15, 10, theme.accent),
    text(esc(title), { x: x + 38, y: y + 24.5, size: 13, weight: 600, fill: theme.ink, mono: true }),
  ];
  let right = x + w - 20;
  if (output !== undefined && output !== null) {
    const label = String(output);
    const pillWidth = Math.round(monoWidth(label, 11) + 14);
    parts.push(
      `<rect x="${n(right - pillWidth)}" y="${n(y + 11)}" width="${pillWidth}" height="18" rx="9" fill="${theme.card}" stroke="${theme.line}"/>`,
      text(esc(label), {
        x: right - pillWidth / 2,
        y: y + 24,
        size: 11,
        weight: 600,
        fill: theme.ink,
        anchor: 'middle',
        mono: true,
      }),
    );
    right -= pillWidth + 8;
  }
  if (command) {
    parts.push(
      text(`<tspan fill="${theme.faint}">$ </tspan>${esc(command)}`, {
        x: right,
        y: y + 24.5,
        size: 12,
        fill: theme.muted,
        anchor: 'end',
        mono: true,
      }),
    );
  }
  parts.push(
    `<line x1="${n(x + 1)}" y1="${n(y + HEADER_HEIGHT + 0.5)}" x2="${n(x + w - 1)}" y2="${n(y + HEADER_HEIGHT + 0.5)}" stroke="${theme.rule}"/>`,
  );
  return parts.join('');
}

const REDUCED_MOTION = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';

/**
 * Wraps section markup in a complete SVG document. `css` holds the section's
 * keyframes; every animation is written so that the resting state (no CSS, or
 * reduced motion) is the finished picture.
 */
export function svgDocument({ width, height, title, desc, css = '', defs = '', body }) {
  const style = css ? `<style>${css}${REDUCED_MOTION}</style>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}" ` +
    `fill="none" font-family="${SANS}" role="img" aria-labelledby="t d">` +
    `<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>` +
    style +
    (defs ? `<defs>${defs}</defs>` : '') +
    body +
    `</svg>\n`
  );
}
