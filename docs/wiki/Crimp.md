# Crimp

For a cross-section of a crimped terminal: how much of the crimp is empty, how full it is, and how many strands it holds.

## Measure a crimp

1. Open the image and choose the **Crimp** domain.
2. In **1 Set up**, type the length of the scale bar in **Scale bar (µm)**, for example 1000. The areas depend on it; the void rate and the strand count do not.
3. Choose **Blend** at the top. Voids are red, and strands that touch have different colours.
4. Compare the colours with the image before you use the numbers.

## Results

| Value | Meaning |
|---|---|
| **Void rate** | Empty share of the crimp cavity, corners and folds included |
| **Fill ratio** | Metal share of the crimp cavity |
| **Strands** | Number of strands, with their mean area and its SD |
| **Crimp cavity, Strands area, Void area, Terminal** | Areas in mm² |

The fill ratio is not the compaction of USCAR-21, which compares the area before and after crimping.

## Correct the strands

Choose **Pick strand** in the toolbar, then:

| To | Do |
|---|---|
| Confirm or add a strand | Click it |
| Split two strands counted as one | Click twice in the cell, once in each strand |
| Join pieces of one strand | Drag over them |
| Remove something that is not a strand | Shift+click |
| Remove a mark | Click it again |

## Warnings

- **Strands to check**: the strands have very different areas, are too small in the image, or only one was found. Compare the count with the image.
- **Void to check**: the cavity was hard to close. Check the red areas.
- **Scale to check**: the scale is too fine for a crimp. Type the length of the bar.

## Limits

- The method was set on six images. Check every result on your own.
- Dark stains or resin inside the crimp count as voids.
- Strands of the same metal as the terminal can only be separated if their plating is visible.
- The Compile report and the training data do not cover crimps yet.

The formulas are in [Measurement methods](https://github.com/El8art0/imc-layer-studio/blob/main/docs/methods/08-crimp.md).
