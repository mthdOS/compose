import { useEffect, useState } from "react";

/** How far a part may sit from its row's centre before it is marked as off, in px. */
const TOLERANCE = 0.5;

interface Row {
  /** The row's centre. */
  y: number;
  left: number;
  right: number;
  /** The centre of each icon, name, badge and action in the row. */
  parts: { x: number; y: number }[];
}

interface Guides {
  rows: Row[];
  /** Where names start, and the centre of each icon. */
  edges: number[];
  centers: number[];
}

const ROWS =
  "[data-sidebar=menu-item], [data-sidebar=menu-sub-item], [data-sidebar=group-label], [data-sidebar=group-action], [data-sidebar=trigger]";

const isShown = ({ height, width }: DOMRect) => height > 0 && width > 0;

function textBoxOf(element: Element): DOMRect | undefined {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim() || node.parentElement?.closest("svg, .sr-only")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  }
  return undefined;
}

function measure(): Guides {
  const rows: Row[] = [];
  const edges = new Set<number>();
  const centers = new Set<number>();

  for (const element of document.querySelectorAll(ROWS)) {
    const button = element.querySelector(
      ":scope > [data-sidebar=menu-button], :scope > [data-sidebar=menu-sub-button]",
    );
    const control = button ?? element;
    const box = control.getBoundingClientRect();
    if (!isShown(box)) continue;

    const icon = control.querySelector("svg")?.getBoundingClientRect();
    const text = textBoxOf(control);
    const trailing = [
      ...element.querySelectorAll(
        ":scope > [data-sidebar=menu-badge], :scope > [data-sidebar=menu-action]",
      ),
    ].map((part) => part.getBoundingClientRect());

    // The icon strip clips its names, so a name outside its row is not on show.
    const boxes = [icon, text, ...trailing]
      .filter((part) => part !== undefined)
      .filter((part) => isShown(part) && part.left < box.right && part.right > box.left);
    rows.push({
      left: box.left,
      parts: boxes.map((part) => ({ x: part.x + part.width / 2, y: part.y + part.height / 2 })),
      right: box.right,
      y: box.y + box.height / 2,
    });
    if (
      control.closest("[data-sidebar=sidebar], [data-slot=sidebar]") &&
      !element.matches("[data-sidebar=group-action]")
    ) {
      const isMirrored = getComputedStyle(control).direction === "rtl";
      if (text && box.width > 48)
        edges.add(Math.round((isMirrored ? text.right : text.left) * 2) / 2);
      if (icon) centers.add(Math.round((icon.x + icon.width / 2) * 2) / 2);
    }
  }
  return { centers: [...centers], edges: [...edges], rows };
}

/**
 * Draws a line through the centre of every row, a dot on the centre of every part in it, and a line down each edge
 * that names start from. A part that is off its row's centre turns red, with the distance.
 */
export function Guides() {
  const [{ centers, edges, rows }, setGuides] = useState<Guides>(measure);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      setGuides(measure());
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <svg aria-hidden="true" className="pointer-events-none fixed inset-0 z-100 size-full">
      {edges.map((x) => (
        <line
          key={`edge-${x}`}
          stroke="dodgerblue"
          strokeWidth="0.5"
          x1={x}
          x2={x}
          y1="0"
          y2="100%"
        />
      ))}
      {centers.map((x) => (
        <line
          key={`center-${x}`}
          stroke="mediumseagreen"
          strokeDasharray="3 3"
          strokeWidth="0.5"
          x1={x}
          x2={x}
          y1="0"
          y2="100%"
        />
      ))}
      {rows.map(({ left, parts, right, y }, index) => (
        <g key={index}>
          <line stroke="magenta" strokeWidth="0.5" x1={left} x2={right} y1={y} y2={y} />
          {parts.map((part, place) => {
            const distance = part.y - y;
            const isOff = Math.abs(distance) > TOLERANCE;
            return (
              <g fill={isOff ? "red" : "magenta"} key={place}>
                <circle cx={part.x} cy={part.y} r={isOff ? 3 : 1.5} />
                {isOff && (
                  <text fontSize="10" x={part.x + 5} y={part.y - 3}>
                    {distance.toFixed(1)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}
