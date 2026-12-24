# 4 Results and exports

![Results](https://raw.githubusercontent.com/El8art0/microstrata/main/docs/images/results.jpg)

## Reading the results

- **Mean ± SD**: average thickness, and how much it varies along the image. The SD describes the roughness of the layer, not the error of the measurement.
- **Median**: the middle value, less affected by a few thick scallops.
- **Spread (P10 – P90)**: the range that holds the middle 80 % of the values.
- **Thickness along the image**: the profile from left to right.
- **Box plot**: opens a window you can move and resize, and which follows your changes. The box holds the middle half of the values, and the red dots are outliers, beyond 1.5 times the height of the box (1.5 × IQR). **Same µm scale** puts all the layers on one axis; totals keep their own.
- **≈** marks a layer that depends on a line you have not drawn yet.
- **Interval of the mean**: hold the pointer over a mean to see its 95 % interval. It covers this image only, not the differences between images or samples.
- **thin** marks a layer close to the limit of optical microscopy: below 0.8 µm, or below 1.2 µm under a grain contour. Its value is only an indication.
- **not found: no value**: the app could not tell the layer from its neighbour. Draw the line by hand to get a value: see [Fix lines](Fix-lines).

**Fold** reduces the table to one line, to give the tabs more room.

## Two values for Cu₆Sn₅

On aged Sample 3 joints, the top of the Cu₆Sn₅ is hard to see, and the line can sit in two places. The **steady Cu6Sn5 line** stack draws it half-way, and the table shows the mean thickness for both positions, such as "between 3.82 and 4.80 µm". These two values are not an uncertainty: they only say where the line could be. Where the image shows the edge, draw it by hand.

## Weak edges

Where a line has no clear edge to follow, the table shows **weak**, with the share of the width concerned. To see where, tick **Show weak edges** in **2 View**: a soft band appears behind the line. The thickness there is a guess. The mean on the clear edges only is given under the table and in the summary file, so you can compare the two.

The warning covers lines found by a grey range in a layer stack, the grain contour, and the Cu₆Sn₅ / solder line of Sample 3. A contour you draw or find with **Find contour on this line** is not checked. It does not change the values. To settle a weak stretch, draw the line there: see [Fix lines](Fix-lines).

## Known limits

Read these before you use the values, in version 0.6.2:

- **Scale**: uncertain by about 5 % until it is checked with a picture of a stage micrometer. Every thickness and area depends on it.
- **No independent reference**: no separate hand trace confirms the thicknesses yet.
- **Reflow series**: one field of view per number of reflows, so the growth curves and fits are indicative.
- **Crimp void rate**: its definition is not final. Today it covers the whole cavity, corners and folds included.
- **Steady Cu6Sn5 line**: tested on one aged specimen only.
- **Thin IMC under a grain contour**: below 1.2 µm the value is indicative. This limit comes from synthetic images only.

## Outliers

In the **Box plot** window, **Exclude outliers** removes them from the results table, which then also shows the mean of all the values. **Show them on the image** shades them in red, on the layer itself. The choice is saved with the image. The CSV files, the Series table and the Compile report always use all the values.

> A tall scallop can be an outlier and still be real. Look at the image before you exclude it, and say so when you report the value.

The **Series** table compares all the open images. For a full report on a series, see [Compile a series](Compile-a-series).

## Files

| Button | File | Contents |
|---|---|---|
| **Save everything (zip)** | `…_IMC_results.zip` | Everything about this image, in the subfolders `results/`, `stacks/` and `annotations_settings/`, plus `work.json`. With a main folder, the files go there instead |
| **Thickness CSV** | `…_thickness.csv` | Thickness of each layer along the image |
| **Image with lines** | `…_annotated.png` | Full-size image with lines and annotations |
| **Stack file** | `….imcstack` | The layer stack |
| **Settings** | `IMC_settings.json` | Settings, reloaded with **Load settings…** |
| **Series CSV** | `IMC_series.csv` | The series table |
| **Training data of this image (zip)** | `…_training.zip` | Image, class map and line positions, to train a U-Net: see [Training data](Training-data) |

**Copy results** and **Copy series** put the tables on the clipboard.

Your work on each image is also saved automatically: see [Library and saved work](Library-and-saved-work).
