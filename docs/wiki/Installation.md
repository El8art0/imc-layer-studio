# Installation

There is nothing to install: the app is one HTML file.

1. Download [`IMC_layer_studio.zip`](https://github.com/El8art0/imc-layer-studio/releases/latest/download/IMC_layer_studio.zip) (67 MB, mostly sample images).
2. Unzip it: right-click, then **Extract All**. Do not open the app from inside the zip.
3. Double-click `IMC_layer_studio_offline.html`. It opens in Chrome or Edge and works without internet.

## What is in the folder

```text
IMC_layer_studio/
├── IMC_layer_studio_offline.html   the app
├── samples/                        9 sample micrographs
└── exports/                        a place to keep your results
    ├── results/  series/  training/
    ├── stacks/                     layer stacks, with two examples
    └── annotations_settings/
```

The browser saves exports to your **Downloads** folder, and you move them into `exports` yourself. To choose the folder each time, turn on the option to ask where to save each file in the browser's download settings.

## Updating

Download the new zip and replace the HTML file. Before you update, export any layer stack you made (see [Layer stacks](Layer-stacks)): they are kept in the browser, not in the folder.
