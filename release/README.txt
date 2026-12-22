IMC layer studio @VERSION@
==========================

1. Unzip everything (right-click > Extract All), for example into Documents.
2. Double-click IMC_layer_studio_offline.html. It opens in Chrome or Edge, without internet.
3. Click "Open micrographs" and choose an image.
   To try the app, download the sample pack: 9 micrographs with their expected values.
   https://github.com/El8art0/imc-layer-studio/releases/tag/samples-v1

Folders
-------
exports\            A place to keep your work:
  images\             one folder per image, filled in by the app (see below)
  series\             series table (IMC_series.csv)
  stacks\             layer stacks (.imcstack); two examples are included,
                      load them with "Import file..." in 1 Set up
  training\           training data (..._training.zip)

One folder per image
--------------------
In the Library tab, click "Choose main folder..." and choose exports\images.
The app then writes each image, its saved work and its results into its own folder.
This works in Chrome and Edge.
Reports made in the Compile tab go to exports\images\compilations.
Validated images go to exports\images\training.
U-Net models (.onnx) that you put in exports\images\models are listed by the app.

Files you download, such as the series table, go to your Downloads folder:
move them here afterwards.

Your images stay on your PC. Nothing is uploaded.
User guide:    https://github.com/El8art0/imc-layer-studio/wiki
New versions:  https://github.com/El8art0/imc-layer-studio/releases
MIT license (LICENSE.txt).
