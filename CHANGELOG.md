# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: `vX.Y.Z`.

## [Unreleased]

### Added
- User guide on the GitHub wiki, written in `docs/wiki/`.
- New front page with screenshots of the sample images.

### Changed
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
