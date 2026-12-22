# Roadmap

## Next version

- **Validated** mark: when the lines of an image are right, mark it as validated to keep it as a training example.
- Import of results shared by other people, marked "to check" until you validate them.
- **U-Net detection**, as an option next to the current detection, with models read from a `models` folder.
- A new report never overwrites an existing Word file.

## Later

- A U-Net with a MicroNet encoder (pre-trained on microscopy images). It is added only if its error in µm is lower than that of
  the current detection, on images it has never seen. Otherwise the current detection stays the default.

New ideas start with an issue.

## Done

- v0.4.0: compile mode (series report), map of the app and diagram of the code.
- v0.3.0: saved work, library, one folder per image, example stacks, wiki, English documentation.
- v0.2.0: editable annotation layer, sample images, release as a single zip.
- v0.1.0: web app (detection, corrections, results, exports) and offline version in one file.
