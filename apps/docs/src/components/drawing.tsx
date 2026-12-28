import { Slider, type SliderValue } from "@compose/ui/components/slider";
import { useState } from "react";
import glyphs from "@/lib/glyphs.json";

/** Outlines recorded at these weights share every point, so any weight between them is a blend. */
const { weights, widths, lines, contours } = glyphs;
const MIN = weights[0]!;
const MAX = weights.at(-1)!;

type Point = [x: number, y: number];

/** The value at `weight`, read off the straight line between the two recorded weights around it. */
function blend(values: number[], weight: number): number {
  const upper = Math.max(
    1,
    weights.findIndex((stop) => stop >= weight),
  );
  const from = weights[upper - 1]!;
  const share = (weight - from) / (weights[upper]! - from);
  return values[upper - 1]! + (values[upper]! - values[upper - 1]!) * share;
}

interface Contour {
  points: Point[];
  on: boolean[];
}

function outline(weight: number): Contour[] {
  return contours.map((contour) => ({
    on: contour.on.map(Boolean),
    points: contour.at[0]!.map((_, index) => [
      blend(
        contour.at.map((master) => master[index]![0]!),
        weight,
      ),
      -blend(
        contour.at.map((master) => master[index]![1]!),
        weight,
      ),
    ]),
  }));
}

const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const at = (point: Point): string => `${point[0].toFixed(1)} ${point[1].toFixed(1)}`;

/** TrueType quadratics: two handles in a row have an unwritten point halfway between them. */
function path({ points, on }: Contour): string {
  const start = on.indexOf(true);
  const count = points.length;
  let d = `M${at(points[start]!)}`;
  for (let step = 1; step <= count; step++) {
    const index = (start + step) % count;
    if (on[index]) {
      d += `L${at(points[index]!)}`;
      continue;
    }
    const next = (index + 1) % count;
    const end = on[next] ? points[next]! : middle(points[index]!, points[next]!);
    d += `Q${at(points[index]!)} ${at(end)}`;
    if (on[next]) step++;
  }
  return `${d}Z`;
}

/** Handles as short lines from each off-curve point to its on-curve neighbours. */
function handles({ points, on }: Contour): string {
  const count = points.length;
  return points
    .flatMap((point, index) =>
      on[index]
        ? []
        : [(index + count - 1) % count, (index + 1) % count]
            .filter((neighbour) => on[neighbour])
            .map((neighbour) => `M${at(point)}L${at(points[neighbour]!)}`),
    )
    .join("");
}

const nodes = (contour: Contour, onCurve: boolean, size: number): string =>
  contour.points
    .filter((_, index) => contour.on[index] === onCurve)
    .map(
      ([x, y]) =>
        `M${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}h${size}v${size}h${-size}z`,
    )
    .join("");

/** Font units from the first letter back to the reading column’s left hairline. */
const GUTTER = 162;

const HAIRLINE = { vectorEffect: "non-scaling-stroke", fill: "none", strokeWidth: 1 } as const;

/** “Compose” in Compose Serif as its designers see it: points, handles and metric lines, at any weight. */
export function Drawing() {
  const [weight, setWeight] = useState<SliderValue>(400);
  const value = Array.isArray(weight) ? weight[0]! : weight;
  const shapes = outline(value);
  const width = widths.at(-1)!;

  return (
    <div>
      <svg
        aria-label={`The word Compose drawn as outlines in Compose Serif at weight ${value}`}
        className="block h-auto w-full overflow-visible xl:w-[122%]"
        role="img"
        viewBox={`0 -800 ${width} 1090`}
      >
        {Object.entries(lines).map(([name, y]) => (
          <path
            className="stroke-border"
            d={`M${-GUTTER} ${-y}H${width * 2}`}
            key={name}
            {...HAIRLINE}
          />
        ))}
        <g>
          <path className="fill-(--shade-5)" d={shapes.map(path).join("")} />
          <path className="stroke-(--shade-22)" d={shapes.map(handles).join("")} {...HAIRLINE} />
          <path className="stroke-foreground" d={shapes.map(path).join("")} {...HAIRLINE} />
          <path
            className="fill-background stroke-(--shade-55)"
            d={shapes.map((shape) => nodes(shape, false, 14)).join("")}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="fill-foreground"
            d={shapes.map((shape) => nodes(shape, true, 16)).join("")}
          />
        </g>
      </svg>
      <div className="mt-6 max-w-72 bg-background">
        <Slider
          label="Weight"
          max={MAX}
          min={MIN}
          onChange={setWeight}
          showValue
          step={10}
          value={weight}
        />
      </div>
    </div>
  );
}
