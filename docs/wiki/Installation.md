# Installation

There is nothing to install: the app is one HTML file.

1. Open the [latest release](https://github.com/El8art0/imc-layer-studio/releases/latest). Under **Assets**, click the `IMC_layer_studio….zip` file (67 MB, mostly sample images). Its name ends with the version, starting with the release after v0.4.0.
2. Unzip it: right-click, then **Extract All**. Do not open the app from inside the zip.
3. Double-click `IMC_layer_studio_offline.html`. It opens in Chrome or Edge and works without internet.

## What is in the folder

```text
IMC_layer_studio/
├── IMC_layer_studio_offline.html   the app
├── samples/                        9 sample micrographs
└── exports/                        a place to keep your work
    ├── images/                     one folder per image
    ├── series/  training/
    └── stacks/                     layer stacks, with two examples
```

To have the app fill in `exports/images` by itself, choose it as the main folder: see [Library and saved work](Library-and-saved-work). Other exports go to your browser's **Downloads** folder.

## Updating

Download the new zip and unzip it. Your saved work and layer stacks are kept in the browser, not in the app file. As a precaution, first click **Export all** in the **Library** tab, and export the stacks you made (see [Layer stacks](Layer-stacks)).
