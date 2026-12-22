# 3 Fix lines

![Correcting a line](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/fix_lines.jpg)

## Correct a line

1. Open the **3 Fix** tab and choose the line under **Which line?**
2. Choose **Draw line** (click points, double-click to finish) or **Freehand** (drag).
3. Draw over the part that is wrong. You do not have to redraw the whole line.
4. Choose how to use it:
   - **Snap to the edge**: moves your line to the nearest edge within ±0.4 µm. A rough trace is enough.
   - **Use my line as drawn**: keeps exactly what you drew. Use it where no edge is visible.

The thicknesses update at once. **Undo** removes the last correction, and **Clear all** removes them all.

## Shape a small detail

Use **Shape** when a line is almost right.

1. In **3 Fix**, choose the line, then choose **Shape** in the toolbar.
2. Drag on the line. In **Pull** mode it follows your pointer, for example up to the tip of a scallop. In **Smooth** mode, or with Shift held down, it loses its zigzags without moving.
3. Set the **Brush width** from 0.2 to 6 µm. Zoom in for small details.

Each stroke is one correction, so **Undo** removes it. Smoothing also removes real roughness: use it only where the zigzag is an error of the detection.

![Shape tool](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/shape.jpg)

## When the edge is hard to see

Click **Around the selected line** under **Hard to see the edge?** It colours a narrow grey range around that line. **Adjust the colour window** refines it.

## Check with a hand measurement

Choose **Measure** and drag a straight line across a layer. The table shows your length, the automatic thickness at that place, and the difference.

## Import a class map

If you have a segmentation from a U-Net (for example DeepImageJ), **Import a U-Net class map** turns it into corrections. It is a PNG of the same size as the image, where 0 is the top layer, 1 the next one, and so on.
