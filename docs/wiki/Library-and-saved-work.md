# Library and saved work

![Library](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/library.jpg)

## Your work is saved automatically

Each image is recognised by the SHA-1 of its file, a kind of fingerprint. When you open the same file again, even renamed, everything comes back: corrections, annotations, spot checks, rotation, scale, layer stack, settings and results.

A cropped, converted or re-saved image has a different fingerprint, so it counts as a new image.

## Close an image

Click **✕ Close** next to the image name. If nothing changed, the image closes at once. Otherwise, choose:

- **Save and close**: keeps everything. The image stays in the library.
- **Close without saving**: goes back to the work the image had when you opened it. If it was opened for the first time, nothing is kept.
- **Cancel**: the image stays open.

Strokes that you drew but did not apply are dropped when the image closes.

## The library

The **Library** tab lists every image you have processed, with its date, stack and thicknesses. Search by name, stack or condition, then click **Open**.

## One folder per image

By default, the work is kept in your browser. To keep it on your PC as well:

1. Click **Choose folder…** in the note at the top right, or **Choose main folder…** in the **Library** tab.
2. Choose a folder, for example the one that holds the app, and allow the browser to write to it. The browser refuses Downloads, Desktop and Documents themselves, but accepts a folder inside them.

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

Chrome and Edge withdraw the access when you reopen the page. A yellow warning then appears under the image name: click **Reconnect folder**. Until then, the work is kept in the browser, and the images you worked on are written to the folder when you reconnect.

If you rename an image and open it again, the app keeps using its existing folder, under the first name.

If the folder already has other work for an open image, for example from another PC, a copy of the work that gets replaced is kept in `earlier_work/`, in the folder of that image.

The main folder can also hold:

| Folder | Contents |
|---|---|
| `compilations/` | [Series reports](Compile-a-series) |
| `exports/` | The files you export. An export never replaces an earlier one: the next one ends in `_2` |
| `training/` | [Validated images](Training-data) and their layers |
| `models/` | [U-Net models](U-Net-detection) you put there yourself. The app only reads them |

## Newer versions open older work

Each new version opens what the earlier ones saved or exported: saved work, main folders, stacks, settings, annotations and training data. This is tested before every release. The other way round is not guaranteed: an older version may not know what a newer one saved.

## Copy your work to another PC

In **4 Results** or in the library, export one image or all of them as an `.imcwork` file, then import it on the other PC. The file holds the work and a small preview, not the full image, so copy the images too.

## Remove saved work

In **4 Results**, under **Saved work**, click **Forget this image** twice. This removes the saved work and the copy of the image from the browser. It does not delete the image's folder on your PC. If a main folder is connected, the image stays in the library until you delete that folder.
