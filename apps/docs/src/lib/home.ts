/** The words of the home page, shared by the page and its Markdown. */
export const HOME = {
  title: "The design system of Method Computer",
  lead: "Compose is a set of primitives and variable typefaces. Use the base theme or make it yours.",
  primitives: { title: "Built for keyboard, touch and screen readers" },
  typography: {
    title: "Compose Sans, Serif and Mono",
    lead: "Sans for the interface, Serif for titles, Mono for code.",
    faces: [
      { name: "Compose Sans", utility: "font-sans" },
      { name: "Compose Serif", utility: "font-serif" },
      { name: "Compose Mono", utility: "font-mono" },
    ],
  },
  colour: {
    title: "Every shade is a percentage of ink",
    lead: "The base has no hue. Each shade mixes a set share of the text colour into the page colour, in light and in dark.",
  },
  install: {
    title: "Three lines of CSS, then import what you need",
    lead: "Compose needs React 19 and Tailwind 4. The packages are private, so the app has to be in the same Bun workspace. Point @source at packages/ui/src from your stylesheet, or components have no styles.",
    packages: `"dependencies": {\n  "@compose/fonts": "workspace:*",\n  "@compose/symbols": "workspace:*",\n  "@compose/ui": "workspace:*"\n}`,
    styles: `@import "tailwindcss";\n@import "@compose/ui/globals.css";\n@source "../../../packages/ui/src";`,
    component: `import { Button } from "@compose/ui/components/button";`,
  },
};
