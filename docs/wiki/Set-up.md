# 1 Set up

## Sample

Type the name of the **Sample**, and its **SN** if you have several pieces of it. `TRT` and `2` give `TRT_2`. This name appears in the image list, the library, the reports and the files, and the library can group the pieces of a sample.

## Domain

When you open images, the app asks what they show: **Soldering**, **Crimp**, **PCB**, **Adhesive**, **Underfill**, **DBC**, **AMB** or **Custom**. The choice applies to all the images you open together. Images you have already processed keep theirs. You can change it here later, and the library can filter and group by it.

Detection exists for Soldering and [Crimp](Crimp). In the other domains, you can view, zoom and annotate an image, but not measure it yet.

## Layer stack

The stack tells the app which layers to expect, from the top of the image to the bottom. These are included:

- **Sample 3, steady Cu6Sn5 line**: Al₂O₃ / Ni / IMC / Sn alloy / Cu₆Sn₅ / Cu₃Sn / Cu, with its own tuned detector. On aged joints it gives two values for Cu₆Sn₅: see [Results and exports](Results-and-exports).
- **Reflow series: grain contour**: solder / IMC / Ni / Cu. The solder/IMC line follows the outline of the IMC grains, undercuts included.

The stacks used before version 0.6.2 are still in the list, marked **(earlier method)**. Images measured with them keep them. Do not mix the earlier and the new stacks in one series: their values differ.

For other samples, make your own: see [Layer stacks](Layer-stacks).

The image must have the ceramic or solder at the top and the copper at the bottom.

## Scale

**Every thickness depends on the scale, so check it first.**

- With a green scale bar at the top left (or top right, for a crimp), the app reads it. Enter its length in **Scale bar (µm)**; the default is 7.5.
- Without a bar, or if the value looks wrong, type the scale in **Or type px/µm**.

The scale belongs to the image you see. **Apply scale to all open** copies the bar length and the typed px/µm to the other open images. Do not use it when they have different magnifications. The next image you open starts with the last bar length you entered.

To compare with an earlier report, use the same px/µm as that report. A 1 % difference in scale gives a 1 % difference in every thickness.

## Sample type

This applies to the Sample 3 stacks only. Aged samples have a dark Cu₃Sn band on the copper, which gets its own line. The app detects this by itself, and you can force **As-made (T0)** or **Aged**.

## Test condition

Say how the sample was tested: **T0 (as made)**, **Aged**, **Thermal cycling**, **Reflow** or **Other**, with its values, such as the temperature and duration. **Notes** takes anything else, such as the atmosphere or the batch. It is saved with the image, and [Compile](Compile-a-series) uses it to fill in the label, value and context. It never changes the measurements.

## Pre-filters

Use these when an image is too dark, noisy or unevenly lit for the detection. They are off by default.

1. Tick **Use pre-filters on this image**.
2. Change the brightness, contrast, gamma, colour, local contrast, sharpness, noise or uneven lighting.
3. Tick **Show the filtered picture** to see what the detection sees.

**Apply to all open** uses the same filters on every open image of the same domain. The image you save, export or put in a report stays the original.

> Filters change the grey levels, so they can change the thicknesses. Use the same filters for all the images you compare. The results say when filters are on.

## Detection method

**Automatic** is the default. **U-Net model** finds the lines with a model you load yourself: see [U-Net detection](U-Net-detection).

## Level the image

Thickness is measured vertically, so tilted layers look slightly too thick. Click **Level automatically**, then adjust with **Fine turn** if needed.

## Other options

- **Remove the green overlay**: ignores the green bar, labels and markers during detection. Keep it ticked.
- **Detect on every open image**: runs the same settings on the whole series.
- **Edge search (test)**: three extra ways to look for the IMC / solder line, also in the toolbar: **Colour edge**, **False-colour pass** and **Skip dark spots**. They are off by default. Compare the result with them off before you trust it.
- **Advanced detection settings**: fine tuning for the Sample 3 detector. **Reset to defaults** brings back the original values.
