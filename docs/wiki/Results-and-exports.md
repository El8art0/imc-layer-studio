# 4 Results and exports

![Results](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/results.jpg)

## Reading the results

- **Mean ± SD**: average thickness, and how much it varies along the image. The SD describes the roughness of the layer, not the error of the measurement.
- **Median**: the middle value, less affected by a few thick scallops.
- **Spread (P10 – P90)**: the range that holds the middle 80 % of the values.
- **Thickness along the image**: the profile from left to right.
- **≈** marks a layer that depends on a line you have not drawn yet.

The **Series** table compares all the open images.

## Files

| Button | File | Contents |
|---|---|---|
| **Save everything (zip)** | `…_IMC_results.zip` | Everything about this image: profile, summary, pictures, stack, settings, annotations, corrections |
| **Thickness CSV** | `…_thickness.csv` | Thickness of each layer along the image |
| **Image with lines** | `…_annotated.png` | Full-size image with lines and annotations |
| **Stack file** | `….imcstack` | The layer stack |
| **Settings** | `IMC_settings.json` | Settings, reloaded with **Load settings…** |
| **Series CSV** | `IMC_series.csv` | The series table |
| **Training data (zip)** | `…_training.zip` | Image, class map and line positions for training a U-Net |

**Copy results** and **Copy series** put the tables on the clipboard.

> Corrections are saved in the results zip as a record, but they cannot be loaded back. Export before you close the page.
