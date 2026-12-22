# How we work

A personal project run like a small team project: each piece of work, by a person or by Claude, takes one of the roles below.
The aim is for every change to be small, reviewed, tested and reversible.

## Roles

| Role | Does | Does not |
|---|---|---|
| **Lead / architect** | Keeps `ROADMAP.md`, splits the work into issues, writes the ADRs (`docs/adr/`). | Code without an issue. |
| **Developer** | One issue → one branch → one small, tested PR. | Commit directly to `main`. |
| **Review / QA** | Reviews each PR, checks the CI, and compares measurements on real images if the detection changes. | Merge: that is Nicolas's decision. |

## Workflow

1. **Issue**: use the "Bug" or "Idea" template, with a "done when…" criterion.
2. **Branch** from `main`: `<number>-<short-topic>`, for example `12-tiff-import`.
3. **PR** to `main`, with the template filled in: `Closes #<number>`, checks, rollback,
   and `CHANGELOG.md` ("Unreleased" section) and `README.md` up to date.
4. **Review**: green CI and a read-through. Comments are handled in the same PR.
5. **Merge**: by Nicolas only (squash).

## Code rules

- **No new real data without Nicolas's agreement**: no micrographs, measurements or reports. The repository is public;
  only the images in `samples/` are published. Tests use synthetic images (`tests/synthetic.mjs`).
- Images are never sent out of the browser (see [ADR 0001](docs/adr/0001-calculation-in-the-browser.md)).
- `core.js` is a port of the Fiji panel (IMC Layer Panel 1.7) and must give the same numbers.
  A change that alters a thickness says so in the PR and in `CHANGELOG.md`.
- Rebuild `dist/` with `npm run build`, in the same commit as the change in `app/`.
- If a change adds, moves or removes a part of the app, update `scripts/build-maps.mjs` and run `npm run maps`.
- Older `.imcstack` files and saved settings must stay readable.

## Before opening a PR

```bash
npm test
npm run build
npm run check
```

GitHub Actions runs the tests and `check` on every PR.

## Wiki

The user guide is written in `docs/wiki/`. Edit it there, not on the wiki itself:
`.github/workflows/wiki.yml` copies it to the wiki after each change on `main`.

## Versions

`CHANGELOG.md` follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). A version is a `vX.Y.Z` tag on `main`,
made when Nicolas decides, once `package.json` and `CHANGELOG.md` have the same number
and the version is added to `HISTORY` in `scripts/build-maps.mjs` (`npm run check` fails otherwise).
Nicolas publishes the release on GitHub; `.github/workflows/release.yml` then adds `IMC_layer_studio_vX.Y.Z.zip` to it.
