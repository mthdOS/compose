import { EASE_OUT_QUINT } from "@compose/ui/lib/motion";
import type { TextMorph } from "torph";

const morphs = new WeakMap<HTMLElement, TextMorph>();

/**
 * Loads the animation of a label, once a pointer or the keyboard first reaches what it names. Torph sets the
 * label's `position`, `display` and `white-space`, so what places the label belongs on an element around it. It
 * also keeps words on one line, so a label that takes two is left to swap at once.
 */
export async function prepare(label: HTMLElement): Promise<void> {
  const isWrapped =
    label.offsetHeight > 1.5 * Number.parseFloat(getComputedStyle(label).lineHeight);
  if (morphs.has(label) || isWrapped) return;
  const [{ TextMorph }, { blur }] = await Promise.all([
    import("torph"),
    import("torph/plugins/blur"),
  ]);
  if (morphs.has(label)) return;
  const morph = new TextMorph({
    element: label,
    duration: 240,
    ease: `cubic-bezier(${EASE_OUT_QUINT.join(", ")})`,
    plugins: [blur()],
  });
  morph.update(label.textContent);
  morphs.set(label, morph);
}

/** Changes the words of a label. They morph if it is prepared, and swap at once if not. */
export function change(label: HTMLElement, words: string): void {
  const morph = morphs.get(label);
  if (morph) morph.update(words);
  else label.textContent = words;
}
