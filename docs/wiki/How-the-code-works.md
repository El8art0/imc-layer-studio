# How the code works

This page is for anyone who wants to read or change the code. To understand the method itself, see [How the measurement works](How-the-measurement-works). The maths of each method are in [Measurement methods](https://github.com/El8art0/imc-layer-studio/blob/main/docs/methods/README.md).

![Map of the code](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/code_map.svg)

The app is plain JavaScript, with no framework. The interface runs in the page. The calculation runs in a Web Worker, a background thread of the browser, so the page stays responsive.

## The files

| File | What it does |
|---|---|
| `app/index.html` | The page: tabs, buttons and styles |
| `app/app.js` | The interface: opens images, draws the view and the lines, handles corrections, annotations, stacks, exports, saved work, the library and the series report |
| `app/worker.js` | Receives the requests from the page, keeps the pixels and last result of each image, and calls `core.js` |
| `app/core.js` | The measurement: scale bar, levelling, the two detectors, the U-Net engine, the map images and the `.imcstack` format |
| `app/domains/` | One folder for each domain (soldering, crimp…): its detection and its part of the interface. `index.json` gives the order |
| `vendor/jszip-3.10.1.min.js` | Makes the zip files |

`core.js` is also loaded in the page, for the parts that need no image: reading and writing stacks, default settings and statistics.

## What happens to an image

1. **Open.** `openFiles()` decodes the file, sends its pixels to the worker and calculates the SHA-1 of the file. If that SHA-1 is already known, `wkApply()` restores the saved work.
2. **Detect.** `analyse()` in `app.js` sends the stack, scale, rotation and corrections. The worker levels the image if needed and reads the scale bar, unless you typed the scale. It then calls `analyse()` in `core.js` for the built-in sample 3 stack, or `analyseStack()` for any other stack.
3. **Show.** The lines and thicknesses come back to the page, which draws the lines and fills in the results.
4. **Correct.** Each correction is added to the image's list, and the detection runs again with it.
5. **Save.** Shortly after each change, the work goes to IndexedDB. If a main folder is connected, the image, its saved work and its tables are written there too. **Save everything** adds the pictures, or makes a zip if there is no main folder.

## How the U-Net runs

`parseOnnx()` reads the model and `unetRun()` calculates it, both in `core.js`, with no other library. `runUnet()` in `app.js` cuts the image into overlapping tiles and shares them between several workers. `unetLines()` then finds the lines, which reach the detector as corrections. Your own corrections are applied on top.

## How a series report is made

`renderCompile()` lists the processed images. The label, value and context you give each one are kept in its saved work, under `slice`. `generateReport()` opens each selected image, waits for its detection, then builds the report as a list of blocks. `toDocx()` and `toHtml()` turn the same list into the Word file and the web page. `fitAll()` calculates the three fits.

## Messages to the worker

| Request | Sent | Returned |
|---|---|---|
| `load` | The pixels of an image | Confirmation |
| `analyse` | Stack, settings, scale, rotation, corrections | Lines, thicknesses, and the levelled image if it changed |
| `render` | Which view, and its settings | A map image: phases, false colour or edges |
| `window` | Which line | The grey range that suits that line in the edges view |
| `labels` | Nothing more | The layer number of every pixel, for training data |
| `unetModel` | The bytes of an `.onnx` file | The number of classes |
| `unetTile` | A 512-pixel tile of the image | The probability of each class, for each pixel |
| `unetLines` | The probabilities of the whole image | The lines between the layers |

## Where the data is kept

| Place | Contents |
|---|---|
| localStorage | Your stacks, the chosen stack, display and detection settings, and the title and texts of the report |
| IndexedDB, `work` | The saved work of each image, by SHA-1 |
| IndexedDB, `img` | A copy of each image, so the library can reopen it |
| IndexedDB, `meta` | The link to the main folder and the U-Net model |
| Main folder | One folder per image, `compilations/` for the reports and `training/` for validated images. `models/` is only read. Chrome and Edge |

## Compatibility

A new version must open everything made by the earlier ones. `npm run compat` checks it: it runs each published version, makes real work with it, then opens that work with the new app. The rules are in [CONTRIBUTING](https://github.com/El8art0/imc-layer-studio/blob/main/CONTRIBUTING.md).

## From the source to the download

`npm run build` puts the files of `app/` and JSZip into one HTML file, in `dist/`. For a release, `scripts/package-release.mjs` puts the version in the name of this file and prepares the separate sample pack, and GitHub attaches the file. The two maps are drawn by `npm run maps`.
