<p align="center">
  <img src="docs/images/banner.svg" alt="MicroStrata" width="100%">
</p>

<p align="center">
  <a href="https://github.com/El8art0/microstrata/releases/latest"><img src="https://img.shields.io/github/v/release/El8art0/microstrata?filter=v*&color=c8542a&label=release" alt="Latest release"></a>
  <a href="https://github.com/El8art0/microstrata/actions/workflows/ci.yml"><img src="https://github.com/El8art0/microstrata/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3aa9e8" alt="MIT license"></a>
</p>

<p align="center">
  <b><a href="https://github.com/El8art0/microstrata/releases/latest">⬇ Download the app</a></b>
  &nbsp;·&nbsp; <a href="https://github.com/El8art0/microstrata/releases/tag/samples-v1">Sample pack (67 MB)</a>
  &nbsp;·&nbsp; <a href="https://github.com/El8art0/microstrata/wiki">User guide</a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md">Changelog</a>
</p>

MicroStrata measures metal and intermetallic (IMC) layers on optical cross-sections: Ni, Cu₆Sn₅, Cu₃Sn and others. It also measures the voids and strands of a crimp.
Open a micrograph, and it finds the lines between the layers. Correct them where needed, then read and export the thicknesses.

> **New name.** Up to version 0.6.1, MicroStrata was called IMC layer studio. It is the same app: your saved work, stacks and folders stay valid.

> **Before you use the values**, read the [known limits](https://github.com/El8art0/microstrata/wiki/Results-and-exports#known-limits) of this version.

![Aged sample with the detected layer lines and measured thicknesses](docs/images/overview.jpg)

## Why use it

- **Your images stay on your PC.** Everything is calculated in the browser. Nothing is uploaded.
- **Nothing to install.** One HTML file, which also works without internet.
- **You keep control.** Every line can be redrawn, by snapping to the edge or exactly as you drew it.
- **Your own layer stacks.** Describe the layers you expect and how to find each line, then share the stack as a file.
- **A module for each domain.** Soldering and crimp today; PCB, adhesive, underfill, DBC and AMB images can be viewed and annotated.
- **Bring your own U-Net.** Load a model you trained, and it traces the lines on your PC, without internet.
- **Pick up where you left off.** Open the same image again and your corrections, annotations and settings come back.
- **One folder per image.** The library lists every image you have processed, sorts and groups them, and can keep each one in its own folder.
- **From one image to a report.** Compile a series, such as reflows or ageing times, into a Word report with statistics, trend and fits.

## Get started

1. Open the [latest release](https://github.com/El8art0/microstrata/releases/latest). Under **Assets**, click the `MicroStrata….html` file.
2. Move the file to a folder of its own and double-click it. It opens in Chrome or Edge.
3. Click **Open micrographs** and choose an image. To try the app, use the [sample pack](https://github.com/El8art0/microstrata/releases/tag/samples-v1): 9 micrographs with their [expected values](samples/README.md).

The [user guide](https://github.com/El8art0/microstrata/wiki) explains each step.

## Tour

| | |
|---|---|
| ![Blend](docs/images/blend.jpg) **Blend**: the image with each layer in its own colour | ![False colour](docs/images/false_colour.jpg) **False colour**: small grey differences made visible |
| ![Correcting a line](docs/images/fix_lines.jpg) **Fix lines**: draw over a line and snap it to the edge, or pull it into shape, undercuts included | ![Results](docs/images/results.jpg) **Results**: profile, spread and series table |
| ![Library](docs/images/library.jpg) **Library**: every processed image in one table, to sort, group and reopen | ![Example stacks](docs/images/stack_examples.jpg) **Example stacks**: start from a common joint |
| ![Compile](docs/images/compile.jpg) **Compile**: choose the images of a series and see the trend | ![Report](docs/images/report.jpg) **Report**: a Word file with figures, tables and room for your text |
| ![U-Net detection](docs/images/unet.jpg) **U-Net**: detection with your own model, corrected like the others | ![Validated images](docs/images/training.jpg) **Training data**: validated images, ready to train a model |
| ![Annotations](docs/images/annotate.jpg) **Annotate**: text, arrows, shapes and scale bar on a separate layer | ![Layer stack editor](docs/images/stack_editor.jpg) **Layer stacks**: your layers and detection methods |

> **The scale matters.** Every thickness depends on it. It is read from the green scale bar, or you can type it in px/µm.
> To compare with a report, use the same px/µm as the report.

## Map of the app

![Map of the app: image, set up, view, fix lines, save, library, compile and report](docs/images/app_map.svg)

## For developers

Node 22 or later. The app and its tests need no other package.

```bash
npm test         # detection tests, on synthetic micrographs
npm run build    # rebuild dist/ after any change in app/
npm run maps     # redraw the maps of the app and the code
npm run check    # syntax, dist/ and maps up to date
npm run compat   # work made by older versions still opens (needs "npm ci" and Chrome)
```

[How the code works](https://github.com/El8art0/microstrata/wiki/How-the-code-works) shows the files and how data moves between them.
[Measurement methods](docs/methods/README.md) gives the maths of each method, for experts who want to check it.

To try a change, run `npm run build` and open the file in `dist/`.

| Folder | Contents |
|---|---|
| `app/` | The app: `index.html`, `app.js` (interface), `core.js` (detection), `worker.js` (background calculation), `domains/` (one module for each domain) |
| `dist/` | The app built into one file, as in the release. **Generated**: do not edit it by hand |
| `samples/` | [9 sample micrographs](samples/README.md) with their expected values |
| `docs/` | Screenshots, [wiki pages](docs/wiki), [measurement methods](docs/methods/README.md) and [design decisions](docs/adr/README.md) |
| `scripts/`, `release/` | Offline build, maps, release files and checks |
| `tests/` | Detection tests |
| `vendor/` | JSZip 3.10.1 |

See [CONTRIBUTING.md](CONTRIBUTING.md) and [ROADMAP.md](ROADMAP.md). Every new version opens the work made by the earlier ones. Except for the images in `samples/`, published on purpose,
real micrographs, measurements and reports **must not be added** to this repository.

## License

The code and the images in `samples/` are under the [MIT license](LICENSE): you can reuse and share them if you keep the copyright notice.
JSZip keeps its own license ([`vendor/jszip-LICENSE.md`](vendor/jszip-LICENSE.md)).
