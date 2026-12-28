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
    title: "One package, and two lines of CSS",
    lead: "@mthd/compose has the components, the styles and the typefaces. It needs React 19.2 and Tailwind 4. Import the styles after Tailwind.",
    command: "npm install @mthd/compose",
    styles: `@import "tailwindcss";\n@import "@mthd/compose/styles.css";`,
    component: `import { Button } from "@mthd/compose";`,
  },
};
