import axe from "axe-core";
import { expect } from "vitest";

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export function setTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

/** Resolves once every animation that ends has ended, so axe reads final colours and positions. */
export async function settle(): Promise<void> {
  for (;;) {
    // Two frames: a style change starts its transitions on the next one.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const running = document.getAnimations().filter(
      (animation) =>
        animation.playState === "running" &&
        // Not the scroll-driven ones, which run for as long as they have a scroller.
        animation.timeline === document.timeline &&
        animation.effect?.getComputedTiming().endTime !== Infinity,
    );
    if (running.length === 0) return;
    await Promise.allSettled(running.map((animation) => animation.finished));
  }
}

/**
 * Fails with each broken WCAG A or AA rule and the elements that break it. A failure is checked once more
 * after a pause, since a scroll area only becomes focusable once it has measured its content.
 */
export async function expectAccessible(context: axe.ElementContext = document.body): Promise<void> {
  try {
    await check(context);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await check(context);
  }
}

async function check(context: axe.ElementContext): Promise<void> {
  await settle();
  const { violations } = await axe.run(context, {
    runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
    // Experimental, and wrong for a calendar day: it wants "1" as a word of "Tuesday, December 1st".
    rules: { "label-content-name-mismatch": { enabled: false } },
  });
  expect(
    violations.flatMap(({ id, nodes }) =>
      nodes.map((node) => `${id}: ${node.html.slice(0, 160)}\n  ${node.failureSummary ?? ""}`),
    ),
  ).toEqual([]);
}
