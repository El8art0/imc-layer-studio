# Library and saved work

![Library](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/library.jpg)

## Your work is saved automatically

Each image is recognised by the SHA-1 of its file, a kind of fingerprint. When you open the same file again, even renamed, everything comes back: corrections, annotations, spot checks, rotation, scale, layer stack, settings and results.

A cropped, converted or re-saved image has a different fingerprint, so it counts as a new image.

## The library

The **Library** tab lists every image you have processed, with its date, stack and thicknesses. Search by name, stack or condition, then click **Open**.

## One folder per image

By default, the work is kept in your browser. To keep it on your PC as well:

1. Open the **Library** tab and click **Choose main folder…**
2. Choose a folder, for example a new folder `IMC` in Documents, and allow the browser to write to it.

This works in Chrome and Edge. Each image then gets its own folder:

```text
sample3_aged_150d_125C_d728324e/     name + first 8 characters of the SHA-1
├── image/                           the original image
├── work.json                        the saved work
├── results/                         profile, summary, pictures
├── stacks/                          the layer stack used
└── annotations_settings/            annotations, settings, corrections
```

The light files are updated as you work. The pictures are written when you click **Save everything (zip)**, which writes to the folder instead of making a zip.

After you restart the browser, you may have to click **Reconnect folder** to allow access again.

If you rename an image and open it again, the app keeps using its existing folder, under the first name.

The main folder can also hold:

| Folder | Contents |
|---|---|
| `compilations/` | [Series reports](Compile-a-series) |
| `training/` | [Validated images](Training-data) and their layers |
| `models/` | [U-Net models](U-Net-detection) you put there yourself. The app only reads them |

## Newer versions open older work

Each new version opens what the earlier ones saved or exported: saved work, main folders, stacks, settings, annotations and training data. This is tested before every release. The other way round is not guaranteed: an older version may not know what a newer one saved.

## Copy your work to another PC

In **4 Results** or in the library, export one image or all of them as an `.imcwork` file, then import it on the other PC. The file holds the work and a small preview, not the full image, so copy the images too.

## Remove saved work

In **4 Results**, under **Saved work**, click **Forget this image** twice. This removes the saved work and the copy of the image from the browser. It does not delete the image's folder on your PC. If a main folder is connected, the image stays in the library until you delete that folder.
