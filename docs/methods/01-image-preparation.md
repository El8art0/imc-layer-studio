# 1. Image preparation

## 1.1 Scale bar — `scaleBar`, `scaleBarAnyCorner` (core.js)
The microscope writes a green T-shaped scale bar in the top-left corner (top-right on crimp pictures).

1. Search area: $`x \lt  0.25W`$, $`y \lt  0.2H`$. A pixel is green when $`G - \max(R,B) \gt  50`$.
2. The bar row $`y^*`$ is the row with the most green pixels (at least 10, else no bar).
3. End caps: a column is a cap column when at least $`h = \max(6, \lfloor H/80 \rfloor)`$ green pixels lie in rows $`[y^*-h, y^*+h)`$. $`l_0`$ is the first cap column, $`r_1`$ the last.
4. Bar length in px: $`L = (r_1 - l_0 + 1) - \mathrm{round}(0.025 (r_1 - l_0 + 1))`$, i.e. the outer length minus 2.5 %, an empirical correction (it is neither the outer length nor the distance between cap centres, which would remove about 5 % here). Without caps: $`L = 0.978 \times`$ (green run on the bar row).
5. Scale $`p = L / \ell`$ with $`\ell`$ the bar length in µm typed by the user (7.5 µm by default).

`scaleBarAnyCorner` runs the same search on the picture mirrored left-right if nothing is found on the left.

*Limits.* The factors 0.025 and 0.978 were fitted on one microscope (cap centres versus outer ends). The reflow pictures give 30.40 px/µm with this rule and 29.6 from the cap centres; the reflow report used 30.0. Type the scale when it is known.

## 1.2 Removal of the green bar — `inpaintGreen`
Green pixels, dilated by a 5×5 square, are replaced by the mean of their known neighbours in a 5×5 window (at least 3 known), repeated up to 60 times from the outside in. This only keeps the bar out of the statistics; the area is never measured.

## 1.3 Levelling — `rotateCrop` (core.js), `autoLevel` (app.js)
The interfaces must be horizontal because thickness is read per column.

- **Rotation** by $`\theta`$ (positive removes a clockwise tilt) around the centre $`(x_c, y_c)`$, bilinear interpolation:
  ```math
  x_s = (x - x_c)\cos\theta - (y-y_c)\sin\theta + x_c,\qquad y_s = (x-x_c)\sin\theta + (y-y_c)\cos\theta + y_c.
  ```
- **Crop** so that every output pixel has image on every side: margins
  $`d_x = \lceil \tfrac W2 (1-\cos|\theta|) + \tfrac H2 \sin|\theta| \rceil + 2`$, $`d_y = \lceil \tfrac H2 (1-\cos|\theta|) + \tfrac W2 \sin|\theta| \rceil + 2`$.
  The scale is unchanged (rotation keeps distances).
- **Auto level** fits a straight line $`y = a + bx`$ by least squares to the reference line (the Cu line on sample 3, the anchor line of a stack) and adds $`\arctan b`$ to the angle, limited to ±5°. Then the picture is analysed again.

## 1.4 Reduction — `downsample`
The built-in detector works at about 15 px/µm: $`f = \max(1, \mathrm{round}(p / 15))`$. Each output pixel is the mean of an $`f \times f`$ block (box reduction, no anti-alias filter beyond the block mean). The crimp module uses $`f = \max(1, \mathrm{round}(\max(W,H)/1300))`$. Layer stacks work at full resolution.

## 1.5 Colour spaces — `labA`, `labB`, `labImage`
sRGB to CIE L\*a\*b\* with the D65 white point, as ImageJ `ColorSpaceConverter`:
```math
c_{lin} = \begin{cases} c/12.92 & c \le 0.04045 \\ ((c+0.055)/1.055)^{2.4} & \text{else}\end{cases}
```
```math
\begin{pmatrix}X\\Y\\Z\end{pmatrix} = \begin{pmatrix}0.4124&0.3576&0.1805\\0.2126&0.7152&0.0722\\0.0193&0.1192&0.9505\end{pmatrix}\begin{pmatrix}R_{lin}\\G_{lin}\\B_{lin}\end{pmatrix}
```
```math
L^* = 116 f(Y/Y_n) - 16,\quad a^* = 500\,[f(X/X_n) - f(Y/Y_n)],\quad b^* = 200\,[f(Y/Y_n) - f(Z/Z_n)]
```
with $`f(t) = t^{1/3}`$ if $`t \gt  0.008856`$, else $`7.787t + 16/116`$, and $`(X_n, Y_n, Z_n) = (95.047, 100, 108.89)`$ (`labB`) or $`(0.95047, 1, 1.08883)`$ (`labImage`).
$`b^*`$ separates Ni (yellowish, high $`b^*`$) from its IMC; $`a^*`$ separates copper from tin phases.

## 1.6 Grey normalisation (sample 3 only) — `normaliseLevels`
Pictures taken with different lighting are brought to the same grey levels. For each channel $`c`$, two reference levels are measured:
- $`m_c`$ = median in the ceramic band (rows $`0.10H`$–$`0.16H`$, columns $`x \ge 0.25W`$),
- $`s_c`$ = 95th percentile in the middle band (rows $`0.35H`$–$`0.65H`$), i.e. the bright Sn alloy.

Then $`c' = a_c c + b_c`$ with $`a_c = (S_c - C_c)/\max(1, s_c - m_c)`$, $`b_c = C_c - a_c m_c`$, where $`C = (81, 88, 101)`$ and $`S = (190, 211, 224)`$ are the levels of the reference picture. $`b^*`$ is computed **before** this step.

*Limit.* The bands assume the sample-3 layout (ceramic on top, alloy in the middle). Layer stacks do not use this step; the reflow series used its own normalisation (Ni → 120, solder → 185) in the report scripts, not in the app.

## 1.7 Optional pre-filters (since 0.6.2) — `preFilter` (core.js)
Off by default, set per image and saved with it. The detection reads a filtered copy; the picture shown (unless "Show the filtered picture" is ticked), saved, exported for training and put in reports stays the original. Green scale-bar pixels are never changed, and the geometry never changes, so lines and hand corrections stay valid. Applied in this order, on $`R, G, B`$ as real numbers, rounded and clipped to 0–255 at the end; $`\ell = 0.299R + 0.587G + 0.114B`$:

1. **Noise**: median of each channel over 3×3 or 5×5.
2. **Uneven lighting** (radius $`\rho`$ µm): background $`b = G_{\rho p} * \ell`$ computed on a copy reduced to ~200 px on the short side and interpolated bilinearly; every channel is multiplied by $`\bar b / b(x,y)`$.
3. **White balance** (grey world): channel $`c`$ multiplied by $`\bar m / m_c`$, $`m_c`$ its mean, $`\bar m`$ the mean of the three.
4. **Auto levels**: $`c' = 255\,(c - \ell_{0.5})/(\ell_{99.5} - \ell_{0.5})`$, the same gain on the three channels (hue kept).
5. **Brightness $`\beta`$, contrast $`\gamma_c`$, gamma $`\Gamma`$**: $`v = (c - 128)(1 + \gamma_c/100) + 128 + 1.28\beta`$, then $`c' = 255\,(v/255)^{1/\Gamma}`$.
6. **Colour (saturation $`s`$)**: $`c' = \ell + s\,(c - \ell)`$.
7. **Local contrast (CLAHE)** on $`\ell`$, 8 × 8 tiles: the histogram of each tile is clipped at $`\kappa \cdot N_{tile}/256`$ and the excess spread evenly; the mapping is the cumulative histogram; between tile centres the four mappings are interpolated bilinearly; then $`c' = c\,\ell'/\ell`$.
8. **Sharpen** (amount $`a`$): unsharp mask $`c' = c + a\,(c - G_1 * c)`$.

*Effect on the measurements.* Pre-filters change grey levels, so every learned threshold (Otsu, grey ranges, $`t_{Cu}`$, $`t_{NiB}`$) changes with them; the built-in detector also applies its own normalisation (§1.6) and flat field (§4.1) after them. Linear operations without clipping (brightness, contrast, auto levels) leave Otsu splits unchanged, but they change the result of the fixed constants (for example $`c_{er} + 35`$, the 12-level aged test, $`F_L \gt  140`$); gamma and saturation are non-linear and can move thresholds and the relative strength of edges. Filters that act on neighbourhoods (median, CLAHE, sharpen, uneven lighting) can move an edge by up to their radius. The results show "pre-filters on" and the summary lists the filters used.
