# Compile a series

![Compile screen](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/compile.jpg)

**Compile**, at the top, makes one report from several processed images, for example the same joint after 1, 2, 3, 4, 7 and 10 reflows.

## Build a report

1. Open the images of the series and check the lines of each one. To use closed images as well, tick **Also list closed images from the Library** in the next step.
2. In **Compile**, type the report title, the series variable, such as "Number of reflows", and its unit if it has one.
3. Under **Slices**, tick the images. **Tick all open images** selects them in one click.
4. For each image, check or type a label such as "R10", its value such as 10, and its context: sample, condition, remarks. If you set a [test condition](Set-up), they are already filled in.
5. Choose the **Layer for the trend**. The chart shows the trend as you type.
6. To change the order of the slices, use the arrows, or drag the images in the list on the left. **Order of the slices in the report** can also sort them by value.
7. If you like, write your summary, discussion and conclusion. You can also write them later in Word.
8. Click **Preview the report** to check the data, then **Build the report**.

To try it, open the six `reflow_…` samples with the **Reflow series: grain contour** stack.

## Preview

![Report preview](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/preview.jpg)

**Preview the report** shows the pages as they will look in Word, with the images, tables and charts. It leaves out the parts you write yourself, and saves nothing. Page breaks can differ in Word.

## What the report contains

![Pages of a report made from the reflow samples](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/report.jpg)

- An automatic summary, then yours
- The images, with their scale, corrections and context
- The method and the layer stack
- The thickness of each layer in each image
- Each interface with its lines, and in false colour
- The trend with three fits, the distribution and the profiles
- Your discussion and conclusion

A slice without a value for the chosen layer is left out of the trend, and the summary names it. Weak edges are marked in the tables, and a hollow point in a chart means that half of the width or more is weak.

The app only writes what it can calculate. The interpretation is yours: the boxes left empty are marked "to be written".

## Where the files go

With a [main folder](Library-and-saved-work), the report goes to `compilations/<title>_<date>/`. Without one, you get a zip. Both hold:

| File | Contents |
|---|---|
| `….docx` | The report, to edit in Word |
| `….html` | The same report, to read in a browser |
| `series.csv` | The values of every layer and image |
| `compilation.json` | The list of images and their context |

**Series CSV** downloads only the table.

A new report never replaces an earlier one. If you build again on the same day with the same title, its folder ends in `_2`, then `_3`.

## Reading the fits

The app fits a straight line, a square root and a power law to the mean thicknesses, and gives R² for each. It needs at least three images with a value.

- **A high R² does not prove a mechanism.** With a few points, the three fits are often close to each other.
- **The error bars show the roughness of the layer** along the image, not the error of the measurement.
- **One image per condition is a small sample.** Several images of each condition make the trend more reliable.
