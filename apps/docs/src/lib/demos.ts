const sources = import.meta.glob<string>("../demos/*/*.tsx", {
  eager: true,
  import: "default",
  query: "?raw",
});

/** The source of `src/demos/<path>.tsx`, as the reader would paste it. */
export function demoSource(path: string): string {
  const source = sources[`../demos/${path}.tsx`];
  if (!source) throw new Error(`No demo at src/demos/${path}.tsx.`);
  return source.trim();
}
