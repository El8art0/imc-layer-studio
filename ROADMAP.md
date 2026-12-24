# Roadmap

## Next

- A U-Net with a MicroNet encoder (pre-trained on microscopy images). It is added only if its error in µm is lower than that of
  the current detection, on images it has never seen. Otherwise the current detection stays the default.
- Models released on their own, without a new version of the app: a `model-<stack>-vN` release with the `.onnx` file and a short
  card (layers, error in µm, number of images). The procedure is ready; the first model comes when the maintainer finds it good enough. The card warns
  if it is not better than the current detection.
- Next version (0.6.3): regions marked with a brush, a U-Net per domain, and a Custom domain for other cross-sections.
- More sample images: new versions of the sample pack (`samples-vN`), released apart from the app.

New ideas start with an issue.

## Done

- v0.6.2: new name MicroStrata, Soldering and Crimp domains, pre-filters, grain contour, blend with the false colours, weak-edge marks in
  reports, methods documented with their maths.
- v0.6.1: full-screen Library and Compile, report preview, sample and SN, delete from the library, check for updates.
- v0.6.0: contours for undercuts, Shape tool, strokes that add up, box plot and outliers, weak edges, Close button, app as a single file.
- v0.5.0: U-Net detection with your own model, validated images, contributor zips, test conditions, compatibility check.
- v0.4.0: compile mode (series report), map of the app and diagram of the code.
- v0.3.0: saved work, library, one folder per image, example stacks, wiki, English documentation.
- v0.2.0: editable annotation layer, sample images, release as a single zip.
- v0.1.0: web app (detection, corrections, results, exports) and offline version in one file.
