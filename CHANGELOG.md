# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: `vX.Y.Z`.

## [Unreleased]

### Added
- Compatibility rule and automatic check: work saved or exported by every version from 0.2.0 must open in the new one.

### Changed
- The release zip has the version in its name, for example `IMC_layer_studio_v0.5.0.zip`.

## [0.4.0] - 2026-12-22

### Added
- Compile tab: tick processed images, give each one a label, a value and its context, and build a series report in Word and HTML,
  with statistics, trend and fits (linear, square root, power law), interfaces, distributions and profiles.
  Your summary, discussion and conclusion go in it too.
- Series CSV with every layer of every selected image.
- Map of the app and its development, on the front page and the wiki.
- Wiki page "How the code works", with a diagram of the source files.

### Fixed
- An image that was renamed and opened again uses its existing folder instead of starting a second one.
- **Forget this image** also removes the copy of the image kept in the browser.

## [0.3.0] - 2026-12-22

### Added
- Saved work: each image is recognised by the SHA-1 of its file. Open the same file again, even renamed, and its corrections,
  annotations, spot checks, rotation, scale, stack, settings and results come back.
- Library tab: browse, search and reopen every image you have processed.
- Main folder (Chrome and Edge): each image gets its own folder on your PC, with the image, the saved work, results, stack,
  annotations and settings.
- Export and import saved work as `.imcwork` files, for one image or all of them.
- Example stacks behind **New…**: solder on Ni-plated Cu, SAC on Cu (as reflowed and aged), ENIG, Ti/Ni/Ag die backside and others.
  Each one says whether it was tested on real images.
- User guide on the GitHub wiki, written in `docs/wiki/`.
- New front page with screenshots of the sample images.

### Changed
- The results zip uses the same subfolders as the main folder: `results/`, `stacks/`, `annotations_settings/`.
- The release zip has an `exports/images/` folder to choose as the main folder.
- IMC layer studio is distributed as the offline version only.
- The repository and the text files in the release zip are now in English.

## [0.2.0] - 2026-12-22

### Added
- GitHub release with a single zip: the app, `samples/` and an organised `exports/` folder.
- Annotation layer ("Annotate" button): text, arrow, line, rectangle, circle, scale bar. Separate from the image and
  the measured lines, editable afterwards, can be saved as JSON, and included in the annotated PNG and the zip.
  No measured thickness changes.
- `samples/`: 9 sample micrographs with their expected values.
- MIT license for the code and the images in `samples/`.
- Project organisation: `ROADMAP.md`, `CONTRIBUTING.md`, ADR 0001, issue and PR templates.
- GitHub Actions CI: syntax, offline version up to date, tests.
- Detection tests on synthetic micrographs.
- `scripts/build-offline.mjs`: builds the offline version from `app/`.

### Changed
- Larger layer numbers in exported images.

## [0.1.0] - 2026-12-22

### Added
- Web app: layer stacks and their editor, scale reading, levelling, line detection, manual corrections,
  phase / false-colour / edge views, spot-check measurements, series table,
  and zip, CSV, PNG and training-data exports.
- Offline version in a single HTML file.
