# 1 Set up

## Sample

Type the name of the **Sample**, and its **SN** if you have several pieces of it. `TRT` and `2` give `TRT_2`. This name appears in the image list, the library, the reports and the files, and the library can group the pieces of a sample.

## Layer stack

The stack tells the app which layers to expect, from the top of the image to the bottom. Two are included:

- **Sample 3**: Al₂O₃ / Ni / IMC / Sn alloy / Cu₆Sn₅ / Cu₃Sn / Cu, with its own tuned detector.
- **Reflow series**: solder / IMC / Ni / Cu.

For other samples, make your own: see [Layer stacks](Layer-stacks).

The image must have the ceramic or solder at the top and the copper at the bottom.

## Scale

**Every thickness depends on the scale, so check it first.**

- With a green scale bar at the top left, the app reads it. Enter its length in **Scale bar (µm)**; the default is 7.5.
- Without a bar, or if the value looks wrong, type the scale in **Or type px/µm**.

To compare with an earlier report, use the same px/µm as that report. A 1 % difference in scale gives a 1 % difference in every thickness.

## Sample type

This applies to the Sample 3 stack only. Aged samples have a dark Cu₃Sn band on the copper, which gets its own line. The app detects this by itself, and you can force **As-made (T0)** or **Aged**.

## Test condition

Say how the sample was tested: **T0 (as made)**, **Aged**, **Thermal cycling**, **Reflow** or **Other**, with its values, such as the temperature and duration. **Notes** takes anything else, such as the atmosphere or the batch. It is saved with the image, and [Compile](Compile-a-series) uses it to fill in the label, value and context. It never changes the measurements.

## Detection method

**Automatic** is the default. **U-Net model** finds the lines with a model you load yourself: see [U-Net detection](U-Net-detection).

## Level the image

Thickness is measured vertically, so tilted layers look slightly too thick. Click **Level automatically**, then adjust with **Fine turn** if needed.

## Other options

- **Remove the green overlay**: ignores the green bar, labels and markers during detection. Keep it ticked.
- **Detect on every open image**: runs the same settings on the whole series.
- **Advanced detection settings**: fine tuning for the Sample 3 detector. **Reset to defaults** brings back the original values.
