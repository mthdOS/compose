const sources = import.meta.glob<string>("../demos/*/*.tsx", {
  eager: true,
  import: "default",
  query: "?raw",
});

/** Each import a demo uses in this repository, and what a reader installs in its place. */
const PUBLIC: [string, string][] = [
  ['"@compose/ui/components/', '"@mthd/compose/'],
  // The icon library isn't on npm. It has Lucide's names too, so a demo that uses those works with either.
  ['"@compose/symbols"', '"lucide-react"'],
];

/** The source of `src/demos/<path>.tsx`, as the reader would paste it. */
export function demoSource(path: string): string {
  const source = sources[`../demos/${path}.tsx`];
  if (!source) throw new Error(`No demo at src/demos/${path}.tsx.`);
  const text = PUBLIC.reduce((result, [from, to]) => result.replaceAll(from, to), source).trim();
  if (text.includes("@compose/"))
    throw new Error(
      `src/demos/${path}.tsx imports a package that isn't on npm. See PUBLIC in src/lib/demos.ts.`,
    );
  return text;
}
