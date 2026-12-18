// Small SVG toolkit shared by every section: escaping, text metrics, the
// rounded-square path builder, and the panel chrome (border, header strip).

import { createHash } from 'node:crypto';

export const SANS =
  "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif";
export const MONO =
  "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";

// Average advance of the monospace stacks above, in em.
export const MONO_ADVANCE = 0.602;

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

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------
// Every card replays one story on a loop, like a terminal under `watch`: its
// command is typed, the output builds, holds, and is cleared for the next run.
// Times are milliseconds from the start of the card's cycle. Without animation
// (no CSS, or reduced motion) every part rests in its finished state.

/** A moment in a cycle as a keyframe percentage. */
export const share = (ms, cycle) => `${n((ms / cycle) * 100)}%`;

/**
 * CSS for a part that takes its turn in a card's cycle: out until `show`,
 * settled `enter` ms later, leaving at `hide`, gone `exit` ms after that and
 * out for the rest of the cycle. `off` and `on` are the two states as CSS
 * declarations. Parts are addressed by class, one rule per moment.
 *
 * Parts that share a turn can each run it a little later than the last, with
 * an animation-delay of their own. Pass `late` for those: they then wait out
 * their delay in the `off` state, not in their finished one.
 */
export function turn(name, cycle, { show, hide, enter = 300, exit = 200, off = 'opacity:0', on = 'opacity:1', ease = 'cubic-bezier(.2,.7,.2,1)', late = false }) {
  const start = show > 0 ? `0%,${share(show, cycle)}` : '0%';
  const end = hide + exit < cycle ? `${share(hide + exit, cycle)},to` : 'to';
  return (
    `.${name}{animation:${name} ${cycle}ms linear infinite${late ? ' backwards' : ''}}` +
    `@keyframes ${name}{${start}{${off};animation-timing-function:${ease}}` +
    `${share(show + enter, cycle)},${share(hide, cycle)}{${on}}${end}{${off}}}`
  );
}

const TYPING = { start: 200, perKey: 30, longest: 780, settle: 140 };
const typingTime = (command) => Math.min(command.length * TYPING.perKey, TYPING.longest);

/** When a header has finished typing its command and the output may begin, in ms. */
export const typed = (command) => TYPING.start + typingTime(command) + TYPING.settle;

export const HEADER_HEIGHT = 40;

/**
 * Terminal-style header strip: an accent square and the section name on the
 * left, the shell command that "produces" the section on the right, and an
 * optional output pill after the command.
 *
 * With a `cycle`, the command is typed at the start of every cycle: a
 * canvas-colored curtain uncovers it one key at a time, led by a cursor
 * block, and the pill takes the turn described by `outputTurn`. `key` keeps
 * the class names apart when one SVG holds two headers. `inset` is the space
 * kept clear at both ends of the strip. Returns the markup and the CSS that
 * animates it.
 */
export function header(theme, { x = 0, y = 0, w, title, command, output, cycle = 0, outputTurn = null, key = '', inset = 20 }) {
  const parts = [
    square(x + inset, y + 15, 10, theme.accent),
    text(esc(title), { x: x + inset + 18, y: y + 24.5, size: 13, weight: 600, fill: theme.ink, mono: true }),
  ];
  let css = '';
  let right = x + w - inset;
  if (output !== undefined && output !== null) {
    const label = String(output);
    const pillWidth = Math.round(monoWidth(label, 11) + 14);
    const animated = cycle && outputTurn;
    parts.push(
      `<g${animated ? ` class="ho${key}"` : ''}>` +
        `<rect x="${n(right - pillWidth)}" y="${n(y + 11)}" width="${pillWidth}" height="18" rx="9" fill="${theme.card}" stroke="${theme.line}"/>` +
        text(esc(label), {
          x: right - pillWidth / 2,
          y: y + 24,
          size: 11,
          weight: 600,
          fill: theme.ink,
          anchor: 'middle',
          mono: true,
        }) +
        '</g>',
    );
    if (animated) css += turn(`ho${key}`, cycle, outputTurn);
    right -= pillWidth + 8;
  }
  if (command) {
    // textLength pins the command to the width the layout assumes, so the
    // curtain and the cursor stay on the letters whichever monospace font is
    // installed. The prompt is a text of its own: Safari misplaces a tspan
    // inside a text that has a textLength.
    const width = monoWidth(command, 12);
    const left = right - width;
    parts.push(
      text('$', { x: left - monoWidth('$ ', 12), y: y + 24.5, size: 12, fill: theme.faint, mono: true }),
      text(esc(command), { x: left, y: y + 24.5, size: 12, fill: theme.muted, mono: true, attrs: `textLength="${n(width)}"` }),
    );
    if (cycle) {
      const from = share(TYPING.start, cycle);
      const done = TYPING.start + typingTime(command);
      const steps = `animation-timing-function:steps(${command.length},end)`;
      parts.push(
        `<rect class="hc${key}" style="transform-origin:${n(right + 1)}px 0" x="${n(left - 1)}" y="${n(y + 11)}" width="${n(width + 2)}" height="19" fill="${theme.canvas}" opacity="0"/>`,
        `<rect class="hk${key}" x="${n(left)}" y="${n(y + 13.5)}" width="6.5" height="14" rx="1.5" fill="${theme.accent}" opacity="0"/>`,
      );
      css +=
        `.hc${key}{animation:hc${key} ${cycle}ms linear infinite}` +
        `@keyframes hc${key}{0%,${from}{opacity:1;transform:scaleX(1);${steps}}${share(done, cycle)},to{opacity:1;transform:scaleX(0)}}` +
        `.hk${key}{animation:hk${key} ${cycle}ms linear infinite}` +
        `@keyframes hk${key}{0%,${from}{opacity:1;transform:translateX(0);${steps}}` +
        `${share(done, cycle)},${share(done + 240, cycle)}{opacity:1;transform:translateX(${n(width)}px)}` +
        `${share(done + 280, cycle)},to{opacity:0;transform:translateX(${n(width)}px)}}`;
    }
  }
  parts.push(
    `<line x1="${n(x + 1)}" y1="${n(y + HEADER_HEIGHT + 0.5)}" x2="${n(x + w - 1)}" y2="${n(y + HEADER_HEIGHT + 0.5)}" stroke="${theme.rule}"/>`,
  );
  return { body: parts.join(''), css };
}

const LOOP_TYPING = { lead: 200, perKey: 34, hold: 1000, holdPerKey: 42, perKeyBack: 15, tail: 120 };

/**
 * A line of monospace text that types itself, holds, erases itself and moves
 * on to the next entry, on a loop of its own. Every entry is drawn at (x, y);
 * a canvas-colored curtain uncovers and covers them one key at a time, led by
 * a cursor block, and `textLength` pins each entry to the width the layout
 * assumes. A longer entry is held longer. The markup belongs in a group that
 * shows only in motion (see STATES). Returns the markup and its CSS.
 */
export function typedLoop(theme, { x, y, size, entries, fill, key = 'y' }) {
  const advance = size * MONO_ADVANCE;
  const longest = Math.max(...entries.map((entry) => entry.length));
  const width = longest * advance + 2; // the curtain, with room for the last letter's overhang

  // The timeline, entry by entry: a beat, the typing, the hold, the erasing.
  let clock = 0;
  const spans = entries.map((entry) => {
    const keys = entry.length;
    const typeFrom = clock + LOOP_TYPING.lead;
    const typeTo = typeFrom + keys * LOOP_TYPING.perKey;
    const eraseFrom = typeTo + LOOP_TYPING.hold + keys * LOOP_TYPING.holdPerKey;
    const eraseTo = eraseFrom + keys * LOOP_TYPING.perKeyBack;
    const span = { entry, keys, covered: clock, typeFrom, typeTo, eraseFrom, eraseTo };
    clock = eraseTo + LOOP_TYPING.tail;
    return span;
  });
  const period = clock;

  // The curtain and the cursor keep the same beat: at rest before an entry,
  // one step per key while it is typed, still while it holds, and back.
  const stops = (state) =>
    spans
      .map(({ keys, covered, typeFrom, typeTo, eraseFrom }) => {
        const steps = `animation-timing-function:steps(${keys})`;
        return (
          `${share(covered, period)},${share(typeFrom, period)}{${state(0)};${steps}}` +
          `${share(typeTo, period)},${share(eraseFrom, period)}{${state(keys)};${steps}}`
        );
      })
      .join('') + `${share(spans.at(-1).eraseTo, period)},to{${state(0)}}`;
  const uncovered = (keys) => `transform:scaleX(${Math.round((1 - (keys * advance) / width) * 1e4) / 1e4})`;
  const travelled = (keys) => `transform:translateX(${n(keys * advance)}px)`;

  const css =
    spans
      .map(({ typeFrom, eraseTo }, index) =>
        // An entry is swapped in and out while the curtain covers the whole line.
        turn(`${key}${index}`, period, { show: typeFrom - 100, enter: 40, hide: eraseTo + 40, exit: 40, ease: 'linear' }),
      )
      .join('') +
    `.${key}c{animation:${key}c ${period}ms linear infinite}@keyframes ${key}c{${stops(uncovered)}}` +
    `.${key}k{animation:${key}k ${period}ms linear infinite}@keyframes ${key}k{${stops(travelled)}}`;

  const body =
    spans
      .map(({ entry, keys }, index) =>
        text(esc(entry), { x, y, size, fill, mono: true, attrs: `class="${key}${index}" textLength="${n(keys * advance)}"` }),
      )
      .join('') +
    `<rect class="${key}c" style="transform-origin:${n(x + width)}px 0" x="${n(x)}" y="${n(y - size)}" width="${n(width)}" height="${n(size * 1.45)}" fill="${theme.canvas}"/>` +
    `<rect class="${key}k" x="${n(x + 0.5)}" y="${n(y - size * 0.9)}" width="${n(advance * 0.9)}" height="${n(size * 1.15)}" rx="1.5" fill="${theme.accent}"/>`;

  return { body, css };
}

/**
 * CSS for the two classes that split a picture between its states. A `still`
 * part shows only at rest (no CSS, or reduced motion); a `moving` part shows
 * only while the animations run, and also carries opacity="0".
 */
export const STATES =
  '.still{animation:still 1s linear infinite}@keyframes still{0%,to{opacity:0}}' +
  '.moving{animation:moving 1s linear infinite}@keyframes moving{0%,to{opacity:1}}';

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
