# Releasing

Two packages go to npm:

| Package                                                        | Made from                       | Version in                      | Tag                  |
| -------------------------------------------------------------- | ------------------------------- | ------------------------------- | -------------------- |
| [`@mthd/compose`](https://www.npmjs.com/package/@mthd/compose) | `packages/ui`, `packages/fonts` | `packages/ui/package.json`      | `v<version>`         |
| [`@mthd/symbols`](https://www.npmjs.com/package/@mthd/symbols) | `packages/symbols`, its font    | `packages/symbols/package.json` | `symbols-v<version>` |

Inside this repository they are `@compose/*`, a scope that belongs to someone else on npm, so the scripts in `scripts/pack` give them their public names. `@mthd/compose` holds the icons its components draw, so it doesn't depend on `@mthd/symbols`.

Publish `@mthd/symbols` first when both change, and before the docs site is deployed, because the code on the site imports from both.

You need an npm account that can publish to `@mthd`, with a security key. A published version can't be changed or reused, so fix a mistake with a new version.

## Prepare

1. On a new branch, run `bunx changeset version`. It turns the files in `.changeset/` into a version and a changelog.
2. Run `bun run ci`.
3. Merge the branch into `main`, and check out the merge.

## Pack and check

```bash
bun run pack
```

This writes the packages to `dist/compose` and `dist/symbols`. In the folder of each one you publish, run `npm pack --dry-run` and read the list of files. Then run `npm pack`, install the `.tgz` file in an empty project, and build a page that uses it.

The README on npm changes only with a new version, so read it now. Its links have to be full addresses.

## Publish

Publish the `.tgz` file you tested:

```bash
npm publish <file>.tgz --access public
```

In a terminal, npm prints a link. Open it and approve with your security key within five minutes. If the link expires, npm answers with a 404 and nothing is published, so start again.

npm can take ten minutes to show a new version, and the download can come later than the version number. Don't publish again while you wait. Once the download works, check that it is the file you tested. Both lines have to be the same:

```bash
curl -sf "$(npm view <package>@<version> dist.tarball)" | shasum -a 256
shasum -a 256 <file>.tgz
```

## Tag

Tag the commit the package was made from, once the download works and the commit is in `main`. Tags are signed, and the message is the release notes:

```bash
git tag -s <tag> <commit>
git tag -v <tag>
git push origin <tag>
```

Write the notes for someone who uses the package:

- The first line is only the tag's name, such as `v0.2.0` or `symbols-v2.0.0`.
- One sentence says what changed for them. If there is no reason to update, say so.
- A few bullets follow, each with a short lead and a number where there is one. Leave out work they can't see.
- If they have to change something, say what under `Upgrading`, with the old and new code.
- The last line is the name of the `.tgz` file and its SHA-256.
