# @compose/docs

The Compose documentation site, built with Astro and `@compose/ui` in its base theme. Every page is static
HTML. Only the live examples, the search and the phone menu load React.

Run these from the root:

| Command                                | Does                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `bun run docs`                         | Serve the site at `localhost:4321`                                            |
| `bun run docs:stageshow`               | Serve it and open `/stageshow`, the site in a browser window beside a phone   |
| `bun run --cwd apps/docs build`        | Build to `apps/docs/dist`                                                     |
| `bun run --cwd apps/docs preview`      | Serve that build                                                              |
| `bun run --cwd apps/docs build:glyphs` | Redraw the outlines on the home page after Compose Serif changes (needs `uv`) |

In development, every page has Agentation's toolbar. Select an element, write a note, and copy the notes for
an agent. A production build has neither Agentation nor `/stageshow`.

## Files

```text
src/
  pages/            Routes: the home page, one page per MDX file, the Markdown and the shared link's image of each, and llms.txt
  content/<group>/  One MDX file per page. The folder is its group in the navigation
  demos/<name>/     One live example per file, shown with its own source and the package names from npm
  components/       The site's own parts
  icons/            Marks of tools and languages, from svgl.app
  lib/              Page list, demo sources, Markdown, code highlighting, token lists and the router
  styles/           globals.css, and prose.css for rendered MDX
public/             The favicons and the web manifest. favicon.svg changes colour in dark tabs, and the rest are black.
                    _headers sets how long Cloudflare caches, and the type of the Markdown and text files. _redirects
                    sends the address of a page that moved to its new one
redirect/           The Cloudflare Worker that sends design.method.computer to the site
stageshow/          The development-only stage and Agentation
screenshot-*.png    The picture on the root README, in light and dark: 1600 by 900 at double density, with the home
                    page from a production build
scripts/            glyphs.py, which writes src/lib/glyphs.json
```

## Deploy

The site is at [compose.method.computer](https://compose.method.computer), on Cloudflare. A push to `main` that
changes what the site is built from publishes it, with `.tangled/workflows/docs.yml`. That needs a Cloudflare API
token as the secret `CLOUDFLARE_API_TOKEN` in the repository's Settings > Pipelines on Tangled.

To publish by hand, sign in with `bunx wrangler@4.177.0 login`, then run these from the root:

```sh
bun run build:symbols
bun run --cwd apps/docs build
cd apps/docs && bunx wrangler@4.177.0 deploy
```

`wrangler.jsonc` has the settings. design.method.computer redirects to the same path on the site. A push that
changes `redirect/` publishes that too. By hand, from `apps/docs`:

```sh
bunx wrangler@4.177.0 deploy -c redirect/wrangler.jsonc
```

## For coding agents

The build writes these from the same MDX files and examples as the pages, so a new page is in them without
extra work. `src/lib/files.ts` puts them together.

| Address          | Has                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------ |
| `/llms.txt`      | Every page with its description, in the format of [llmstxt.org](https://llmstxt.org) |
| `/<name>.md`     | One page as a Markdown file. The home page is `/index.md`                            |
| `/llms-full.txt` | Every page in one file                                                               |

Each page points to its Markdown file with `<link rel="alternate">`. `skills/compose` in this repository
teaches an agent to build with Compose, and starts from `/llms.txt`.

## Moving between pages

A link replaces only the reading column and the margin beside it. The navigation, the search and the footer
stay mounted, so they keep their scroll and state. `src/lib/router.ts` does this on top of Astro's
`ClientRouter`, and `src/lib/navigation.ts` keeps the sidebar, the outline and the Markdown link up to date.
The sidebar is the Compose `Sidebar`, in `src/components/navigation.tsx`. It and the menu on narrow screens read the
current link from `src/lib/current.ts`.
A script in `main` has to handle being removed, because its page can go without a reload.

## Names

- One concept has one word everywhere. The button page is `content/primitives/button.mdx`, its examples are in
  `demos/button/`, and its address is `/button`.
- Primitives that are easy to mix up share a page, named after the best known. Combobox is at `/select#combobox`.
- File names are one word where one word is clear, in kebab-case, with no prefixes. A folder adds the context.
- In `components/`, an `.astro` file renders to static HTML and a `.tsx` file runs in the browser.
- Code a reader can copy imports from `@mthd/compose` and `@mthd/symbols`, the packages on npm. A demo imports
  `@compose/ui` and `@compose/symbols/unicode` as the rest of the site does, and `src/lib/demos.ts` changes the names in
  the source it shows.
- General icons come from `@compose/symbols/unicode`. The mark of a tool, language or framework comes from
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

   If the example grows in place, as an accordion does, add `room` with its largest height, such as
   `room="15rem"`. Opening it then moves nothing around it. If it can grow without end, as a textarea does, set
   `height` instead, and `max-h-full` in the example.

To put a primitive on a page with others:

1. Set `family: true` on the page, and open it with a paragraph on what its primitives have in common.
2. Give each primitive a `##` and a one-line paragraph that describes it. The home page, the search and `llms.txt` take
   both from there. The first primitive has the name of the page.
3. Give each example after the first a `###`. Its address starts with the primitive, such as `#textarea-sizes`.

The build fails when a folder in `src/demos` has no primitive, or more than one. If the primitive had its own page,
add its three old addresses to `public/_redirects`.

`client:visible` starts an example when it scrolls into view. Use `client:load` when other examples on the
page need it, as the toast page does for the one with `ToastProvider`: a link can open the page further down.

The page joins the navigation, the search and the footer. Its Markdown is at `/<name>/markdown`. If the
page uses a new component other than `Demo`, add a rule for it in `src/lib/markdown.ts`. The build fails
until the rule exists.

`bun run check:types` covers the `.ts` and `.tsx` files. No tool checks types inside `.astro` files yet,
because `astro check` needs the JavaScript API that TypeScript 7 leaves out.
