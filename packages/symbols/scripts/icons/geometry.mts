// What makes the points of an icon look drawn by one hand, as checks. DESIGN.md has the rules and the reasons.

export type Point = [number, number];
/** A straight line from `p[0]` to `p[1]`, or a cubic with its two handles between them. */
type Segment = Point[];
interface Line {
  segments: Segment[];
  closed: boolean;
}

/** Shorter than this, a segment is a leftover point and not part of the drawing. */
const MIN_SEGMENT = 0.2;
/** Degrees between two segments that were meant to run on into each other, or to be one line. */
const KINK: [number, number] = [0.8, 14];
/** Degrees off the horizontal, the vertical or 45° that look like a mistake and not like a slope. */
const TILT: [number, number] = [0.03, 3];
/** How far a curve may stray from the arc of a circle. */
const ROUND = 0.03;
/** An end this near another line was meant to touch it. */
const MISS: [number, number] = [0.04, 0.5];

/** Objects drawn at an angle of their own: turned as a whole, or with the arms of a five-pointed star. */
const TURNED = new Set(["airplane-down", "badge-star", "star", "star-half"]);

/** Curves that aren't arcs of a circle, because the thing itself isn't: a circle seen at an angle, a plotted function,
 *  handwriting, and the sparkle. */
const FREE = new Set([
  "animation-ease",
  "animation-ease-in",
  "animation-ease-out",
  "animation-elastic",
  "atom",
  "bubble-sparkle",
  "coin-stack",
  "database",
  "draw",
  "globe",
  "image-sparkle",
  "lab",
  "magic-wand",
  "pin-location",
  "sankey-chart",
  "signature",
  "sparkle",
  "sparkles",
]);

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const angle = (a: Point, b: Point) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
const turn = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;
const between = (value: number, [low, high]: [number, number]) => value > low && value < high;

function at(segment: Segment, t: number): Point {
  let points = segment;
  while (points.length > 1) {
    points = points
      .slice(1)
      .map((p, i): Point => [
        points[i][0] + (p[0] - points[i][0]) * t,
        points[i][1] + (p[1] - points[i][1]) * t,
      ]);
  }
  return points[0];
}

const sample = (segment: Segment, count: number) =>
  Array.from({ length: count + 1 }, (_, i) => at(segment, i / count));

const length = (segment: Segment) =>
  sample(segment, segment.length === 2 ? 1 : 16).reduce(
    (sum, p, i, all) => sum + (i ? distance(all[i - 1], p) : 0),
    0,
  );

/** The direction in which a segment sets out, or arrives when its points are given in reverse. */
function heading(points: Segment): number {
  const next = points.find((p) => distance(points[0], p) > 1e-4);
  return next ? angle(points[0], next) : 0;
}
const start = (segment: Segment) => heading(segment);
const end = (segment: Segment) => heading(segment.toReversed()) + 180;

function isStraight(segment: Segment): boolean {
  const [a, b] = [segment[0], segment[segment.length - 1]];
  const span = distance(a, b);
  return (
    segment.length === 2 ||
    (span > 1e-6 &&
      segment
        .slice(1, -1)
        .every(
          (p) =>
            Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / span < 0.01,
        ))
  );
}

/** How far a curve strays from the circle through its two ends and its middle. */
function strayFromCircle(segment: Segment): number {
  const [a, b, c] = [at(segment, 0), at(segment, 0.5), at(segment, 1)];
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) {
    return 0;
  }
  const square = (p: Point) => p[0] ** 2 + p[1] ** 2;
  const center: Point = [
    (square(a) * (b[1] - c[1]) + square(b) * (c[1] - a[1]) + square(c) * (a[1] - b[1])) / d,
    (square(a) * (c[0] - b[0]) + square(b) * (a[0] - c[0]) + square(c) * (b[0] - a[0])) / d,
  ];
  const radius = distance(center, a);
  return Math.max(...sample(segment, 12).map((p) => Math.abs(distance(center, p) - radius)));
}

/** The lines of a path. Dots are written with `a` and are whole circles, so they have nothing to check. */
function parse(d: string): Line[] | null {
  const lines: Line[] = [];
  let current: Point = [0, 0];
  for (const [, command, raw] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const numbers = (raw.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const points = Array.from({ length: numbers.length >> 1 }, (_, i): Point => [
      numbers[i * 2],
      numbers[i * 2 + 1],
    ]);
    const line = lines[lines.length - 1];
    if (command === "M") {
      lines.push({ segments: [], closed: false });
    } else if (command === "L" || command === "C") {
      const size = command === "L" ? 1 : 3;
      for (let i = 0; i < points.length; i += size) {
        line.segments.push([current, ...points.slice(i, i + size)]);
        current = points[i + size - 1];
      }
      continue;
    } else if (command === "Z") {
      const [first] = line.segments;
      if (first && distance(current, first[0]) > 1e-3) {
        line.segments.push([current, first[0]]);
      }
      line.closed = true;
      continue;
    } else if (command === "a") {
      continue;
    } else {
      return null;
    }
    current = points[0];
  }
  return lines.filter((line) => line.segments.length > 0);
}

const where = ([x, y]: Point) => `${x} ${y}`;

/** Everything wrong with the points of one icon. `strokes` are the paths drawn with the pen, `solids` the rest. */
export function geometryErrors(slug: string, strokes: string[], solids: string[]): string[] {
  const name = slug.replace(/-filled$/, "");
  const drawn = strokes.map(parse);
  const all = [...drawn, ...solids.map(parse)];
  if (all.includes(null)) {
    return ["a path is made of M, L, C and Z, and a dot of two arcs written with a"];
  }
  const errors: string[] = [];

  for (const { segments, closed } of all.flatMap((lines) => lines ?? [])) {
    for (const [i, segment] of segments.entries()) {
      const last = segment[segment.length - 1];
      const size = length(segment);
      const straight = isStraight(segment);
      if (size < MIN_SEGMENT) {
        errors.push(`a segment ${size.toFixed(2)} units long at ${where(segment[0])}`);
      }
      if (straight && segment.length > 2) {
        errors.push(`a straight line written as a curve at ${where(segment[0])}`);
      }
      const lean = Math.abs(angle(segment[0], last)) % 45;
      if (straight && size > 1 && between(Math.min(lean, 45 - lean), TILT) && !TURNED.has(name)) {
        errors.push(`a line a little off its axis at ${where(segment[0])}`);
      }
      if (!straight && !FREE.has(name) && strayFromCircle(segment) > ROUND) {
        errors.push(`a curve that is no arc of a circle at ${where(segment[0])}`);
      }
      const next = segments[i + 1] ?? (closed ? segments[0] : undefined);
      if (!next || next === segment) {
        continue;
      }
      const bend = Math.abs(turn(end(segment), start(next)));
      if (straight && isStraight(next) && bend < 0.6) {
        errors.push(`one line in two pieces at ${where(last)}`);
      } else if (between(bend, KINK)) {
        errors.push(`a kink of ${bend.toFixed(1)}° at ${where(last)}`);
      }
    }
  }

  const lines = drawn.flatMap((group) => group ?? []);
  const outlines = lines.map(({ segments }) =>
    segments.flatMap((segment) => sample(segment, Math.ceil(length(segment) / 0.02))),
  );
  for (const [i, { segments, closed }] of lines.entries()) {
    if (closed) {
      continue;
    }
    const [first, last] = [segments[0][0], segments[segments.length - 1].at(-1) as Point];
    if (distance(first, last) < 0.3 && outlines[i].length > 200) {
      errors.push(`an outline that doesn't close at ${where(first)}`);
    }
    for (const tip of [first, last]) {
      const gaps = outlines
        .filter((_, j) => j !== i)
        .map((outline) => outline.reduce((near, p) => Math.min(near, distance(tip, p)), Infinity));
      const gap = Math.min(...gaps);
      if (between(gap, MISS)) {
        errors.push(`an end that misses its line by ${gap.toFixed(2)} at ${where(tip)}`);
      }
    }
  }
  return errors;
}
