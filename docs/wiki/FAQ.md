# FAQ

**The file shows a GitHub "404" page instead of the app.**
The web page was saved instead of the file. Delete it, then open the [latest release](https://github.com/El8art0/imc-layer-studio/releases/latest) and click the `MicroStrata….html` file under **Assets**.

**"Scale bar not found".**
The app looks for a bright green bar in the top left of the image, or in the top right for a crimp. If yours is different, type the scale in **Or type px/µm**.

**My TIFF does not open.**
Chrome and Edge do not read TIFF. Save the image as PNG, which keeps full quality.

**The lines are in the wrong place.**
Check the layer stack first: it must match the sample. Then check the scale and level the image. If one line is still wrong, [correct it](Fix-lines).

**My values differ from an older report.**
Compare the px/µm first, then the layer stack: the stacks added in version 0.6.2 give other values than the ones marked **(earlier method)**.

**Are my images uploaded?**
No. They are read and calculated in your browser. The app contacts GitHub only when you click **Check for updates**, and sends nothing about your work.

**Where are my saved work, stacks and settings?**
Your work and a copy of each image are in your main folder, if you chose one. The browser keeps them only for a short time: see [Library and saved work](Library-and-saved-work). Your own stacks and settings are in the browser, so export the stacks you want to keep.

**My image was not recognised.**
It is recognised by the exact content of its file. A cropped, converted or re-saved image counts as a new one. A different browser or PC does not have your saved work either, unless you import it.

**Will a new version lose my work?**
No. Each version opens what the earlier ones saved. Choose the same main folder again. If some work is only in the browser, the app asks where to put it.

**Can I reuse the app and the images?**
Yes, under the [MIT license](https://github.com/El8art0/imc-layer-studio/blob/main/LICENSE), if you keep the copyright notice.

**Something does not work.**
Open an [issue](https://github.com/El8art0/imc-layer-studio/issues). It is public, so do not attach confidential images.
