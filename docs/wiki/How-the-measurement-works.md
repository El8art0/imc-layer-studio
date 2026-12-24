# How the measurement works

1. **Scale.** The green bar is measured in pixels and divided by its length in µm, unless you typed the scale.
2. **Preparation.** The image is levelled if you asked for it, green marks are filled in, and noise is reduced by light smoothing.
3. **Cost of each position.** For each line, every possible height in every column gets a cost. The cost is low where the pixels match the chosen method, such as the start of the copper colour.
4. **Best path.** The app finds the continuous line with the lowest total cost across the whole image. Steep jumps cost extra, which is what **Smooth** and **Rough** control.
5. **Order.** The clearest line comes first. The next ones are searched only within the minimum and maximum thickness of the layer between them, so the lines cannot cross.
6. **Thickness.** In every column, thickness is the vertical distance between two lines, divided by the scale. The mean, SD, median and percentiles come from all the columns.

A correction guides the same calculation near your line, or replaces it if you chose **Use as drawn**.

Where a line turns back, such as at an undercut, the thickness is the total height of the layer in that column, pockets included.

## Limits to keep in mind

- **Scale**: an error in the scale carries over to every thickness in the same proportion.
- **Resolution**: optical microscopy does not resolve much below a few tenths of a µm. Be careful with very thin layers.
- **Tilt**: layers must be level. The cutting angle of the cross-section itself is not corrected.
- **Identification**: the app measures layers, it does not identify phases. The names come from your stack. Confirm the composition with EDS if it matters.
- **One field is not the sample**: measure several images for a representative value.
- **Always look at the lines** before using a number.

## Same numbers as Fiji

The detection is a JavaScript port of the Fiji IMC Layer Panel 1.7. Both give the same thicknesses when the image, stack, scale and settings are the same, for the stacks marked **(earlier method)**. The stacks that replace them, and the crimp detection, exist in MicroStrata only.

## The maths

[Measurement methods](Measurement-methods) gives every formula, chapter by chapter. To see where the formulas come from, with examples to redo by hand, read [Derivations and worked examples](Maths-11-Derivations).
