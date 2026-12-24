# How we work

A personal project run like a small team project: each piece of work, by a person or by Claude, takes one of the roles below.
The aim is for every change to be small, reviewed, tested and reversible.

## Roles

| Role | Does | Does not |
|---|---|---|
| **Lead / architect** | Keeps `ROADMAP.md`, splits the work into issues, writes the ADRs (`docs/adr/`). | Code without an issue. |
| **Developer** | One issue → one branch → one small, tested PR. | Commit directly to `main`. |
| **Review / QA** | Reviews each PR, checks the CI, and compares measurements on real images if the detection changes. | Merge: that is the maintainer's decision. |

## Workflow

1. **Issue**: use the "Bug" or "Idea" template, with a "done when…" criterion.
2. **Branch** from `main`: `<number>-<short-topic>`, for example `12-tiff-import`.
3. **PR** to `main`, with the template filled in: `Closes #<number>`, checks, rollback,
   and `CHANGELOG.md` ("Unreleased" section) and `README.md` up to date.
4. **Review**: green CI and a read-through. Comments are handled in the same PR.
5. **Merge**: by the maintainer only (squash).

## Code rules

- **No new real data without the maintainer's agreement**: no micrographs, measurements or reports. The repository is public;
  only the images in `samples/` are published. Tests use synthetic images (`tests/synthetic.mjs`).
- **Anonymous by default**: before sharing an image, cover printed labels (company, customer, tool or part names), use a neutral
  file name and remove the metadata. Keep the original untouched, and check that the measured values stay the same.
- Images are never sent out of the browser (see [ADR 0001](docs/adr/0001-calculation-in-the-browser.md)).
- `core.js` is a port of the Fiji panel (IMC Layer Panel 1.7) and must give the same numbers.
  A change that alters a thickness says so in the PR and in `CHANGELOG.md`.
- Rebuild `dist/` with `npm run build`, in the same commit as the change in `app/`.
- If a change adds, moves or removes a part of the app, update `scripts/build-maps.mjs` and run `npm run maps`.
- **A new version never breaks older work**: see below.

## Older work always opens

Everything made by a published version must open in every later one, with the same thicknesses: saved work in the browser,
the main folder, `training/` and other subfolders, and every exported file (`.imcwork`, `.imcstack`, settings, annotations,
training data, compilations).

- Add fields, do not rename or remove them. A field that is missing from an older file gets a default value.
- Keep folder and file names. If a new layout is needed, the app still reads the old one.
- Never delete or overwrite an older file to convert it.
- The IndexedDB name, its stores and the `imc.…` keys of localStorage stay the same, or are migrated on opening.

`npm run compat` checks this. It runs each published version from its git tag, makes real work with it, then opens that work with
the new app. When a version adds something that is saved or exported, add it to `scripts/compat.mjs` in the same change.

## Before opening a PR

```bash
npm test
npm run build
npm run check
npm ci && npm run compat   # needs Chrome, about 2 minutes
```

GitHub Actions runs all of these on every PR, and again before the app is added to a release.

## Wiki

The user guide is written in `docs/wiki/`. Edit it there, not on the wiki itself:
`.github/workflows/wiki.yml` copies it to the wiki after each change on `main`.

## Versions

`CHANGELOG.md` follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). A version is a `vX.Y.Z` tag on `main`,
made when the maintainer decides, once `package.json` and `CHANGELOG.md` have the same number
with the version and date set in `app/index.html` (`imc-version`, `imc-release-date`), and the version added to `HISTORY` in `scripts/build-maps.mjs` (`npm run check` fails otherwise).
The maintainer publishes the release on GitHub; `.github/workflows/release.yml` then adds the app to it, as the single file
`MicroStrata_vX.Y.Z.html`.

## Sample pack

The images of `samples/` are released apart from the app, as `samples-vN`. To make a new version, change the images and the
version in the title of `samples/README.md`. When the maintainer agrees to publish these images, publish a release with the tag
`samples-vN` and the label **None** instead of **Latest**. `.github/workflows/samples.yml` adds the zip.
Then update the links to the pack in `README.md`, `samples/README.md` and `docs/wiki/`.

## Models

A trained U-Net can be released on its own, without a new version of the app. Its tag is `model-<stack>-vN`, for example
`model-sample3-v1`. The images used for training are never published.

1. **Prepare**: a folder with one `.onnx` file, and the `.imcstack` file of its layers unless it uses the built-in sample 3 stack.
2. **Check**: `node scripts/check-model.mjs <folder> <tag>`. The model must open in the app and carry no image name
   or folder; anything else in its description is refused. Accuracy does not block it, because the maintainer decides when a model is
   good enough. If it is not better than the automatic detection, or was tested on fewer than 3 images it has never seen, the
   card shows a warning. The command prints the card.
3. **Upload**: from `main`, create the branch `model-upload/<tag>` with the files in `model/`. GitHub Actions checks them again.
   Never merge this branch: the model would stay in the git history.
4. **Publish**: only when the maintainer agrees. The release has the same tag, `main` as target, the card as text, and the label
   **None** instead of **Latest**. `.github/workflows/model.yml` adds the files, deletes the branch, and makes sure that
   the latest release is still the app.

A model may name its `domain` (`soldering` if missing) and its `task`: `layers` (the default, errors in µm) or `regions`, such as
the strands of a crimp (errors in %, no `.imcstack` file).

A published model is never replaced: a better one gets the next number.
