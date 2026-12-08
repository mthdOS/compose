# Sources

| Folder | Based on | Upstream commit |
| --- | --- | --- |
| `sans/` | [Inter](https://github.com/rsms/inter) | `353b61b9f4430d5f420d56605a6e7993e0941470` |
| `mono/` | [Geist Mono](https://github.com/vercel/geist-font) | `ef2597cfc42f4797676df105517ccc0a1cfa6569` |

Both are under the SIL Open Font License 1.1. Keep each folder's `OFL.txt`, and ship both with the built fonts.

- Change global settings in `design.toml`.
- Add or tune signature details in `../scripts/quirks.py`.
- Redraw glyphs by opening a `.glyphspackage` in Glyphs 3.
- Run `bun run build:fonts` (needs [uv](https://docs.astral.sh/uv/)) to rewrite `../fonts/`. Commit the result.
- Run `bun run build:ideas` to build each idea in `quirks.py` separately, for comparing on the proof page.
- Run `bun run proof`, then open http://127.0.0.1:4173/proof/.
