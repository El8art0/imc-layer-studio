# 9. U-Net detection

The U-Net is an alternative to the rule-based detection. It is trained outside the app and loaded as an ONNX file. The app runs it with its own engine, in the browser, without sending the picture anywhere.

## 9.1 Engine — `parseOnnx`, `unetRun` (core.js)
Six operations: Conv (3×3 padding 1, and general), ConvTranspose (2×2, stride 2), MaxPool (2×2), ReLU, Concat, Softmax. Weights are float32. Batch normalisation must be folded into the convolutions at export. Network: U-Net with a VGG11-BN encoder ("MicroNet") or a plain U-Net; input 3 channels, output $`K`$ class probabilities (softmax).

## 9.2 Input — `runUnet` (app.js)
1. The levelled picture is resampled to the model scale $`U`$ px/µm (default 10, from the model's metadata) by the browser (high-quality smoothing).
2. Per channel, robust min–max: $`x' = (x - P_{1})/(P_{99.8} - P_1)`$.
3. **Tiling**: tiles of 512 px with 64 px overlap, reflect padding to a multiple of 16. Probabilities are blended with a linear ramp weight
   ```math
   w(x,y) = \min(y + 1,\ h - y,\ 64)\cdot \min(x+1,\ w - x,\ 64),\qquad \hat P_k = \frac{\sum w\,P_k}{\sum w}.
   ```
   Tiles run on up to 3 Web Workers.

## 9.3 From probabilities to lines — `unetLines`, `unetDp`
Classes are ordered from top to bottom. For line $`k`$ (between classes $`\le k`$ and $`\gt  k`$), the cumulative probability $`C_k(y) = \sum_{c \le k} P_c(y)`$ should be 1 above the line and 0 below. The agreement of a cut at row $`y`$ in column $`x`$ is
```math
S(x,y) = \sum_{y' \lt  y} (2C_k - 1) - \sum_{y' \ge y}(2C_k - 1)
```
over the search band (from the previous line down to $`\text{max thickness} \times U`$). The cost $`-S`$ is scaled to a maximum of 50, and the line is the DP path of §3 with $`\Phi(d) = 8d^2`$, $`|d| \le 2`$, restricted to ±30 px (3 µm) around the column-wise best cut. Lines are found in order, each below the previous one.

## 9.4 Use of the lines
The U-Net lines are scaled back to the picture and applied as freehand corrections on top of the rule-based result, so thicknesses, statistics, outliers and reports are computed exactly as in §4–§7. Where the cumulative region of the lower layers turns back (at least 3 columns with more than one crossing), a contour is added (`unetContours`, same tracing as §7.1).

## 9.5 Quality rules (training side)
A model is "recommended" only with at least 3 test images and a lower error than the uncorrected detection on the fixed test split. Until a model passes this test, the rule-based detection stays the default.

## 9.6 Domains (planned)
One model per domain. Soldering uses *layers* (lines as above). Crimp will use *regions* (per-pixel classes Outside, Terminal, Strand, Strand border, Void; label 255 = not labelled), trained from hand-corrected masks only.
