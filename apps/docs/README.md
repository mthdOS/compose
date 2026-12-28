# @compose/docs

The Compose documentation site, built with Astro and `@compose/ui` in its base theme. Every page is static
HTML. Only the live examples, the search and the phone menu load React.

Run these from the root:

| Command                                | Does                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------- |
| `bun run docs`                         | Serve the site at `localhost:4321`                                                            |
| `bun run docs:stageshow`               | Serve it and open `/stageshow`, the site in a browser window beside a phone                   |
| `bun run --cwd apps/docs build`        | Build to `apps/docs/dist`                                                                     |
| `bun run --cwd apps/docs preview`      | Serve that build                                                                              |
| `bun run --cwd apps/docs build:glyphs` | Redraw the outlines on the home page and the favicon after Compose Serif changes (needs `uv`) |

In development, every page has Agentation's toolbar. Select an element, write a note, and copy the notes for
an agent. A production build has neither Agentation nor `/stageshow`.

## Files

```text
src/
  pages/            Routes: the home page, one page per MDX file, and the Markdown of each
  content/<group>/  One MDX file per page. The folder is its group in the navigation
  demos/<page>/     One live example per file, shown with its own source
  components/       The site's own parts
  icons/            Marks of tools and languages, from svgl.app
  lib/              Page list, demo sources, Markdown and token lists
  styles/           globals.css, and prose.css for rendered MDX
stageshow/          The development-only stage and Agentation
scripts/            glyphs.py, which writes src/lib/glyphs.json and public/favicon.svg
```

## Names

- One concept has one word everywhere. The button page is `content/primitives/button.mdx`, its examples are in
  `demos/button/`, and its address is `/button`.
- File names are one word where one word is clear, in kebab-case, with no prefixes. A folder adds the context.
- In `components/`, an `.astro` file renders to static HTML and a `.tsx` file runs in the browser.
- General icons come from `@compose/symbols`. The mark of a tool, language or framework comes from
  [svgl](https://svgl.app) and lives in `icons/`, with its fill set to `currentColor` so it follows the theme.
- Page file names are unique across groups, because the group is not part of the address.

## Add a page

1. Create `src/content/<group>/<name>.mdx` with a `title` and a `description`. Pages sort by title. Set
   `order` to place one by hand.
2. For each example, create `src/demos/<name>/<section>.tsx` with a default export.
3. Import the example in the MDX file, and wrap it in `Demo` with its path:

   ```mdx
   import Sizes from "@/demos/button/sizes";

   ## Sizes

   <Demo source="button/sizes">
     <Sizes client:visible />
   </Demo>
   ```

`client:visible` starts an example when it scrolls into view. Use `client:load` when other examples on the
page need it, as the toast page does for the one with `ToastProvider`: a link can open the page further down.

The page joins the navigation, the search and the footer. Its Markdown is at `/<name>/markdown`. If the
page uses a new component other than `Demo`, add a rule for it in `src/lib/markdown.ts`. The build fails
until the rule exists.

`bun run check:types` covers the `.ts` and `.tsx` files. No tool checks types inside `.astro` files yet,
because `astro check` needs the JavaScript API that TypeScript 7 leaves out.
