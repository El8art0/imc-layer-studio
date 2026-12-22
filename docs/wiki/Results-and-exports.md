# 4 Results and exports

![Results](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/results.jpg)

## Reading the results

- **Mean ± SD**: average thickness, and how much it varies along the image. The SD describes the roughness of the layer, not the error of the measurement.
- **Median**: the middle value, less affected by a few thick scallops.
- **Spread (P10 – P90)**: the range that holds the middle 80 % of the values.
- **Thickness along the image**: the profile from left to right.
- **≈** marks a layer that depends on a line you have not drawn yet.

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
