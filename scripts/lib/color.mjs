// Color math for the language chart. GitHub picks each language color on its
// own, so two of them can be near twins (HTML and Swift, TypeScript and
// Python). Before they share a chart, each color is checked against the ones
// already placed and moved in lightness, keeping its hue, until neighbors can
// be told apart, also by readers with a red-green color vision deficiency.
//
// The stack marks use the same move on their own: a brand color that is too
// dark for the dark canvas, or too pale for the light one, is brought into a
// lightness band and keeps its hue.
//
// Distances are Euclidean in OKLab, times 100.

const MIN_DISTANCE = 15; // between any two colors, full color vision
const MIN_DISTANCE_DEFICIENT = 8; // between neighbors, simulated protan and deutan
const LIGHTNESS_STEP = 0.02;

// Machado, Oliveira and Fernandes (2009), severity 1.0, applied in linear RGB.
const DEFICIENCIES = [
  [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
];

const clamp = (value) => Math.min(1, Math.max(0, value));
const toLinear = (channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const toGamma = (channel) => (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055);

/** "#rgb" or "#rrggbb" to linear RGB, or null when the text is not a hex color. */
function parseHex(hex) {
  let value = String(hex ?? '').trim().replace(/^#/, '');
  if (value.length === 3) value = [...value].map((digit) => digit + digit).join('');
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  return [0, 2, 4].map((index) => toLinear(parseInt(value.slice(index, index + 2), 16) / 255));
}

const formatHex = (linear) =>
  `#${linear
    .map((channel) =>
      Math.round(clamp(toGamma(clamp(channel))) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (linear) => linear.every((channel) => channel >= -0.0005 && channel <= 1.0005);

/** The color with this lightness and the given hue; chroma gives way when the result leaves sRGB. */
function withLightness([, a, b], lightness) {
  for (let keep = 1; keep > 0; keep -= 0.04) {
    const linear = oklabToLinear([lightness, a * keep, b * keep]);
    if (inGamut(linear)) return linear;
  }
  return oklabToLinear([lightness, 0, 0]);
}

/**
 * The color moved into a lightness band (OKLab L), keeping its hue. A color
 * that is already inside the band comes back as it is; so does anything that
 * is not a hex color.
 */
export function fitLightness(color, [low, high]) {
  const linear = parseHex(color);
  if (!linear) return color;
  const lab = linearToOklab(linear);
  const lightness = Math.min(high, Math.max(low, lab[0]));
  return lightness === lab[0] ? color : formatHex(withLightness(lab, lightness));
}

/** The color `share` of the way from one color to another, in even perceptual steps. */
export function mix(from, to, share) {
  const [start, end] = [parseHex(from), parseHex(to)];
  if (!start || !end) return from;
  const [p, q] = [linearToOklab(start), linearToOklab(end)];
  return formatHex(oklabToLinear(p.map((value, index) => value + (q[index] - value) * share)));
}

const distance = (p, q) => 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

/** Everything the comparisons need, measured from the 8-bit color that will be written. */
function describe(linear) {
  const hex = formatHex(linear);
  const exact = parseHex(hex);
  return {
    hex,
    lab: linearToOklab(exact),
    deficient: DEFICIENCIES.map((matrix) =>
      linearToOklab(matrix.map((row) => clamp(row[0] * exact[0] + row[1] * exact[1] + row[2] * exact[2]))),
    ),
  };
}

/**
 * Returns the colors, in the same order, adjusted so they work as one chart.
 *
 * `band` is the lightness range (OKLab L) that reads well on the theme's
 * canvas; `prefer` is the direction to try first when a color has to move
 * (+1 lighter, -1 darker). Earlier colors win: a color only moves to get away
 * from the ones before it, so the top entries keep their familiar look.
 * `touches(a, b)` says whether entries a and b share an edge in the chart;
 * those pairs also get the color vision check. By default, neighbors in the
 * list are taken to be neighbors in the chart.
 */
export function distinctColors(colors, { band = [0, 1], prefer = 1, touches = (a, b) => Math.abs(a - b) === 1 } = {}) {
  const placed = []; // { index, hex, lab, deficient }
  return colors.map((color, index) => {
    const linear = parseHex(color);
    if (!linear) return color;
    const lab = linearToOklab(linear);
    const start = Math.min(band[1], Math.max(band[0], lab[0]));

    // Smallest distance to the colors already placed, and whether it is enough.
    const assess = (candidate) => {
      let worst = Infinity;
      let clear = true;
      for (const other of placed) {
        const apart = distance(candidate.lab, other.lab);
        worst = Math.min(worst, apart);
        if (apart < MIN_DISTANCE) clear = false;
        if (touches(other.index, index)) {
          const deficient = Math.min(...candidate.deficient.map((value, kind) => distance(value, other.deficient[kind])));
          if (deficient < MIN_DISTANCE_DEFICIENT) clear = false;
        }
      }
      return { clear, worst };
    };

    let chosen = null;
    let fallback = null;
    for (let step = 0; !chosen && step * LIGHTNESS_STEP <= 1; step++) {
      for (const direction of step === 0 ? [0] : [prefer, -prefer]) {
        const lightness = start + direction * step * LIGHTNESS_STEP;
        if (lightness < band[0] - 1e-9 || lightness > band[1] + 1e-9) continue;
        // Unmoved colors keep their exact value; moved ones are rebuilt at the new lightness.
        const candidate = describe(step === 0 && start === lab[0] ? linear : withLightness(lab, lightness));
        const { clear, worst } = assess(candidate);
        if (clear) {
          chosen = candidate;
          break;
        }
        if (!fallback || worst > fallback.worst) fallback = { candidate, worst };
      }
    }
    chosen ??= fallback.candidate;
    placed.push({ index, ...chosen });
    return chosen.hex;
  });
}
