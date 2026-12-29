/** The words of the home page, shared by the page and its Markdown. Backticks in `install.lead` mark code. */
export const HOME = {
  title: "Compose for React",
  /** The title on a shared link to the home page, and on its image. */
  tagline: "The Design System of Method Computer",
  lead: "Build interfaces with Method Computer’s React components, typefaces and icons. Use the base theme or customise it with CSS tokens.",
  primitives: { title: "Interactive components" },
  typography: {
    title: "Compose Sans, Serif and Mono",
    lead: "Use Sans for controls, Serif for headings and articles, and Mono for code.",
    faces: [
      { name: "Compose Sans", utility: "font-sans" },
      { name: "Compose Serif", utility: "font-serif" },
      { name: "Compose Mono", utility: "font-mono" },
    ],
  },
  colour: {
    title: "Colour tokens",
    lead: "The base palette mixes foreground and background colours. Each shade keeps the same proportions in light and dark mode.",
  },
  install: {
    title: "Install Compose",
    lead: "In a React 19.2 project with Tailwind CSS 4, install `@mthd/compose`. Import its stylesheet after Tailwind in your global CSS to load component styles, tokens and fonts.",
    package: "@mthd/compose",
    styles: `@import "tailwindcss";\n@import "@mthd/compose/styles.css";`,
    component: `import { Button } from "@mthd/compose";\n\nexport function Save() {\n  return <Button type="submit">Save changes</Button>;\n}`,
  },
};
