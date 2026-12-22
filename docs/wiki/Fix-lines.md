# 3 Fix lines

![Correcting a line](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/fix_lines.jpg)

## Correct a line

1. Open the **3 Fix lines** tab and choose the line under **Which line?**
2. Choose **Draw line** (click points, double-click to finish) or **Freehand** (drag).
3. Draw over the part that is wrong. You do not have to redraw the whole line.
4. Choose how to use it:
   - **Snap to the edge**: moves your line to the nearest edge within ±0.4 µm. A rough trace is enough.
   - **Use my line as drawn**: keeps exactly what you drew. Use it where no edge is visible.

The thicknesses update at once. **Undo** removes the last correction, and **Clear all** removes them all.

## When the edge is hard to see

Click **Around the selected line** under **Hard to see the edge?** It colours a narrow grey range around that line. **Adjust the colour window** refines it.

## Check with a hand measurement

Choose **Measure** and drag a straight line across a layer. The table shows your length, the automatic thickness at that place, and the difference.

## Import a class map

If you have a segmentation from a U-Net (for example DeepImageJ), **Import a U-Net class map** turns it into corrections. It is a PNG of the same size as the image, where 0 is the top layer, 1 the next one, and so on.
