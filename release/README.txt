IMC layer studio @VERSION@
==========================

1. Unzip everything (right-click > Extract All), for example into Documents.
2. Double-click IMC_layer_studio_offline.html. It opens in Chrome or Edge, without internet.
3. Click "Open micrographs" and choose an image from samples\ to try it.

Folders
-------
samples\                 9 sample micrographs. Expected values: samples\README.txt
exports\                 A place to keep what the app exports:
  results\                 one zip per image (..._IMC_results.zip), CSV profiles, annotated PNGs
  series\                  series table (IMC_series.csv)
  stacks\                  layer stacks (.imcstack); two examples are included,
                           load them with "Import file..." in 1 Set up
  annotations_settings\    annotation layers and settings (.json)
  training\                training data (..._training.zip)

The browser saves exports to your Downloads folder: move them here afterwards.
To choose the folder each time: Chrome or Edge settings > Downloads >
turn on the option to ask where to save each file.

Your images stay on your PC. Nothing is uploaded.
User guide:    https://github.com/El8art0/imc-layer-studio/wiki
New versions:  https://github.com/El8art0/imc-layer-studio/releases
MIT license (LICENSE.txt), code and images.
