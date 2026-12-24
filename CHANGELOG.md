# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: `vX.Y.Z`.

## [Unreleased]

## [0.6.2] - 2026-12-24

### Added
- **Domains**: when you open images, choose Soldering, Crimp, PCB, Adhesive, Underfill, DBC, AMB or Custom. The domain is saved with the
  image, and the library can filter and group by it. Detection exists for Soldering and Crimp; the others open for viewing and annotation.
- **Crimp**: void rate, fill ratio, number of strands and their areas on a cross-section of a crimped terminal, with the void mask and
  the strands in colour.
- **Pre-filters** in Set up, off by default: brightness, contrast, gamma, colour, local contrast, sharpening, noise, uneven lighting. The
  detection reads a filtered copy; the image saved, exported and put in reports stays the original.
- The summary gives a 95 % interval of each mean, for one field of view, and layers under 0.8 µm are marked "thin"
  (1.2 µm under a grain contour; this limit was checked on synthetic images only).
- [Measurement methods](docs/methods/README.md): every method with its maths, where the formulas come from, and worked examples. Also in the wiki.
- **Edge search (test)**: three options for the IMC / solder line, in the toolbar and in Set up. Off by default.
- Images can be reordered in the list on the left, or with the arrows in Compile. The report follows that order.

### Changed
- The app is now called **MicroStrata** (before: IMC layer studio). Work saved with earlier versions stays valid.
- **Reflow series**: a new stack, "grain contour", is the default. The solder/IMC line follows the outline of the IMC grains, undercuts
  included. Images measured before keep the earlier stack, now marked "(earlier method)", and their values.
- **Sample 3**: a new stack, "steady Cu6Sn5 line", is the default for new images. On aged joints the top of the Cu6Sn5 is drawn half-way
  between its two possible positions, and the results give the mean for both. These two values are not an uncertainty. Images measured before keep their stack and values.
- When no IMC outline is found with the grain contour, the results say "not found: no value". Draw the line by hand to get one. The report
  leaves these slices out of the trend, names them, and marks the layers with weak edges (hollow points in the charts, a column in the series CSV).
- The library shows the main folder only. When you open the app, work already in the folder is removed from the browser's memory. If some
  work is only in the browser, the app asks what to do with it first.
- The **Phases** and **Edges** buttons are gone. **Blend** shows the phases, and the options for faint edges stay in 3 Fix.
- Blend follows the contour lines, undercuts included.

### Fixed
- Imported work (`.imcwork` and training zips from other people) is written to the main folder at once.
- Report: the charts and the summary follow the value of each slice (number of reflows, time…), not the order of the list.
- A line used **as drawn** stays where you drew it, even outside the thickness range of the stack. Before, it was cut at the limit: work saved
  with such a line can show a new thickness when you open it again. It stops at the next line, so a thickness is never negative. The
  results say when a line is outside the range or stopped.
- A scale bar length or px/µm typed for one image no longer changes the other open images. **Apply scale to all open** does it when you ask.
- Double-click on a row of the full-screen library opens the image.
- Opening the app no longer contacts Google Fonts: the font is inside the file.

### Known limits
- **Scale**: uncertain by about 5 % until it is checked with a picture of a stage micrometer. Every thickness and area depends on it.
- **No independent reference**: no separate hand trace confirms the thicknesses yet.
- **Reflow series**: one field of view per number of reflows, so the growth curves and fits are indicative.
- **Crimp void rate**: its definition is not final. Today it covers the whole cavity, corners and folds included.
- **Steady Cu6Sn5 line**: tested on one aged specimen only.
- **Thin IMC under a grain contour**: below 1.2 µm the value is indicative. This limit comes from synthetic images only.

## [0.6.1] - 2026-12-23

### Added
- **Analyse | Library | Compile** switch at the top. The library and the series report each have a full screen.
- **Preview the report** in Compile: the data of the report as Word-like pages, before you build it. Nothing is saved.
- Colour legend under the image. It follows the view, the layer stack and the lines shown.
- Library as a table: sort, search, filter by stack, condition or status, group by sample, condition, stack or month with the mean of
  each group, choose the layers shown, and save the table as CSV.
- **Delete selected** in the library. In the main folder, the image folders move to `deleted/`, so you can bring them back.
- **SN** field next to **Sample**, for several pieces of the same sample: `TRT` and `2` give `TRT_2` in the lists, tables and files.
- **Check for updates**: asks GitHub for the latest version of the app and the latest published model, only when you click.
- A **✕** on each image of the list, to close it. The right panel can be made wider by dragging its edge.

### Changed
- In the main folder, new image folders go into `library/`. Folders made by earlier versions stay where they are and are still used.
- Compile lists the open images only. **Also list closed images from the Library** brings back the others.
- **Sample** moved from 4 Results to the top of 1 Set up.
- The toolbar runs across the full width, above the image and the panels.
- Training data: `sample` holds the sample with its SN, so each piece counts as one specimen. Without an SN, nothing changes.

## [0.6.0] - 2026-12-23

### Added
- Contours in 3 Fix: a line that turns back is kept as it is, so overhangs and undercuts are measured. **Find contour on this line**
  looks for them (layer stacks only, not the built-in Sample 3 detector), and U-Net detection finds them too.
- **Shape** tool in 3 Fix: drag on a line to pull it into place, or smooth its zigzags. Each stroke is one correction, with Undo.
- Strokes add up in 3 Fix: draw several pieces, on one line or several, then apply them together.
- **Close** button for an image: Save and close, Close without saving, or Cancel. Without saving, the image goes back to the work it had
  when you opened it.
- **Box plot** in a window you can move and resize, with one µm scale if you want, and **Exclude outliers** (beyond 1.5 × IQR).
  **Show them on the image** shades them in red on the layer.
  All the values stay in the files.
- Weak edges: where a line has no clear edge to follow, the results show the share of the width concerned and the value on clear edges
  only. **Show weak edges** in 2 View marks these stretches with a soft band. This is a warning: the detection and the values do not change.
- **Smooth line** option for each line in the stack editor, off by default: it smooths the line itself instead of the layer thickness.
- Warning with a **Reconnect folder** button when the browser has withdrawn access to the main folder. Images worked on meanwhile are
  written when you reconnect.
- Working folder: the app suggests its own folder as the main folder. Exports then go to `exports/` there instead of Downloads, never
  over an earlier export, and **Open micrographs** starts there.
- Notes in the test condition, for every type.
- Training data: `contours/` holds the full shape of each line.
- Procedure and checks to release a U-Net model on its own, without a new version of the app.

### Changed
- The interface is always dark, whatever the setting of your PC. The Word and HTML reports stay light, for printing.
- The results table is more compact, scrolls, and folds to one line, so the tabs have more room.
- The app is one `.html` file to download, without a zip.
- A Freehand line that turns back by more than 2 px is now kept as a contour. Before, it was reduced to one height per column.
- Where a line turns back, thickness is the total height of the layer in the column. Without contours, the values do not change.

### Fixed
- In 2 View and 3 Fix, the buttons and boxes to choose a line were cut off from the line names (since 0.5.0).
- Before an image was open, 1 Set up showed the test condition fields of every type at once.
- Opening an image whose work was only in the main folder, for example on another PC, replaced that work with an empty one.
  The work is now restored. If an image has different work in the browser and in the folder, a copy of the one replaced is kept in
  `earlier_work/`.

## [0.5.0] - 2026-12-22

### Added
- U-Net detection, as an option in 1 Set up: load your own `.onnx` model or DeepImageJ zip, or put models in `models/` in the main
  folder. It runs on your PC, without internet. No model is included, and the automatic detection stays the default.
- **Validated** mark in 4 Results: with a main folder, the image and its layers are written to `training/`.
- Import of a contributor's training zip, marked "to check" until you validate each image.
- Test condition (as made, aged, thermal cycling, reflow, other) and sample name, used by the library and by Compile.
- Version and release date next to the app name, and the "by El Barto" signature.
- Compatibility rule and automatic check: work saved or exported by every version from 0.2.0 must open in the new one.

### Changed
- A new series report never overwrites an earlier one: the next one of the day ends in `_2`.
- The Annotate button is easier to see.
- The sample images are a separate download with its own version, the sample pack v1. The app zip is now very small.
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
