# Library and saved work

![Library](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/library.jpg)

## Your work is saved automatically

Each image is recognised by the SHA-1 of its file, a kind of fingerprint. When you open the same file again, even renamed, and the main folder is connected, everything comes back: corrections, annotations, spot checks, rotation, scale, layer stack, settings and results.

A cropped, converted or re-saved image has a different fingerprint, so it counts as a new image.

## Close an image

Click **✕ Close** next to the image name, or the **✕** in the image list. If nothing changed, the image closes at once. Otherwise, choose:

- **Save and close**: keeps everything. The image stays in the library.
- **Close without saving**: goes back to the work the image had when you opened it. If it was opened for the first time, nothing is kept.
- **Cancel**: the image stays open.

Strokes that you drew but did not apply are dropped when the image closes.

## The library

Click **Library** at the top. The table lists the images of your main folder, with their sample, condition, domain, stack, date and thicknesses.

- **Find**: search, or filter by domain, stack, condition or status. Click a column title to sort.
- **Group by**: puts the images of a sample, condition, domain, stack or month together, with the mean of each layer.
- **Layers shown**: chooses the thickness columns.
- **Open**: double-click a row, or tick several and click **Open selected**.
- **Table as CSV**: saves the rows shown.

The **Library** tab of the right panel is a shorter list, with the choice of the main folder and the imports.

## One folder per image

**Choose a main folder before you start.** Your work is then kept on your PC, and the library lists it.

1. Click **Choose folder…** in the note at the top right, or **Choose main folder…** in the **Library** tab of the right panel.
2. Choose a folder, for example the one that holds the app, and allow the browser to write to it. The browser refuses Downloads, Desktop and Documents themselves, but accepts a folder inside them.

This works in Chrome and Edge. Each image then gets its own folder, inside `library/`:

```text
library/sample3_aged_150d_125C_d728324e/     name + first 8 characters of the SHA-1
├── image/                           the original image
├── work.json                        the saved work
├── results/                         profile, summary, pictures
├── stacks/                          the layer stack used
└── annotations_settings/            annotations, settings, corrections
```

The light files are updated as you work. The pictures are written when you click **Save everything (zip)**, which writes to the folder instead of making a zip.

Chrome and Edge withdraw the access when you reopen the page. A yellow warning then appears under the image name: click **Reconnect folder**. Until then, the work is kept in the browser, and the images you worked on are written to the folder when you reconnect.

Folders made before version 0.6.1 are directly in the main folder. They stay there and are still used.

If you rename an image and open it again, the app keeps using its existing folder, under the first name.

If the folder already has other work for an open image, for example from another PC, a copy of the work that gets replaced is kept in `earlier_work/`, in the folder of that image.

## What stays in the browser

The browser keeps your work only for a short time, in case the page closes or the folder is not available. When you open the app again:

- If the main folder already has all the work, the browser's copy is removed.
- If some work is only in the browser, the app asks what to do: **Write to the folder, then empty**, **Export, then empty**, **Delete it** or **Not now**. The export holds your work, not the images.
- If the folder needs your permission again, nothing is removed.

## Other folders

The main folder can also hold:

| Folder | Contents |
|---|---|
| `compilations/` | [Series reports](Compile-a-series) |
| `exports/` | The files you export. An export never replaces an earlier one: the next one ends in `_2` |
| `training/` | [Validated images](Training-data) and their layers |
| `models/` | [U-Net models](U-Net-detection) you put there yourself. The app only reads them |
| `deleted/` | The folders of the images you deleted from the library |

## Newer versions open older work

Each new version opens what the earlier ones saved or exported: saved work, main folders, stacks, settings, annotations and training data. This is tested before every release. The other way round is not guaranteed: an older version may not know what a newer one saved.

## Copy your work to another PC

In **4 Results** or in the library, export one image or all of them as an `.imcwork` file, then import it on the other PC, where it is written to the main folder at once. The file holds the work and a small preview, not the full image, so copy the images too.

## Remove saved work

In the library, tick the images and click **Delete selected**. Their work leaves the browser, and their folders move to `deleted/` in the main folder. To bring one back, move its folder to `library/`. Validated images stay in `training/`.

For the open image only: in **4 Results**, under **Saved work**, click **Forget this image** twice. This removes the saved work and the copy of the image from the browser. It does not delete the image's folder on your PC. If a main folder is connected, the image stays in the library until you delete that folder.
