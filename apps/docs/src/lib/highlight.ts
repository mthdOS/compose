import { satteri } from "@astrojs/markdown-satteri";
import { highlight } from "sugar-high";
import { lang } from "sugar-high/lang";
import { slugify } from "./headings";

/**
 * Astro's Markdown processor, with every fence coloured by Sugar High. The colours are the `--sh-*` properties in
 * `styles/prose.css`. A fence with no language, or one Sugar High doesn't know, stays plain text.
 */
export const processor = satteri({
  hastPlugins: [
    // A `###` gets the name of its `##` first, such as `textarea-sizes`. Several primitives on a page have a "Sizes",
    // and numbered ids would change when one moves.
    () => {
      let parent = "";
      return {
        name: "nested-ids",
        element: {
          filter: ["h2", "h3"],
          visit(heading, context) {
            const slug = slugify(context.textContent(heading));
            if (heading.tagName === "h2") parent = slug;
            else context.setProperty(heading, "id", `${parent}-${slug}`);
          },
        },
      };
    },
    {
      name: "sugar-high",
      element: {
        filter: ["pre"],
        visit(pre, context) {
          const [code] = pre.children;
          if (code?.type !== "element" || code.tagName !== "code") return;
          const name = /\blanguage-(\S+)/.exec(String(code.properties.className))?.[1] ?? "";
          const text = context.textContent(code).trimEnd();
          // The same directive as in an Astro component, so the HTML goes in as it is.
          const html = highlight(text, { lang: lang(name) ?? "plaintext" });
          const properties = { ...code.properties, "set:html": html };
          return {
            ...pre,
            // A long line scrolls sideways, and the keyboard can only scroll what takes focus.
            properties: { ...pre.properties, tabindex: "0" },
            children: [{ ...code, properties, children: [] }],
          };
        },
      },
    },
  ],
});
